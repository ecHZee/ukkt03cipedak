/** Syarat password pribadi yang dipakai formulir dan layanan server. */
export function cekPassword(pw: string): string | null {
  if (pw.length < 10) return "Minimal 10 karakter.";
  if (!/[a-zA-Z]/.test(pw) || !/[0-9]/.test(pw)) return "Gabungkan huruf dan angka.";
  return null;
}
