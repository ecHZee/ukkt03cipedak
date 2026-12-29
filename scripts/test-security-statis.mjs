import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { inventarisServerFn } from "./helpers/server-fn.mjs";

const akar = fileURLToPath(new URL("..", import.meta.url));
const baca = (file) => readFileSync(join(akar, file), "utf8");

test("inventaris 33 server function dan middleware aksesnya", () => {
  const semua = inventarisServerFn(akar);
  assert.equal(semua.length, 33);
  assert.equal(semua.filter((f) => f.penjaga === "requireAkunSiap").length, 30);
  assert.deepEqual(
    semua.filter((f) => f.penjaga === "requireSupabaseAuth").map((f) => f.nama),
    ["gantiPasswordAwalFn"],
  );
  assert.deepEqual(
    semua
      .filter((f) => !f.penjaga)
      .map((f) => f.nama)
      .sort(),
    ["ambilBerandaPublikFn", "ambilSitusPublikFn"],
  );

  const folder = join(akar, "src");
  const jumlah = readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entri) => entri.isFile() && /\.tsx?$/.test(entri.name))
    .reduce((total, entri) => {
      const sumber = readFileSync(join(entri.parentPath, entri.name), "utf8");
      return total + (sumber.match(/=\s*createServerFn\(/g)?.length ?? 0);
    }, 0);
  assert.equal(jumlah, semua.length, "Ada deklarasi di luar inventaris");
});

test("SEC-01: penolak RPC mentah berjalan pertama dan pelampir sesi tetap terpasang", () => {
  const sumber = baca("src/start.ts");
  assert.ok(
    /requestMiddleware:\s*\[\s*tolakServerFnMentah\s*,\s*errorMiddleware\s*\]/.test(sumber),
    "Urutan request middleware berubah",
  );
  assert.ok(
    /functionMiddleware:\s*\[\s*lampirkanSesiRpc\s*\]/.test(sumber),
    "Pelampir sesi RPC berubah",
  );
});

test("SEC-14: preview URL nonaktif dan keep_vars tetap aktif", () => {
  const sumber = baca("wrangler.jsonc");
  assert.ok(/"preview_urls"\s*:\s*false/.test(sumber), "preview_urls harus false");
  assert.ok(/"keep_vars"\s*:\s*true/.test(sumber), "keep_vars harus true");
});

function versiTerkunci(lock, paket) {
  const catatan = lock.matchAll(/\["((?:@[^/"]+\/)?[^@"]+)@([^"]+)"/g);
  return [...new Set([...catatan].filter((entri) => entri[1] === paket).map((entri) => entri[2]))];
}

function minimal(versi, batas) {
  if (!/^\d+\.\d+\.\d+$/.test(versi)) return false;
  const nilai = versi.split(".").map(Number);
  const minimum = batas.split(".").map(Number);
  for (let i = 0; i < minimum.length; i++) {
    if (nilai[i] !== minimum[i]) return nilai[i] > minimum[i];
  }
  return true;
}

test("SEC-01 dan SEC-04: versi runtime di bun.lock mencapai minimum perbaikan", () => {
  const lock = baca("bun.lock");
  for (const [paket, batas] of [
    ["@tanstack/react-start", "1.168.60"],
    ["@tanstack/start-server-core", "1.169.39"],
    ["seroval", "1.6.8"],
  ]) {
    const versi = versiTerkunci(lock, paket);
    assert.ok(versi.length > 0, paket + " tidak ada di bun.lock");
    for (const v of versi) assert.ok(minimal(v, batas), paket + " " + v + " di bawah " + batas);
  }
  const seroval = versiTerkunci(lock, "seroval");
  assert.equal(seroval.length, 1, "Ada lebih dari satu versi seroval");
  assert.deepEqual(versiTerkunci(lock, "seroval-plugins"), seroval);
});
