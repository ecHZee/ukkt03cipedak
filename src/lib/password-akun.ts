/** Syarat password pribadi yang dipakai formulir dan layanan server. */
export function cekPassword(pw: string): string | null {
  if (pw.length < 10) return "Minimal 10 karakter.";
  if (!/[a-zA-Z]/.test(pw) || !/[0-9]/.test(pw)) return "Gabungkan huruf dan angka.";
  return null;
}

/** Aturan password baru yang diperiksa saat form dikirim. */
export async function cekPasswordPribadi(pw: string, username: string | null) {
  const masalah = cekPassword(pw);
  if (masalah) return masalah;
  if (new TextEncoder().encode(pw).length > 72) return "Password terlalu panjang untuk disimpan.";

  const normal = pw.toLowerCase();
  const namaAkun = username?.trim().toLowerCase();
  if (normal.includes("cipedak") || (namaAkun && normal.includes(namaAkun))) {
    return "Password tidak boleh memuat username atau kata Cipedak.";
  }

  const { passwordPasaran } = await import("./password-pasaran");
  return passwordPasaran.has(normal) ? "Password ini terlalu umum. Pilih password lain." : null;
}

/** Pesan dari kode stabil Supabase Auth untuk kedua alur ganti password. */
export function pesanGalatPassword(kode: string | undefined, label: string) {
  switch (kode) {
    case "same_password":
      return "Password baru harus berbeda dari yang lama.";
    case "current_password_required":
      return label + " wajib diisi.";
    case "current_password_invalid":
      return label + " salah.";
    default:
      return null;
  }
}
