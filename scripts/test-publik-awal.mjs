import assert from "node:assert/strict";
import test from "node:test";
import vm from "node:vm";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { createClient } from "@supabase/supabase-js";
import { muatTypescript } from "./helpers/muat-typescript.mjs";
import * as React from "react";
import * as jsxRuntime from "react/jsx-runtime";
import * as reactQuery from "@tanstack/react-query";
import { renderToString } from "react-dom/server";

async function muat(file, mocks, impor = () => {}) {
  const cache = new Map();
  async function modul(s) {
    if (cache.has(s)) return cache.get(s);
    assert.ok(Object.hasOwn(mocks, s), `Impor tidak diharapkan: ${s}`);
    const values = mocks[s];
    const m = new vm.SyntheticModule(Object.keys(values), function () {
      for (const [k, v] of Object.entries(values)) this.setExport(k, v);
    });
    cache.set(s, m);
    await m.link(() => {
      throw new Error("Mock tidak boleh memuat dependensi lain");
    });
    await m.evaluate();
    return m;
  }
  const source = ts.transpileModule(readFileSync(file, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
    },
  }).outputText;
  const m = new vm.SourceTextModule(source, {
    importModuleDynamically: async (s) => {
      impor(s);
      return modul(s);
    },
  });
  await m.link(modul);
  await m.evaluate();
  return m.namespace;
}
const middleware = { createMiddleware: () => ({ client: (handler) => handler }) };
const serverFn = {
  createServerFn: (opsi) => {
    assert.equal(opsi.method, "GET");
    return { handler: (fn) => fn };
  },
};

test("RPC menunda SDK sampai dipanggil dan membaca token terbaru setiap permintaan", async () => {
  let token = "fixture-token-pertama";
  const imports = [];
  const api = await muat(
    "src/lib/otentikasi-rpc.ts",
    {
      "@tanstack/react-start": middleware,
      "@/integrations/supabase/client": {
        supabase: {
          auth: {
            getSession: async () => ({ data: { session: { access_token: token } } }),
          },
        },
      },
    },
    (s) => imports.push(s),
  );
  assert.equal(imports.length, 0);
  let headers;
  const next = (x) => {
    headers = x.headers;
    return "hasil";
  };
  assert.equal(await api.lampirkanSesiRpc({ next }), "hasil");
  assert.equal(headers.Authorization, "Bearer fixture-token-pertama");
  token = "fixture-token-kedua";
  await api.lampirkanSesiRpc({ next });
  assert.equal(headers.Authorization, "Bearer fixture-token-kedua");
  assert.equal(imports.length, 2);
});

test("RPC anonim tidak membuat header Authorization", async () => {
  const api = await muat("src/lib/otentikasi-rpc.ts", {
    "@tanstack/react-start": middleware,
    "@/integrations/supabase/client": {
      supabase: {
        auth: {
          getSession: async () => ({ data: { session: null } }),
        },
      },
    },
  });
  let headers;
  await api.lampirkanSesiRpc({
    next: (x) => {
      headers = x.headers;
    },
  });
  assert.deepEqual(headers, {});
});

test("gagal membaca sesi tidak meneruskan RPC tanpa token secara diam-diam", async () => {
  const api = await muat("src/lib/otentikasi-rpc.ts", {
    "@tanstack/react-start": middleware,
    "@/integrations/supabase/client": {
      supabase: {
        auth: {
          getSession: async () => {
            throw new Error("koneksi sesi gagal");
          },
        },
      },
    },
  });
  let next = 0;
  await assert.rejects(api.lampirkanSesiRpc({ next: () => next++ }), /koneksi sesi gagal/);
  assert.equal(next, 0);
});

test("loader situs tetap memilih periode aktif dan mengembalikan objek polos", async () => {
  const calls = [];
  const api = await muat("src/services/publik.functions.ts", {
    "@tanstack/react-start": serverFn,
    "./daftar-publik.server": {
      simpanDataAnonim: (request, _kunci, ambil) => ambil(request.signal),
    },
    "@tanstack/react-start/server": {
      getRequest: () => new Request("https://web.invalid/tentang"),
    },
    "./foto-html.server": { fotoUntukHtml: async () => null },
    "./konten": {
      ambilPengaturan: async () => {
        calls.push("pengaturan");
        return { namaOrganisasi: "Uji" };
      },
    },
    "./organisasi": {
      ambilPeriode: async () => {
        calls.push("periode");
        return [
          { id: "lama", aktif: false },
          { id: "aktif", aktif: true },
        ];
      },
    },
  });
  assert.deepEqual(await api.ambilSitusPublikFn(), {
    pengaturan: { namaOrganisasi: "Uji" },
    periodeAktif: { id: "aktif", aktif: true },
    fotoBerandaHtml: null,
  });
  assert.deepEqual(calls.sort(), ["pengaturan", "periode"]);
});

test("loader situs tanpa periode tetap null dan kegagalan data tidak disamarkan", async () => {
  let gagal = false;
  const api = await muat("src/services/publik.functions.ts", {
    "@tanstack/react-start": serverFn,
    "./daftar-publik.server": {
      simpanDataAnonim: (request, _kunci, ambil) => ambil(request.signal),
    },
    "@tanstack/react-start/server": {
      getRequest: () => new Request("https://web.invalid/tentang"),
    },
    "./foto-html.server": { fotoUntukHtml: async () => null },
    "./konten": {
      ambilPengaturan: async () => {
        if (gagal) throw new Error("pengaturan gagal");
        return {};
      },
    },
    "./organisasi": { ambilPeriode: async () => [] },
  });
  assert.equal((await api.ambilSitusPublikFn()).periodeAktif, null);
  gagal = true;
  await assert.rejects(api.ambilSitusPublikFn(), /pengaturan gagal/);
});

test("beranda meminta kueri publik default tanpa opsi semuaStatus atau data pemanggil", async () => {
  const calls = [];
  const ambil =
    (nama, hasil) =>
    async (...args) => {
      calls.push({ nama, args });
      return hasil;
    };
  const api = await muat("src/services/publik.functions.ts", {
    "@tanstack/react-start": serverFn,
    "./daftar-publik": { dataPublik: (_kelompok, _filter, ambil) => ambil() },
    "@tanstack/react-start/server": {
      getRequest: () => new Request("https://web.invalid/tentang"),
    },
    "./foto-html.server": { fotoUntukHtml: async () => null },
    "@tanstack/react-start/server": {
      getRequest: () => new Request("https://web.invalid/tentang"),
    },
    "./foto-html.server": { fotoUntukHtml: async () => null },
    "./konten": {
      ambilAgendaRingkas: ambil("agenda", { pilihan: { judul: "terakhir", items: [] }, rutin: [] }),
      ambilBeritaBeranda: ambil("berita", []),
      ambilAlbumBeranda: ambil("album", []),
      hitungKegiatanPublik: ambil("jumlah kegiatan", 0),
    },
    "./organisasi": {
      ambilBidang: ambil("bidang", []),
      hitungPengurusAktif: ambil("pengurus", 59),
    },
  });
  assert.deepEqual(await api.ambilBerandaPublikFn({ data: { semuaStatus: true } }), {
    agenda: { pilihan: { judul: "terakhir", items: [] }, rutin: [] },
    kegiatanTercatat: 0,
    berita: [],
    album: [],
    bidang: [],
    pengurusAktif: 59,
  });
  assert.equal(calls.length, 6);
  assert.ok(calls.every((c) => c.args.length === 0));
});

test("alamat Supabase publik sama dengan SDK termasuk spasi dan Unicode", async () => {
  const lama = process.env.SUPABASE_URL;
  process.env.SUPABASE_URL = "https://storage.example.test/";
  try {
    const api = await muatTypescript("src/services/media-publik.ts");
    const db = createClient("https://storage.example.test/", "fixture-publishable", {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    for (const bucket of ["media", "dokumen-publik"]) {
      for (const path of [
        "folder/foto.webp",
        "folder/nama dengan spasi.webp",
        "arsip/catatan-é.pdf",
        "folder/a%20b.webp",
      ]) {
        assert.equal(
          api.urlPublik(bucket, path),
          db.storage.from(bucket).getPublicUrl(path).data.publicUrl,
        );
      }
    }
  } finally {
    if (lama === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = lama;
  }
});

test("alamat media mempertahankan null, URL penuh dan gateway B2 yang lama", async () => {
  const api = await muatTypescript("src/services/media-publik.ts");
  assert.equal(api.urlPublik("media", null), null);
  assert.equal(api.urlPublik("media", ""), null);
  assert.equal(
    api.urlPublik("media", "https://cdn.example.test/foto.webp"),
    "https://cdn.example.test/foto.webp",
  );
  assert.equal(
    api.urlPublik("media", "b2:galeri/media/id/foto.webp"),
    "/media/galeri/media/id/foto.webp",
  );
});

const fotoFixture = Buffer.from("RIFF0000WEBPisi-foto-uji", "utf8");
const pathFoto =
  "pengaturan/11111111-1111-4111-8111-111111111111/22222222-2222-4222-8222-222222222222.webp";
const cacheFoto = (isi = fotoFixture, headers = {}) => ({
  match: async () =>
    new Response(isi, {
      headers: {
        "content-type": "image/webp",
        "content-length": String(isi.byteLength),
        ...headers,
      },
    }),
});

test("HTML beranda memakai byte cache identik tanpa mengubah foto atau mengambil origin", async () => {
  const api = await muatTypescript("src/services/foto-html.server.ts");
  let key;
  const cache = cacheFoto();
  const match = cache.match;
  cache.match = (k) => {
    key = k.url;
    return match(k);
  };
  const hasil = await api.fotoUntukHtml(new Request("https://pages.invalid/"), pathFoto, cache);
  assert.equal(key, "https://katar-rw03.ukktrw03cipedak.workers.dev/media/situs/" + pathFoto);
  assert.ok(hasil.startsWith("data:image/webp;base64,"));
  assert.deepEqual(Buffer.from(hasil.split(",")[1], "base64"), fotoFixture);
});

test("HTML menolak profil/path bebas dan tidak membaca cache pada halaman lain/HEAD", async () => {
  const api = await muatTypescript("src/services/foto-html.server.ts");
  const cache = {
    match: () => {
      throw new Error("Tidak boleh dibaca");
    },
  };
  for (const [url, method, path] of [
    ["/tentang", "GET", pathFoto],
    ["/", "HEAD", pathFoto],
    ["/", "GET", null],
    ["/", "GET", "profil/akun/foto.webp"],
    ["/", "GET", "https://asing.invalid/foto.webp"],
  ]) {
    assert.equal(
      await api.fotoUntukHtml(new Request("https://web.invalid" + url, { method }), path, cache),
      null,
    );
  }
});

test("cache dingin/error, MIME palsu, ukuran melebihi budget atau isi rusak memakai fallback", async () => {
  const api = await muatTypescript("src/services/foto-html.server.ts");
  const req = new Request("https://web.invalid/");
  const cases = [
    { match: async () => undefined },
    {
      match: async () => {
        throw new Error("cache tidak tersedia");
      },
    },
    cacheFoto(fotoFixture, { "content-type": "text/html" }),
    cacheFoto(fotoFixture, { "content-length": String(128 * 1024 + 1) }),
    cacheFoto(fotoFixture, { "content-length": "0" }),
    cacheFoto(fotoFixture, { "content-length": "25" }),
    cacheFoto(Buffer.from("bukan-webp-yang-sah")),
  ];
  for (const cache of cases) assert.equal(await api.fotoUntukHtml(req, pathFoto, cache), null);
});

test("foto yang diganti memakai kunci baru, cache foto lama tidak dipilih", async () => {
  const api = await muatTypescript("src/services/foto-html.server.ts");
  const baru = pathFoto.replace(
    "22222222-2222-4222-8222-222222222222",
    "33333333-3333-4333-8333-333333333333",
  );
  let key;
  assert.equal(
    await api.fotoUntukHtml(new Request("https://web.invalid/"), baru, {
      match: async (k) => {
        key = k.url;
        return undefined;
      },
    }),
    null,
  );
  assert.ok(key.endsWith(baru));
  assert.ok(!key.endsWith(pathFoto));
});

test("cache query Arsip tidak dibagi antardua render SSR", async () => {
  const { PenyediaCacheArsip } = await muat("src/components/public/PenyediaCacheArsip.tsx", {
    react: React,
    "react/jsx-runtime": jsxRuntime,
    "@tanstack/react-query": reactQuery,
  });
  const clients = [];
  function Isi() {
    const client = reactQuery.useQueryClient();
    clients.push(client);
    const lama = client.getQueryData(["arsip-bersesi", "fixture"]);
    client.setQueryData(["arsip-bersesi", "fixture"], "isi-permintaan-lain");
    return React.createElement("span", null, lama ?? "kosong");
  }
  const render = () =>
    renderToString(React.createElement(PenyediaCacheArsip, null, React.createElement(Isi)));
  assert.equal(render(), "<span>kosong</span>");
  assert.equal(render(), "<span>kosong</span>");
  assert.notEqual(clients[0], clients[1]);
  clients.forEach((client) => client.clear());
});

test("cache SSR data menggabungkan pengambilan, menghapus error dan kedaluwarsa pada 45 detik", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 1000 });
  let request = new Request("https://web.invalid/kegiatan?acak=pertama");
  const { simpanDataPublik } = await muatTypescript("src/services/daftar-publik.server.ts", {
    "@tanstack/react-start/server": { getRequest: () => request },
  });
  let kueri = 0;
  const ambil = async () => ++kueri;
  const pertama = simpanDataPublik("kegiatan", ambil);
  request = new Request("https://web.invalid/kegiatan?acak=kedua");
  assert.deepEqual(await Promise.all([pertama, simpanDataPublik("kegiatan", ambil)]), [1, 1]);
  t.mock.timers.tick(44_999);
  assert.equal(await simpanDataPublik("kegiatan", ambil), 1);
  t.mock.timers.tick(1);
  assert.equal(await simpanDataPublik("kegiatan", ambil), 2);

  await assert.rejects(
    simpanDataPublik("galat", async () => {
      throw new Error("fixture galat");
    }),
    /fixture galat/,
  );
  assert.equal(await simpanDataPublik("galat", ambil), 3);

  for (const [path, headers] of [
    ["/kegiatan", { Authorization: "fixture" }],
    ["/kegiatan", { Cookie: "fixture=1" }],
    ["/admin", {}],
    ["/login", {}],
    ["/ganti-password", {}],
    ["/_serverFn/fixture", {}],
  ]) {
    request = new Request("https://web.invalid" + path, { headers });
    const awal = kueri;
    assert.equal(await simpanDataPublik("kegiatan", ambil), awal + 1);
    assert.equal(await simpanDataPublik("kegiatan", ambil), awal + 2);
  }

  request = new Request("https://web.invalid/kegiatan");
  for (let i = 0; i < 200; i++) {
    await simpanDataPublik("fixture-" + i, ambil);
  }
  const sebelum = kueri;
  assert.equal(await simpanDataPublik("kegiatan", ambil), sebelum + 1);
});

test("cache situs: penunggu pulih ketika request pemilik dibatalkan dan hanya menyimpan hasil baru", async () => {
  const { simpanDataAnonim } = await muatTypescript("src/services/daftar-publik.server.ts", {
    "@tanstack/react-start/server": {
      getRequest: () => assert.fail("cache situs memakai request langsung"),
    },
  });
  const url = "https://web.invalid/login";
  const kontrol = new AbortController();
  const mulai = Promise.withResolvers();
  const lama = Promise.withResolvers();
  let kueri = 0;
  const ambil = (signal) => {
    if (++kueri === 1) {
      mulai.resolve(signal);
      return lama.promise;
    }
    return Promise.resolve("situs segar");
  };
  const pertama = simpanDataAnonim(new Request(url, { signal: kontrol.signal }), "situs", ambil);
  const gagal = assert.rejects(pertama, { name: "AbortError" });
  const signal = await mulai.promise;
  const kedua = simpanDataAnonim(new Request(url), "situs", ambil);
  kontrol.abort();
  await gagal;
  assert.equal(signal.aborted, true);
  assert.equal(await kedua, "situs segar");
  lama.resolve("data dari pekerjaan lama");
  assert.equal(await simpanDataAnonim(new Request(url), "situs", ambil), "situs segar");
  assert.equal(kueri, 2);
});

test("tenggat membersihkan pekerjaan yang tidak merespons abort dan mengizinkan pengambilan ulang", async () => {
  const { gabungSementara } = await muatTypescript("src/lib/promise-bersama.server.ts");
  const proses = new Map();
  const simpan = [];
  const opsi = { batasMs: 20, simpan: (hasil) => simpan.push(hasil) };
  const signal = new AbortController().signal;
  const lama = Promise.withResolvers();
  // AbortSignal.timeout tidak menahan event loop Node sendirian.
  const hidup = setTimeout(() => {}, 1_000);
  try {
    await assert.rejects(
      gabungSementara(proses, "uji", signal, () => lama.promise, opsi),
      {
        name: "TimeoutError",
      },
    );
    assert.equal(proses.size, 0);
    assert.equal(await gabungSementara(proses, "uji", signal, async () => "baru", opsi), "baru");
    lama.resolve("lama");
    assert.deepEqual(simpan, ["baru"]);
  } finally {
    clearTimeout(hidup);
  }
});

test("prioritas beranda hanya mengubah petunjuk script, mempertahankan body/header/cache", async () => {
  const api = await muatTypescript("src/lib/prioritas-beranda.ts");
  const attrs = [],
    selectors = [];
  class Penulis {
    on(s, h) {
      selectors.push(s);
      h.element({ setAttribute: (k, v) => attrs.push([k, v]) });
      return this;
    }
    transform(r) {
      return r;
    }
  }
  const response = new Response("<h1>Konten tetap</h1>", {
    headers: { "content-type": "text/html", "cache-control": "no-store" },
  });
  const result = api.aturPrioritasBeranda(new Request("https://web.invalid/"), response, Penulis);
  assert.equal(result, response);
  assert.equal(result.headers.get("cache-control"), "no-store");
  assert.equal(await result.text(), "<h1>Konten tetap</h1>");
  assert.deepEqual(selectors, ['link[rel="modulepreload"]', 'script[type="module"]']);
  assert.ok(attrs.every(([k, v]) => k === "fetchpriority" && v === "low"));
});

test("header noindex mengikuti awalan fungsi server dalam build", async () => {
  const routes = await muatTypescript("src/constants/routes.ts");
  const respons = await muatTypescript("src/lib/respons-dinamis.ts");
  const api = await muat("src/server.ts", {
    "./constants/routes": routes,
    "./lib/error-capture": { consumeLastCapturedError: () => null },
    "./lib/error-page": { renderErrorPage: () => "<p>Galat</p>" },
    "./lib/respons-dinamis": respons,
    "./lib/header-keamanan": await muatTypescript("src/lib/header-keamanan.ts"),
    "./lib/prioritas-beranda": { aturPrioritasBeranda: (_req, response) => response },
    "./lib/pembatas.server": await muatTypescript("src/lib/pembatas.server.ts"),
    "@tanstack/react-start/server-entry": {
      default: {
        fetch: () => Response.json({ result: "uji" }),
      },
    },
  });
  for (const path of ["/_serverFn", "/_serverFn/aksi"]) {
    const r = await api.default.fetch(new Request("https://web.invalid" + path));
    assert.equal(r.headers.get("x-robots-tag"), "noindex, nofollow");
    assert.equal(r.headers.get("cache-control"), "private, no-store");
    assert.deepEqual(await r.json(), { result: "uji" });
  }
  const r = await api.default.fetch(new Request("https://web.invalid/_serverFn-lain"));
  assert.equal(r.headers.get("x-robots-tag"), null);
});

test("pembatas halaman publik dan RPC memakai ambang independen dan respons 429", async (t) => {
  const { cekPembatas } = await muatTypescript("src/lib/pembatas.server.ts");
  const envLama = globalThis.__env__;
  t.after(() => {
    if (envLama === undefined) delete globalThis.__env__;
    else globalThis.__env__ = envLama;
  });
  function batas(jumlah) {
    const hitungan = new Map();
    return {
      limit: async ({ key }) => {
        const hit = (hitungan.get(key) ?? 0) + 1;
        hitungan.set(key, hit);
        return { success: hit <= jumlah };
      },
    };
  }
  globalThis.__env__ = { BATAS_PUBLIK: batas(120), BATAS_SERVER_FN: batas(240) };
  const request = new Request("https://web.invalid/", {
    headers: { "CF-Connecting-IP": "192.0.2.1" },
  });
  for (const [kelompok, ambang] of [
    ["publik", 120],
    ["serverFn", 240],
  ]) {
    for (let i = 0; i < ambang; i++) assert.equal(await cekPembatas(request, kelompok), null);
    const ditolak = await cekPembatas(request, kelompok);
    assert.equal(ditolak.status, 429);
    assert.equal(ditolak.headers.get("retry-after"), "60");
    assert.equal(ditolak.headers.get("cache-control"), "no-store");
    assert.match(await ditolak.text(), /Terlalu banyak permintaan/);
  }
  const ipLain = new Request("https://web.invalid/", {
    headers: { "CF-Connecting-IP": "192.0.2.2" },
  });
  assert.equal(await cekPembatas(ipLain, "publik"), null);
});

test("galat HTML memakai CSP report-only dan halaman tanpa skrip; CSP PDF tetap utuh", async () => {
  const header = await muatTypescript("src/lib/header-keamanan.ts");
  const { renderErrorPage } = await muatTypescript("src/lib/error-page.ts");
  const nonce = header.buatNonceKeamanan();
  const respons = header.pasangHeaderKeamanan(
    new Response(renderErrorPage(), {
      status: 500,
      headers: { "content-type": "text/html; charset=utf-8" },
    }),
    nonce,
  );
  assert.equal(respons.status, 500);
  assert.equal(respons.headers.get("x-frame-options"), "DENY");
  assert.ok(
    respons.headers.get("content-security-policy-report-only").includes("'nonce-" + nonce + "'"),
  );
  assert.equal(respons.headers.get("content-security-policy"), null);
  const halaman = await respons.text();
  assert.match(halaman, /lang="id"/);
  assert.match(halaman, /href="\/"/);
  assert.doesNotMatch(halaman, /<script|\son[a-z]+=/i);

  const pdf = header.pasangHeaderKeamanan(
    new Response(null, {
      headers: {
        "content-type": "application/pdf",
        "content-security-policy": "default-src 'none'",
      },
    }),
    nonce,
  );
  assert.equal(pdf.headers.get("content-security-policy"), "default-src 'none'");
  assert.equal(pdf.headers.get("content-security-policy-report-only"), null);
});

test("prioritas tidak memproses API/admin/HEAD/error dan aman tanpa HTMLRewriter di dev", async () => {
  const api = await muatTypescript("src/lib/prioritas-beranda.ts");
  class TidakBoleh {
    constructor() {
      throw new Error("Tidak boleh diproses");
    }
  }
  for (const [path, method, type, status] of [
    ["/admin", "GET", "text/html", 200],
    ["/_server/x", "GET", "application/json", 200],
    ["/", "HEAD", "text/html", 200],
    ["/", "POST", "text/html", 200],
    ["/", "GET", "text/html", 500],
    ["/", "GET", "application/json", 200],
  ]) {
    const response = new Response("tetap", { status, headers: { "content-type": type } });
    assert.equal(
      api.aturPrioritasBeranda(
        new Request("https://web.invalid" + path, { method }),
        response,
        TidakBoleh,
      ),
      response,
    );
  }
  const response = new Response("tetap", { headers: { "content-type": "text/html" } });
  assert.equal(
    api.aturPrioritasBeranda(new Request("https://web.invalid/"), response, undefined),
    response,
  );
});
