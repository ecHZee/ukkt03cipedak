import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { cpSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import http from "node:http";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { setTimeout as jeda } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { inventarisServerFn } from "./helpers/server-fn.mjs";

const akar = fileURLToPath(new URL("..", import.meta.url));
const host = "127.0.0.1";
const port = 5179;
const asal = `http://${host}:${port}`;
const dasarRpc = "/_serverFn";
const penanda = "PENANDA-UJI-7f3a";
const headerRpc = {
  "x-tsr-serverFn": "true",
  accept: "application/x-tss-framed, application/x-ndjson, application/json",
  "sec-fetch-mode": "cors",
  "sec-fetch-site": "same-origin",
  origin: asal,
};

function siapkanSumber(ruang) {
  // Preset Lovable membaca env dari cwd. Salin hanya input Vite yang dibutuhkan.
  for (const file of ["package.json", "tsconfig.json", "vite.config.ts", "src"]) {
    cpSync(join(akar, file), join(ruang, file), { recursive: true });
  }
  symlinkSync(join(akar, "node_modules"), join(ruang, "node_modules"), "junction");
  writeFileSync(
    join(ruang, "pembatas-fixture.mjs"),
    `
    const jendela = new Map();
    globalThis.__env__ = { BATAS_PUBLIK: { async limit({ key }) {
      const sekarang = Date.now();
      let data = jendela.get(key);
      if (!data || sekarang - data.mulai >= 60_000) {
        data = { mulai: sekarang, jumlah: 0 };
        jendela.set(key, data);
      }
      return { success: ++data.jumlah <= 120 };
    } } };
  `,
  );
}

function minta(path, { metode = "GET", headers = {} } = {}) {
  // http.request menjaga ejaan path mentah dan tidak mengejar redirect.
  return new Promise((resolve, reject) => {
    const permintaan = http.request({ host, port, path, method: metode, headers }, (respons) => {
      let isi = "";
      respons.setEncoding("utf8");
      respons.on("data", (potongan) => (isi += potongan));
      respons.on("error", reject);
      respons.on("end", () =>
        resolve({ status: respons.statusCode, headers: respons.headers, isi }),
      );
    });
    permintaan.setTimeout(30_000, () => permintaan.destroy(new Error("Waktu permintaan habis")));
    permintaan.on("error", reject);
    permintaan.end();
  });
}

async function bacaIdRpc(daftar) {
  const modul = new Map();
  const idTerdaftar = new Set();
  const hasil = [];
  for (const fungsi of daftar) {
    if (!modul.has(fungsi.file)) {
      const respons = await minta("/" + fungsi.file + "?import", {
        headers: { accept: "application/javascript", "sec-fetch-mode": "cors" },
      });
      const alasan = respons.isi.includes("outside of Vite serving allow list")
        ? " (di luar Vite fs.allow)"
        : "";
      assert.equal(respons.status, 200, "Modul Vite gagal dimuat: " + fungsi.file + alasan);
      modul.set(fungsi.file, respons.isi);
    }
    const deklarasi = modul
      .get(fungsi.file)
      .split(/(?=\bexport\s+const\s+\w+\s*=)/)
      .find((bagian) => new RegExp("^export\\s+const\\s+" + fungsi.nama + "\\b").test(bagian));
    const id = deklarasi?.match(/createClientRpc\(\s*["\']([A-Za-z0-9_-]+)["\']/)?.[1];
    assert.ok(id, "ID RPC tidak terbaca: " + fungsi.nama);
    assert.ok(!idTerdaftar.has(id), "ID RPC ganda: " + fungsi.nama);
    idTerdaftar.add(id);
    hasil.push({ ...fungsi, id });
  }
  return hasil;
}

function susunKasus(daftar) {
  const kasus = [];
  for (const { nama, metode, penjaga, id } of daftar) {
    const path = `${dasarRpc}/${id}`;
    for (const verb of ["GET", "POST"]) {
      kasus.push({ nama: `${nama} ${verb} tanpa header RPC`, jenis: "tolak", path, metode: verb });
    }
    // Klien TanStack tanpa data atau context mengirim POST tanpa body.
    kasus.push({
      nama: `${nama} RPC tanpa token`,
      jenis: penjaga ? "berjaga" : "publik",
      path,
      metode,
      headers: headerRpc,
    });
  }

  const { id } = daftar.find((fungsi) => fungsi.penjaga && fungsi.metode === "GET");
  kasus.push(
    { nama: "alamat %5F", jenis: "tolak", path: `/%5FserverFn/${id}` },
    { nama: "alamat %6E", jenis: "tolak", path: `/_serverF%6E/${id}` },
    { nama: "garis miring ganda", jenis: "alamat", path: `/${dasarRpc}/${id}` },
    { nama: "huruf kapital", jenis: "halaman-404", path: `/_SERVERFN/${id}?cek=${penanda}` },
    {
      nama: "header RPC benar dalam mode navigate",
      jenis: "tolak",
      path: `${dasarRpc}/${id}`,
      headers: { ...headerRpc, "sec-fetch-mode": "navigate" },
    },
    { nama: "penanda di query", jenis: "tolak", path: `${dasarRpc}/${id}?cek=${penanda}` },
    { nama: "ID tidak terdaftar", jenis: "tolak", path: `${dasarRpc}/cek` },
  );
  for (const path of ["/", "/login", "/admin"]) {
    kasus.push({ nama: `halaman ${path}`, jenis: "halaman", path });
  }
  return kasus;
}

function nilaiHeader({ headers, isi }) {
  assert.equal(headers["x-content-type-options"], "nosniff");
  assert.equal(headers["referrer-policy"], "strict-origin");
  assert.equal(
    headers["permissions-policy"],
    "camera=(), microphone=(), geolocation=(), payment=()",
  );
  assert.equal(headers["strict-transport-security"], "max-age=31536000");
  const csp = headers["content-security-policy-report-only"];
  if (headers["content-type"]?.split(";")[0] !== "text/html") {
    assert.equal(csp, undefined);
    assert.equal(headers["x-frame-options"], undefined);
    return;
  }
  assert.equal(headers["x-frame-options"], "DENY");
  assert.equal(headers["content-security-policy"], undefined);
  assert.match(headers["cache-control"] ?? "", /\bprivate, no-store\b/);
  assert.match(csp ?? "", /(?:^|; )frame-ancestors 'none'(?:;|$)/);
  assert.match(csp, /script-src [^;]*'wasm-unsafe-eval'/);
  const nonce = csp.match(/'nonce-([^']+)'/)?.[1];
  assert.equal(Buffer.from(nonce ?? "", "base64").length, 16);
  if (isi.includes('name="csp-nonce"')) {
    assert.ok(isi.includes(`content="${nonce}"`));
  }
  return nonce;
}

function nilai({ jenis }, { status, headers, isi }, kueri) {
  const tipe = headers["content-type"]?.split(";")[0];
  if (jenis !== "alamat") nilaiHeader({ headers, isi });
  if (jenis === "tolak") {
    assert.equal(status, 403);
    assert.equal(tipe, "text/plain");
    assert.equal(headers["x-content-type-options"], "nosniff");
    assert.match(headers["cache-control"] ?? "", /\bno-store\b/);
  } else if (jenis === "alamat") {
    assert.ok(status === 308 || status === 404, "Status alamat " + status);
  } else if (jenis === "berjaga") {
    assert.ok(isi.includes("Unauthorized"), "Respons RPC tidak berisi Unauthorized");
    assert.notEqual(tipe, "text/html");
  } else if (jenis === "publik") {
    assert.equal(status, 200);
    assert.ok(!isi.includes("Unauthorized"), "Fungsi publik ikut terkunci");
    assert.notEqual(tipe, "text/html");
  } else if (jenis === "halaman") {
    assert.equal(status, 200);
    assert.equal(tipe, "text/html");
  } else if (jenis === "halaman-404") {
    // Router dapat menjalankan loader root untuk halaman 404 biasa.
    assert.equal(status, 404);
    assert.ok(!isi.includes(penanda), "Halaman 404 memantulkan penanda");
  }
  if (jenis === "tolak" || jenis === "alamat" || jenis === "berjaga") {
    assert.equal(kueri, 0, "Kueri mencapai stub sebelum ditolak");
    assert.ok(!isi.includes(penanda), "Respons memantulkan penanda");
  }
}

async function ujiPembatasDanCache(hitungKueri) {
  const awal = hitungKueri();
  assert.equal((await minta("/sitemap.xml")).status, 200);
  assert.equal(hitungKueri() - awal, 4);
  assert.equal((await minta("/sitemap.xml", { metode: "HEAD" })).status, 200);
  assert.equal(hitungKueri() - awal, 4, "HEAD memakai cache sitemap");

  const sebelumSitus = hitungKueri();
  assert.equal((await minta("/login")).status, 200);
  assert.equal(hitungKueri() - sebelumSitus, 2);
  assert.equal((await minta("/ganti-password")).status, 200);
  assert.equal((await minta("/admin")).status, 200);
  assert.equal(hitungKueri() - sebelumSitus, 2, "Tiga loader root berbagi cache situs");
  console.log("LULUS cache sitemap GET/HEAD dan data situs lintas tiga rute");

  const headers = { "CF-Connecting-IP": "192.0.2.18" };
  for (const path of ["/sitemap.xml", "/login", "/admin", "/ganti-password"]) {
    const mulai = performance.now();
    for (let nomor = 1; nomor <= 120; nomor++) {
      assert.equal((await minta(path, { headers })).status, 200, `${path} permintaan ${nomor}`);
    }
    const sebelum = hitungKueri();
    const respons = await minta(path, { headers });
    assert.ok(performance.now() - mulai < 60_000, `${path} harus diuji dalam satu menit`);
    assert.equal(respons.status, 429, `${path} permintaan 121`);
    assert.equal(respons.headers["retry-after"], "60");
    assert.match(respons.headers["cache-control"] ?? "", /\bno-store\b/);
    assert.equal(hitungKueri(), sebelum, "Permintaan terbatas tidak mencapai stub");
    console.log(`LULUS SEC-16 ${path} 120×200 dan #121 HTTP 429, Retry-After 60`);
  }
}

async function jalankan() {
  // Vite menolak path Windows dengan alias pendek yang berisi "~".
  const temp = realpathSync.native(tmpdir());
  const ruang = mkdtempSync(join(temp, "katar-security-"));
  let kueri = 0;
  const stub = http.createServer((req, res) => {
    kueri++;
    const auth = req.url.startsWith("/auth/");
    res.writeHead(auth ? 401 : 200, { "content-type": "application/json", "content-range": "*/0" });
    res.end(auth ? "{}" : "[]");
  });
  let vite;
  let viteTutup;
  try {
    siapkanSumber(ruang);
    await new Promise((resolve, reject) => stub.once("error", reject).listen(0, host, resolve));
    const alamatStub = `http://${host}:${stub.address().port}`;
    const env = Object.fromEntries(
      Object.keys(process.env)
        .filter((nama) =>
          /^(PATH|SYSTEMROOT|WINDIR|COMSPEC|PATHEXT|TEMP|TMP|USERPROFILE|HOME|LOCALAPPDATA|APPDATA)$/i.test(
            nama,
          ),
        )
        .map((nama) => [nama, process.env[nama]]),
    );
    Object.assign(env, {
      VITE_SUPABASE_URL: alamatStub,
      SUPABASE_URL: alamatStub,
      VITE_SUPABASE_PUBLISHABLE_KEY: "fixture-publishable",
      SUPABASE_PUBLISHABLE_KEY: "fixture-publishable",
      SUPABASE_SERVICE_ROLE_KEY: "fixture-service-role",
      VITE_SITE_URL: asal,
    });
    vite = spawn(
      process.execPath,
      [
        "--import",
        "./pembatas-fixture.mjs",
        join(ruang, "node_modules/vite/bin/vite.js"),
        "--host",
        host,
        "--port",
        String(port),
        "--strictPort",
      ],
      { cwd: ruang, env, stdio: ["ignore", "ignore", "pipe"] },
    );
    let gagalSpawn;
    let log = "";
    vite.on("error", (error) => (gagalSpawn = error));
    vite.stderr.on("data", (bagian) => (log = (log + bagian).slice(-2000)));
    viteTutup = new Promise((resolve) => vite.once("close", resolve));

    for (let percobaan = 0; ; percobaan++) {
      if (gagalSpawn || vite.exitCode !== null || percobaan === 120) {
        throw new Error("Vite lokal gagal siap. " + (gagalSpawn?.message ?? log));
      }
      if ((await minta("/@vite/client").catch(() => null))?.status === 200) break;
      await jeda(500);
    }
    const awal = kueri;
    await minta("/");
    assert.ok(kueri > awal, "Beranda tidak mencapai stub Supabase lokal");
    if (!process.argv.includes("--header-saja")) await ujiPembatasDanCache(() => kueri);

    const jalurHeader = [
      "/",
      "/login",
      "/alamat-fixture-404",
      "/robots.txt",
      "/sitemap.xml",
      "/media/fixture",
      "/berkas/dokumen/fixture",
      "/_serverFn/fixture",
    ];
    const nonce = [];
    for (const path of jalurHeader) {
      const respons = await minta(path);
      const nilai = nilaiHeader(respons);
      if (nilai) nonce.push(nilai);
      console.log(`LULUS header ${path} (HTTP ${respons.status})`);
    }
    const nonceBaru = nilaiHeader(await minta("/"));
    assert.ok(nonceBaru && !nonce.includes(nonceBaru));
    assert.equal(nonce.length, new Set(nonce).size);
    if (process.argv.includes("--header-saja")) return;

    const daftar = await bacaIdRpc(inventarisServerFn(akar));
    assert.equal(daftar.length, 33);
    let gagal = 0;
    const kasus = susunKasus(daftar);
    for (const uji of kasus) {
      try {
        const sebelum = kueri;
        const respons = await minta(uji.path, uji);
        nilai(uji, respons, kueri - sebelum);
        console.log(`LULUS ${uji.nama} (HTTP ${respons.status})`);
      } catch (error) {
        gagal++;
        console.error(`GAGAL ${uji.nama}: ${error.message}`);
      }
    }
    console.log(`${kasus.length - gagal}/${kasus.length} kasus HTTP lulus`);
    process.exitCode = gagal ? 1 : 0;
  } finally {
    if (vite) {
      vite.kill();
      await viteTutup;
    }
    if (stub.listening) await new Promise((resolve) => stub.close(resolve));
    assert.equal(dirname(realpathSync.native(ruang)), temp);
    rmSync(ruang, { recursive: true, force: true });
  }
}

jalankan().catch((error) => {
  console.error("Tes HTTP berhenti. " + error.message);
  process.exitCode = 1;
});
