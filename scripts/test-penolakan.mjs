import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { envUji, pastikanLokal } from "./helpers/db-uji.mjs";
import { pastikanDitolakSebelumKoneksi } from "./helpers/penolakan.mjs";

test("pagar database hanya menerima HTTP loopback tanpa kredensial URL", () => {
  for (const host of ["127.0.0.1", "localhost", "[::1]"])
    assert.equal(pastikanLokal(`http://${host}:54321`).hostname, host);
  for (const alamat of [
    "https://contoh.supabase.co",
    "http://contoh.supabase.co",
    "http://localhost.contoh.test",
    "http://192.0.2.1",
    "https://localhost",
    "http://uji:dummy@localhost",
    "bukan URL",
  ]) {
    assert.throws(() => pastikanLokal(alamat), /Tes dihentikan/);
  }
});

test("env uji wajib lengkap dan host jauh ditolak sebelum fungsi koneksi", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "katar-db-uji-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, ".env.uji.local");
  assert.throws(() => envUji(file), /buat .env.uji.local/);
  writeFileSync(file, "SUPABASE_URL=http://localhost:54321\n");
  assert.throws(() => envUji(file), /SUPABASE_PUBLISHABLE_KEY.*masih kosong/);

  const kunci = "SUPABASE_PUBLISHABLE_KEY=dummy\nSUPABASE_SERVICE_ROLE_KEY=dummy\n";
  writeFileSync(file, `SUPABASE_URL=http://localhost:54321\n${kunci}`);
  assert(Object.isFrozen(envUji(file)));
  writeFileSync(file, `SUPABASE_URL=https://contoh.supabase.co\n${kunci}`);
  const modul = new URL("./helpers/db-uji.mjs", import.meta.url);
  const hasil = spawnSync(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `import { envUji } from ${JSON.stringify(modul.href)};
    globalThis.fetch = () => { throw new Error("KONEKSI_UJI_TERPANGGIL"); };
    fetch(envUji(${JSON.stringify(file)}).SUPABASE_URL);`,
    ],
    { encoding: "utf8" },
  );
  pastikanDitolakSebelumKoneksi(hasil, /SUPABASE_URL uji harus Supabase lokal/);
  assert.doesNotMatch(hasil.stderr, /contoh\.supabase\.co/);
});
