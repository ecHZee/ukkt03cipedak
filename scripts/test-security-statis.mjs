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
