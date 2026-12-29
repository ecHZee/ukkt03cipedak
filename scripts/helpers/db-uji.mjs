import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";

const AKAR = new URL("../../", import.meta.url);
const WAJIB = ["SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY", "SUPABASE_SERVICE_ROLE_KEY"];

export function pastikanLokal(alamat) {
  let url;
  try {
    url = new URL(alamat);
  } catch {
    throw new Error("Tes dihentikan: SUPABASE_URL uji bukan alamat yang sah.");
  }
  const lokal = ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
  if (!lokal || url.protocol !== "http:" || url.username || url.password)
    throw new Error(
      "Tes dihentikan: SUPABASE_URL uji harus Supabase lokal (http://127.0.0.1:...).",
    );
  return url;
}

export function envUji(file = fileURLToPath(new URL(".env.uji.local", AKAR))) {
  if (!existsSync(file))
    throw new Error("Tes dihentikan: buat .env.uji.local dari keluaran `supabase start`.");
  const env = parseEnv(readFileSync(file, "utf8"));
  const kosong = WAJIB.filter((kunci) => !env[kunci]);
  if (kosong.length) throw new Error(`Tes dihentikan: ${kosong.join(", ")} masih kosong.`);
  pastikanLokal(env.SUPABASE_URL);
  return Object.freeze({ ...env });
}

export function sqlLokal(sql) {
  envUji();
  const toml = readFileSync(new URL("supabase/config.toml", AKAR), "utf8");
  const id = toml.match(/^project_id\s*=\s*"([A-Za-z0-9_.-]+)"/m)?.[1];
  if (!id) throw new Error("project_id di supabase/config.toml tidak terbaca.");
  try {
    return execFileSync(
      "docker",
      [
        "exec",
        "-i",
        `supabase_db_${id}`,
        "psql",
        "-U",
        "postgres",
        "-d",
        "postgres",
        "-v",
        "ON_ERROR_STOP=1",
        "-v",
        "VERBOSITY=terse",
        "-qAtX",
      ],
      { input: sql, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] },
    ).trim();
  } catch (e) {
    throw new Error(`SQL uji gagal: ${String(e.stderr ?? "").trim() || "Docker tidak siap"}`);
  }
}
