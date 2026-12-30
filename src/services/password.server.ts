import { alamatSupabaseRuntime, kunciPublikSupabaseRuntime } from "@/integrations/supabase/env";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { cekPasswordPribadi, pesanGalatPassword } from "@/lib/password-akun";

type PermintaanGanti = {
  db: SupabaseClient<Database>;
  id: string;
  sesi: string;
  reset: string | null;
  token: string;
  password: string;
  passwordLama: string;
};

export async function gantiPasswordAwal({
  db,
  id,
  sesi,
  reset,
  token,
  password,
  passwordLama,
}: PermintaanGanti) {
  const akses = await db.rpc("status_akses_akun");
  if (akses.error) throw new Error("Akses akun belum dapat diperiksa. Coba lagi.");
  if (akses.data !== "wajib_ganti")
    throw new Error("Muat ulang halaman untuk memeriksa sesi akunmu.");

  const profil = await db.from("profiles").select("username").eq("id", id).single();
  if (profil.error) throw new Error("Profil akun belum dapat diperiksa. Coba lagi.");
  const masalah = await cekPasswordPribadi(password, profil.data.username);
  if (masalah) throw new Error(masalah);

  // Gunakan identitas pemilik di Auth agar kebijakan password dan sesi Supabase tetap berlaku.
  // Klien server tidak menyimpan sesi browser, jadi teruskan Bearer terverifikasi ke API Auth.
  const r = await fetch(new URL("/auth/v1/user", alamatSupabaseRuntime()!), {
    method: "PUT",
    headers: {
      apikey: kunciPublikSupabaseRuntime()!,
      Authorization: token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ password, current_password: passwordLama }),
    signal: AbortSignal.timeout(12_000),
  }).catch(() => null);
  if (!r) throw new Error("Status perubahan belum dapat dipastikan. Muat ulang dan periksa sesi.");
  if (!r.ok) {
    const galat = (await r.json().catch(() => null)) as {
      error_code?: string;
      code?: string;
    } | null;
    const pesan = pesanGalatPassword(galat?.error_code ?? galat?.code, "Password sementara");
    if (pesan) throw new Error(pesan);
    if (r.status === 401 || r.status === 403)
      throw new Error("Sesi tidak bisa digunakan. Keluar dan masuk lagi.");
    throw new Error(
      "Password belum berhasil diganti. Coba password lain atau hubungi Super Admin.",
    );
  }

  await r.body?.cancel().catch(() => undefined);

  // Hanya server ini yang boleh menyelesaikan flag sesudah Auth menyatakan sukses.
  const hasil = await supabaseAdmin.rpc("selesaikan_password_terverifikasi", {
    p_id: id,
    p_sesi: sesi,
    p_reset: reset,
  });
  if (hasil.error || hasil.data !== true) {
    throw new Error(
      "Password sudah diubah, tetapi status akses belum tersimpan. Muat ulang. Jika masih diminta, pilih password yang berbeda atau hubungi Super Admin.",
    );
  }
}
