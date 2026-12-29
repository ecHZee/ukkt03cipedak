/**
 * Login pengurus (Supabase Auth).
 *
 * - Login memakai USERNAME (mis. `nama.belakang`). Di balik layar diubah menjadi email internal
 *   `<username>@akun.katar-rw03.internal` yang tidak pernah dikirimi email. Email asli juga diterima
 *   (dipakai akun Super Admin).
 * - Akun dibuat Super Admin lewat `npm run akun`; pendaftaran publik dimatikan di Supabase.
 * - Role diturunkan dari jabatan di tabel pengurus (lihat migrasi akun_dari_jabatan).
 * - Halaman admin hanya "pintu depan": hak akses sebenarnya ditegakkan RLS di database.
 */
import { hapusSesiSupabaseLokal, supabase } from "@/integrations/supabase/client";
import { DOMAIN_AKUN, type Role } from "@/constants/site";
import { cekPasswordPribadi, pesanGalatPassword } from "@/lib/password-akun";

export { cekPassword } from "@/lib/password-akun";

export type Akun = {
  id: string;
  username: string | null;
  nama: string;
  role: Role;
  /** null = BPH / Super Admin / Penasihat */
  bidangId: string | null;
  bidangNama: string | null;
  pengurusId: string | null;
  /** Label siap tampil, mis. "Super Admin", "Admin Level 1 · BPH", "Admin Level 2 · Media", "Anggota · Media". */
  label: string;
  /** Boleh melihat & menyetujui semua bidang (BPH & Super Admin). */
  lintasBidang: boolean;
  /** Admin (bisa menyetujui di jangkauannya). */
  admin: boolean;
  /** Boleh membuat/mengubah konten: admin, atau anggota yang diberi izin kontribusi. */
  bolehKontribusi: boolean;
  harusGantiPassword: boolean;
  emailKontak: string | null;
  noHp: string | null;
};

function labelAkun(role: Role, bidangNama: string | null) {
  if (role === "super_admin") return "Super Admin";
  // Level 1 = BPH (kelola pengurus & semua bidang) · Level 2 = Kepala Bidang (bidangnya saja)
  if (role === "admin") return bidangNama ? `Admin Level 2 · ${bidangNama}` : "Admin Level 1 · BPH";
  return bidangNama ? `Anggota · ${bidangNama}` : "Penasihat";
}

/** Akun yang sedang login, atau null. Menutup sesi bila profil tidak ada / nonaktif. */
export async function ambilAkunSaya(): Promise<Akun | null> {
  const { data } = await supabase.auth.getSession();
  const user = data.session?.user;
  if (!user) return null;

  const { data: p, error } = await supabase
    .from("profiles")
    .select(
      "id, username, nama_tampilan, role, aktif, bidang_id, pengurus_id, izin_kontribusi, harus_ganti_password, email_kontak, no_hp, bidang(nama_singkat)",
    )
    .eq("id", user.id)
    .maybeSingle();

  // Gangguan sementara (jaringan, server sedang dimuat ulang) TIDAK boleh mengeluarkan pengguna.
  if (error) throw new Error("Gagal memeriksa akun. Periksa koneksi lalu muat ulang halaman.");
  // Hanya profil yang memang tidak ada / dinonaktifkan yang menutup sesi.
  if (!p || !p.aktif) {
    await supabase.auth.signOut({ scope: "local" });
    return null;
  }

  const bidangNama = p.bidang?.nama_singkat ?? null;
  const admin = p.role === "super_admin" || p.role === "admin";
  return {
    id: p.id,
    username: p.username,
    nama: p.nama_tampilan,
    role: p.role,
    bidangId: p.bidang_id,
    bidangNama,
    pengurusId: p.pengurus_id,
    label: labelAkun(p.role, bidangNama),
    lintasBidang: p.role === "super_admin" || (p.role === "admin" && p.bidang_id === null),
    admin,
    bolehKontribusi: admin || p.izin_kontribusi,
    harusGantiPassword: p.harus_ganti_password,
    emailKontak: p.email_kontak,
    noHp: p.no_hp,
  };
}

/** Username atau email → email untuk Supabase Auth. */
export function keEmailLogin(identitas: string) {
  const s = identitas.trim().toLowerCase();
  return s.includes("@") ? s : `${s}@${DOMAIN_AKUN}`;
}

export type HasilMasuk =
  | { ok: true; akun: Akun }
  | { ok: false; pesan: string; sementara?: boolean };

export async function masuk(
  identitas: string,
  password: string,
  captchaToken?: string,
): Promise<HasilMasuk> {
  const { error } = await supabase.auth.signInWithPassword({
    email: keEmailLogin(identitas),
    password,
    ...(captchaToken ? { options: { captchaToken } } : {}),
  });
  if (error) {
    if (error.code === "captcha_failed") {
      return {
        ok: false,
        sementara: true,
        pesan:
          "Verifikasi keamanan belum berhasil. Jika widget tidak tampil, izinkan Cloudflare Turnstile, lalu muat ulang dan coba lagi.",
      };
    }
    if (
      error.name === "AuthRetryableFetchError" ||
      error.status === 0 ||
      (error.status ?? 0) >= 500
    )
      return {
        ok: false,
        sementara: true,
        pesan: "Koneksi login belum tersedia. Periksa koneksi lalu coba lagi.",
      };
    // Pesan sengaja sama untuk akun tak terdaftar & password salah (tidak membocorkan akun).
    if (error.status === 429) {
      return {
        ok: false,
        pesan: "Terlalu banyak percobaan. Tunggu beberapa menit lalu coba lagi.",
      };
    }
    // Akun yang dinonaktifkan Super Admin juga diblokir di Supabase Auth.
    if (error.code === "user_banned") {
      return { ok: false, pesan: "Akun ini sedang tidak aktif. Hubungi Kabid atau BPH." };
    }
    return { ok: false, pesan: "Username atau password salah." };
  }
  const akun = await ambilAkunSaya();
  if (!akun) {
    return { ok: false, pesan: "Akun ini sedang tidak aktif. Hubungi Kabid atau BPH." };
  }
  return { ok: true, akun };
}

export async function keluar() {
  const keluarAuth = (scope: "global" | "local") =>
    supabase.auth.signOut({ scope }).catch(() => ({ error: true }));
  const global = await keluarAuth("global");
  if (!global.error) return { ok: true, semuaPerangkat: true };

  const lokal = await keluarAuth("local");
  if (lokal.error) {
    try {
      await hapusSesiSupabaseLokal();
    } catch {
      return { ok: false, semuaPerangkat: false };
    }
  }
  return { ok: true, semuaPerangkat: false };
}

export async function akhiriSesiPerangkatLain() {
  const { error } = await supabase.auth.signOut({ scope: "others" }).catch(() => ({ error: true }));
  return !error;
}

export const PESAN_PERANGKAT_LAIN = "Sesi di perangkat lain belum tentu berakhir.";

export async function gantiPassword(baru: string, lama: string, username: string | null) {
  if (!lama || lama.length > 72) throw new Error("Isi password lama dengan benar.");
  const masalah = await cekPasswordPribadi(baru, username);
  if (masalah) throw new Error(masalah);
  const { error } = await supabase.auth.updateUser({ password: baru, current_password: lama });
  if (error) {
    throw new Error(
      pesanGalatPassword(error.code, "Password lama") ?? "Gagal mengganti password. Coba lagi.",
    );
  }
  return akhiriSesiPerangkatLain();
}

export async function ubahProfilSaya(nama: string, email: string, hp: string) {
  const { error } = await supabase.rpc("ubah_profil_saya", {
    p_nama: nama,
    p_email: email,
    p_hp: hp,
  });
  if (error) {
    if (/email_kontak/i.test(error.message)) throw new Error("Format email tidak valid.");
    if (/no_hp/i.test(error.message)) throw new Error("Format nomor HP tidak valid.");
    console.warn("ubah_profil_saya gagal", error.code);
    throw new Error("Profil belum berhasil disimpan. Coba lagi.");
  }
}

export async function ubahFotoSaya(fotoPath: string | null, izinTampil: boolean) {
  const { simpanFotoProfilFn } = await import("./foto-profil.functions");
  return simpanFotoProfilFn({ data: { path: fotoPath, izin: izinTampil } });
}

export async function aturIzinKontribusi(profilId: string, izin: boolean) {
  const { error } = await supabase.rpc("atur_izin_kontribusi", {
    p_profil: profilId,
    p_izin: izin,
  });
  if (error) throw new Error("Kamu tidak berhak mengatur izin akun ini.");
}

export { tujuanAman } from "@/lib/tujuan-masuk";
