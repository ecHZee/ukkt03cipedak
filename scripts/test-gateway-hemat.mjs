// scripts/test-gateway-hemat.mjs
import assert from "node:assert/strict";
import test from "node:test";
import http from "node:http";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { muatTypescript } from "./helpers/muat-typescript.mjs";

const ALBUM = "10000000-0000-4000-8000-000000000001";
const FOTO = `https://contoh.test/media/galeri/umum/${ALBUM}/20000000-0000-4000-8000-000000000001.webp`;
const VIDEO = FOTO.replace(".webp", ".mp4");
const DOKUMEN = `https://contoh.test/berkas/dokumen/${ALBUM}`;
const ulang = (n, aksi) => Promise.all(Array.from({ length: n }, aksi));

const media = await muatTypescript("src/services/media-gateway.server.ts", {
  "@supabase/supabase-js": {
    createClient: () => assert.fail("tes tidak boleh menyentuh database"),
  },
  "./b2.server": { bacaB2: () => assert.fail("tes tidak boleh menyentuh B2") },
});
/** Cache tiruan dan pencatat pemanggilan B2. `publik` memakai kontrak baru: data media atau null. */
function alat({ info = { mime: "image/webp", ukuran: 12 }, gagal = 0 } = {}) {
  const isi = new Map();
  const tugas = [];
  const panggilan = [];
  return {
    panggilan,
    tugas,
    ctx: { waitUntil: (p) => tugas.push(p) },
    selesai: () => Promise.allSettled(tugas),
    opsi: {
      publik: async () => info,
      cache: {
        match: async (k) => isi.get(k.url)?.clone(),
        put: async (k, r) =>
          void isi.set(k.url, new Response(await r.arrayBuffer(), { headers: r.headers })),
      },
      baca: async (_path, metode = "GET", range) => {
        panggilan.push({ metode, range });
        await new Promise((r) => setTimeout(r, 5));
        if (gagal-- > 0) throw new Error("B2 putus");
        return new Response(range ? "R" : "RIFFtestWEBP", {
          status: range ? 206 : 200,
          headers: {
            "content-type": info.mime,
            "content-length": range ? "1" : "12",
            ...(range ? { "content-range": `bytes 0-0/${info.ukuran}` } : {}),
          },
        });
      },
    },
  };
}

test("SEC-12: 50 HEAD media dingin, nol transaksi B2", async () => {
  const a = alat();
  const hasil = await ulang(50, () =>
    media.layaniMedia(new Request(FOTO, { method: "HEAD" }), a.ctx, a.opsi),
  );
  await a.selesai();
  assert.equal(a.panggilan.length, 0);
  for (const r of hasil) {
    assert.equal(r.status, 200);
    assert.equal(r.headers.get("content-type"), "image/webp");
    assert.equal(r.headers.get("content-length"), "12");
  }
  const thumb = new Request(FOTO.replace(".webp", "_thumb.webp"), { method: "HEAD" });
  const kecil = await media.layaniMedia(thumb, a.ctx, a.opsi);
  assert.equal(kecil.headers.get("content-length"), null, "ukuran thumbnail tidak diketahui");
  assert.equal(a.panggilan.length, 0);
});
test("SEC-12: Range satu byte tidak menarik video penuh di latar belakang", async () => {
  const a = alat({ info: { mime: "video/mp4", ukuran: 20 * 1024 * 1024 } });
  const hasil = await ulang(10, () =>
    media.layaniMedia(new Request(VIDEO, { headers: { Range: "bytes=0-0" } }), a.ctx, a.opsi),
  );
  await a.selesai();
  for (const r of hasil) {
    assert.equal(r.status, 206);
    assert.equal(r.headers.get("content-range"), "bytes 0-0/20971520");
    assert.equal((await r.arrayBuffer()).byteLength, 1);
  }
  assert.deepEqual(
    a.panggilan,
    Array.from({ length: 10 }, () => ({
      metode: "GET",
      range: "bytes=0-0",
    })),
  );
});
test("SEC-12: 10 GET dingin ke satu foto, satu transaksi B2, isinya utuh", async () => {
  const a = alat();
  const hasil = await ulang(10, () => media.layaniMedia(new Request(FOTO), a.ctx, a.opsi));
  const isi = await Promise.all(hasil.map((r) => r.text()));
  await a.selesai();
  assert.equal(a.panggilan.length, 1);
  assert.ok(isi.every((t) => t === "RIFFtestWEBP"));
});

test("GET dingin berkas besar dialirkan ke setiap pemanggil", async () => {
  const a = alat({ info: { mime: "video/mp4", ukuran: 20 * 1024 * 1024 } });
  const hasil = await ulang(3, () => media.layaniMedia(new Request(VIDEO), a.ctx, a.opsi));
  await Promise.all(hasil.map((r) => r.arrayBuffer()));
  await a.selesai();
  assert.equal(a.panggilan.length, 3);
  assert.equal(a.tugas.length, 0);
});

test("SEC-12: putuskan GET HTTP video 20 MiB setelah byte pertama, nol tugas waitUntil", async (t) => {
  const ukuran = 20 * 1024 * 1024;
  const a = alat({ info: { mime: "video/mp4", ukuran } });
  const dibatalkan = Promise.withResolvers();
  const selesai = Promise.withResolvers();
  a.opsi.baca = async () =>
    new Response(
      new ReadableStream({
        start: (controller) => controller.enqueue(new Uint8Array([1])),
        cancel: () => dibatalkan.resolve(),
      }),
      { headers: { "Content-Type": "video/mp4", "Content-Length": String(ukuran) } },
    );
  const server = http.createServer(async (req, res) => {
    const kontrol = new AbortController();
    res.once("close", () => kontrol.abort());
    try {
      const r = await media.layaniMedia(
        new Request(`http://127.0.0.1${req.url}`, { signal: kontrol.signal }),
        a.ctx,
        a.opsi,
      );
      res.writeHead(r.status, Object.fromEntries(r.headers));
      await pipeline(Readable.fromWeb(r.body), res, { signal: kontrol.signal });
    } catch (error) {
      if (!kontrol.signal.aborted) selesai.reject(error);
    } finally {
      selesai.resolve();
    }
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(
    () =>
      new Promise((resolve) => {
        server.closeAllConnections();
        server.close(resolve);
      }),
  );
  const signal = AbortSignal.timeout(5_000);
  await new Promise((resolve, reject) => {
    const req = http.get(
      { host: "127.0.0.1", port: server.address().port, path: new URL(VIDEO).pathname, signal },
      (res) => {
        if (res.statusCode !== 200 || res.headers["content-length"] !== String(ukuran)) {
          res.resume();
          return reject(new Error("Header video stub berbeda"));
        }
        res.once("data", () => {
          req.destroy();
          resolve();
        });
      },
    );
    req.once("error", reject);
  });
  await Promise.race([
    Promise.all([selesai.promise, dibatalkan.promise]),
    new Promise((_, reject) =>
      signal.addEventListener("abort", () => reject(signal.reason), { once: true }),
    ),
  ]);
  assert.equal(a.tugas.length, 0);
});

test("SEC-12: 5 MiB disimpan setelah lengkap; lebih dari batas atau tanpa ukuran tetap streaming", async () => {
  const batas = 5 * 1024 * 1024;
  for (const [meta, asal, jumlah] of [
    [batas, batas, 1],
    [batas + 1, batas + 1, 0],
    [batas, batas + 1, 0],
    [null, batas, 0],
  ]) {
    const a = alat({ info: { mime: "video/mp4", ukuran: meta } });
    a.opsi.baca = async () =>
      new Response(new Uint8Array(asal), {
        headers: { "Content-Type": "video/mp4", "Content-Length": String(asal) },
      });
    const r = await media.layaniMedia(new Request(VIDEO), a.ctx, a.opsi);
    assert.equal(r.status, 200);
    assert.equal((await r.arrayBuffer()).byteLength, asal);
    assert.equal(a.tugas.length, jumlah);
    await a.selesai();
  }
});

test("Foto kecil: pemilik putus di tengah badan respons, penunggu berhasil dan mengisi cache", async () => {
  const a = alat();
  const kontrol = new AbortController();
  const mulai = Promise.withResolvers();
  const dibatalkan = Promise.withResolvers();
  const bacaAsli = a.opsi.baca;
  let unduhan = 0;
  a.opsi.baca = async (...args) => {
    if (++unduhan > 1) return bacaAsli(...args);
    return new Response(
      new ReadableStream({
        pull(controller) {
          if (controller.desiredSize > 0) mulai.resolve();
        },
        cancel: () => dibatalkan.resolve(),
      }),
      { headers: { "Content-Type": "image/webp", "Content-Length": "12" } },
    );
  };
  const pertama = media.layaniMedia(new Request(FOTO, { signal: kontrol.signal }), a.ctx, a.opsi);
  await mulai.promise;
  const kedua = media.layaniMedia(new Request(FOTO), a.ctx, a.opsi);
  kontrol.abort();
  assert.equal((await pertama).status, 503);
  await dibatalkan.promise;
  const r = await kedua;
  assert.equal(r.status, 200);
  assert.equal(await r.text(), "RIFFtestWEBP");
  await a.selesai();
  assert.equal(
    (await media.layaniMedia(new Request(FOTO), a.ctx, a.opsi)).headers.get("x-katar-media-cache"),
    "HIT",
  );
  assert.equal(unduhan, 2);
  assert.equal(a.tugas.length, 1);
});
test("SEC-12: kegagalan B2 tidak tersangkut di penggabung request", async () => {
  const a = alat({ gagal: 1 });
  assert.equal((await media.layaniMedia(new Request(FOTO), a.ctx, a.opsi)).status, 503);
  const kedua = await media.layaniMedia(new Request(FOTO), a.ctx, a.opsi);
  assert.equal(kedua.status, 200);
  assert.equal(await kedua.text(), "RIFFtestWEBP");
});
test("SEC-12: HEAD dokumen dijawab dari database, GET dialirkan", async () => {
  let unduhan = 0;
  let baris = { storage_path: `privat:arsip/${ALBUM}/${ALBUM}.pdf`, judul: "UJI", ukuran_bytes: 9 };
  const kueri = new Proxy(
    {},
    {
      get: (_, k) =>
        k === "maybeSingle" ? async () => ({ data: baris, error: null }) : () => kueri,
    },
  );
  const unduh = () => {
    unduhan++;
    return {
      then: () => assert.fail("jalur Blob tidak boleh dipakai"),
      asStream: async () => ({ data: new Response("%PDF-1.4\n").body, error: null }),
    };
  };
  const dokumen = await muatTypescript("src/services/dokumen-gateway.server.ts", {
    "@supabase/supabase-js": { createClient: () => ({ from: () => kueri }) },
    "@/integrations/supabase/client.server": {
      supabaseAdmin: { storage: { from: () => ({ download: unduh }) } },
    },
  });
  const head = () => dokumen.layaniDokumen(new Request(DOKUMEN, { method: "HEAD" }));
  const hasil = await ulang(50, head);
  assert.equal(unduhan, 0);
  assert.ok(hasil.every((r) => r.status === 200 && r.headers.get("content-length") === "9"));
  baris = { ...baris, ukuran_bytes: null };
  assert.equal((await head()).headers.get("content-length"), null, "ukuran kosong jangan ditebak");
  const get = await dokumen.layaniDokumen(new Request(DOKUMEN));
  assert.equal(await get.text(), "%PDF-1.4\n");
  assert.equal(unduhan, 1);
  assert.equal(get.headers.get("x-content-type-options"), "nosniff");
  assert.equal(get.headers.get("cross-origin-resource-policy"), "same-origin");
  assert.equal(
    get.headers.get("content-security-policy"),
    "default-src 'none'; frame-ancestors 'none'",
  );
  assert.match(get.headers.get("content-disposition"), /^inline;/);
  baris = null;
  assert.equal((await head()).status, 404, "dokumen yang ditarik");
  assert.equal((await dokumen.layaniDokumen(new Request(DOKUMEN))).status, 404);
  assert.equal(unduhan, 1);
});

test("Pembatas memakai binding tiap kelompok dan kunci IP; tanpa binding request lolos", async () => {
  const { cekPembatas } = await muatTypescript("src/lib/pembatas.server.ts");
  const request = new Request(FOTO, { headers: { "CF-Connecting-IP": "192.0.2.12" } });
  const panggilan = [];
  const env = globalThis.__env__;
  try {
    globalThis.__env__ = undefined;
    assert.equal(await cekPembatas(request, "media"), null);
    globalThis.__env__ = {
      BATAS_MEDIA: {
        limit: async ({ key }) => {
          panggilan.push(key);
          return { success: true };
        },
      },
      BATAS_BERKAS: {
        limit: async ({ key }) => {
          panggilan.push(key);
          return { success: false };
        },
      },
    };
    assert.equal(await cekPembatas(request, "media"), null);
    const ditolak = await cekPembatas(request, "berkas");
    assert.equal(ditolak.status, 429);
    assert.equal(ditolak.headers.get("cache-control"), "no-store");
    assert.deepEqual(panggilan, ["media:192.0.2.12", "berkas:192.0.2.12"]);
  } finally {
    globalThis.__env__ = env;
  }
});
