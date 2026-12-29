import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { envUji } from "./helpers/db-uji.mjs";

const mode = process.argv[2];
if (mode !== "mati" && mode !== "menyala") throw new Error("Isi mode mati atau menyala.");
const ketat = mode === "menyala";
const env = envUji();
const captchaToken = ketat ? env.TURNSTILE_UJI_TOKEN : undefined;
if (ketat && !captchaToken) throw new Error("Isi TURNSTILE_UJI_TOKEN dengan token uji Cloudflare.");
const opsi = { auth: { persistSession: false, autoRefreshToken: false } };
const buatKlien = (key) => createClient(env.SUPABASE_URL, key, opsi);
const admin = buatKlien(env.SUPABASE_SERVICE_ROLE_KEY);
const acak = () => "Uji9" + randomBytes(18).toString("base64url");
const email = "uji-auth-" + randomBytes(8).toString("hex") + "@example.net";
const lama = acak();
const baru = acak();

function harusSukses(hasil, langkah) {
  assert.equal(hasil.error?.code ?? (hasil.error ? "galat" : undefined), undefined, langkah);
}

async function masuk(password, token = captchaToken) {
  const klien = buatKlien(env.SUPABASE_PUBLISHABLE_KEY);
  const hasil = await klien.auth.signInWithPassword({
    email,
    password,
    ...(token ? { options: { captchaToken: token } } : {}),
  });
  return { ...hasil, klien };
}

const akun = await admin.auth.admin.createUser({ email, password: lama, email_confirm: true });
harusSukses(akun, "pembuatan akun sintetis");
const id = akun.data.user.id;

try {
  const polos = await masuk(lama, null);
  if (ketat) {
    assert.equal(polos.error?.code, "captcha_failed", "password benar tanpa CAPTCHA");
  } else {
    harusSukses(polos, "login saat CAPTCHA mati");
  }

  const utama = await masuk(lama);
  harusSukses(utama, "login valid");
  const kedua = await masuk(lama);
  harusSukses(kedua, "login perangkat kedua");

  if (ketat) {
    for (const [kode, input] of [
      ["current_password_required", { password: baru }],
      ["current_password_invalid", { password: baru, current_password: acak() }],
    ]) {
      const ditolak = await utama.klien.auth.updateUser(input);
      assert.equal(ditolak.error?.code, kode, "penolakan oleh endpoint Auth");
      harusSukses(await masuk(lama), "password awal masih berlaku sesudah penolakan");
      assert.equal(
        (await masuk(baru)).error?.code,
        "invalid_credentials",
        "password baru belum berlaku",
      );
    }
  }

  const diganti = await utama.klien.auth.updateUser({ password: baru, current_password: lama });
  harusSukses(diganti, "rotasi password dengan password saat ini");
  harusSukses(await masuk(baru), "login dengan password baru");
  assert.equal(
    (await masuk(lama)).error?.code,
    "invalid_credentials",
    "password sebelumnya ditolak",
  );
  harusSukses(await utama.klien.auth.signOut({ scope: "others" }), "cabut sesi lain");
  assert.ok((await kedua.klien.auth.refreshSession()).error, "refresh sesi kedua ditolak");
  harusSukses(await utama.klien.auth.refreshSession(), "refresh sesi perangkat utama");

  const sesudahReset = acak();
  harusSukses(
    await admin.auth.admin.updateUserById(id, { password: sesudahReset }),
    "reset Auth oleh admin",
  );
  harusSukses(await masuk(sesudahReset), "login dengan password reset");
  console.log("Auth Supabase lokal " + mode + ": lulus.");
} finally {
  harusSukses(await admin.auth.admin.deleteUser(id), "hapus akun sintetis");
}
