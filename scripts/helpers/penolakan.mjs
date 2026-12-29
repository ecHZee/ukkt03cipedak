import assert from "node:assert/strict";

export function pastikanDitolakSebelumKoneksi(hasil, pesan) {
  assert.ifError(hasil.error);
  assert.equal(hasil.status, 1, "Proses harus berhenti dengan kode 1.");
  assert.doesNotMatch(hasil.stderr, /KONEKSI_UJI_TERPANGGIL/);
  assert.match(hasil.stderr, pesan);
}
