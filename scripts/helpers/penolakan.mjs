import assert from "node:assert/strict";

export function pastikanDitolakSebelumKoneksi(hasil, pesan) {
  assert.ifError(hasil.error);
  assert.equal(hasil.status, 1, "Proses harus berhenti dengan kode 1.");
  assert.doesNotMatch(hasil.stderr, /KONEKSI_UJI_TERPANGGIL/);
  assert.match(hasil.stderr, pesan);
}

/** Menamai hasil satu aksi, supaya salah ketik kolom tidak lagi dihitung sebagai "ditolak". */
export function jenisPenolakan({ data, error, status } = {}) {
  if (status === 0) return "jaringan";
  if (error) {
    if (error.code) return String(error.code); // Postgres (42501) atau PostgREST (PGRST202)
    const pesan = String(error.message ?? "");
    if (/row-level security/i.test(pesan)) return "storage-403";
    if (/mime type/i.test(pesan)) return "storage-415";
    if (/object not found/i.test(pesan)) return "storage-404";
    if (error.statusCode) return `storage-${error.statusCode}`;
    return "tanpa-kode";
  }
  if (Array.isArray(data) && data.length === 0) return "baris=0";
  // RPC `returns void` yang BERHASIL juga berakhir di sini. Jangan dianggap penolakan.
  if (data == null) return "kosong-tanpa-error";
  return "BERHASIL";
}

/** `harap`: satu kode, atau beberapa kode yang memang setara. */
export function cocokPenolakan(hasil, harap) {
  const daftar = [harap].flat();
  const sah = /^(baris=0|storage-\d{3}|PGRST\d{3}|PT\d{3}|[0-9A-Z]{5})$/;
  if (!daftar.length || daftar.some((h) => typeof h !== "string" || !sah.test(h)))
    throw new Error("Isi kode penolakan yang diharapkan, misalnya 42501.");
  const nyata = jenisPenolakan(hasil);
  return { lolos: daftar.includes(nyata), nyata, harap: daftar.join(" atau ") };
}
