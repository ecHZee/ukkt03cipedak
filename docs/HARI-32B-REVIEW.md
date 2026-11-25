# Hari 32B — Password sementara dan sesi setelah reset

25 November 2026 · Branch `revisi` · Implementasi dan pengujian lokal

## Cara kerjanya

- Super Admin mereset akun lewat dashboard. Server membuat password sementara acak
  36 karakter (24 byte dari generator kriptografis) dan mengirim perubahan password
  serta penanda reset bersama-sama dalam satu pembaruan Auth. Pemicu PostgreSQL
  menyalakan kewajiban ganti dan mencatat batas sesi dalam transaksi yang sama.
- Login dengan password sementara membuka halaman **Ganti Password**. Fungsi
  privat, aturan akses tabel dan Storage memeriksa status akun di server atau
  database. Halaman penggantian masih dapat membaca profilnya sendiri.
- Setelah Auth menerima password pribadi, layanan server menyelesaikan kewajiban
  untuk sesi dan penanda reset yang masih berlaku. Jika tahap penyimpanan status
  gagal, aplikasi melaporkan bahwa password telah berubah dan akses belum selesai.
- Setelah Super Admin mereset akun, server menolak token lama untuk akses privat.
  Database juga memeriksa waktu pembuatan sesi sehingga klaim yang diperbarui
  tidak menghidupkan sesi sebelum reset. URL unduhan bertanda tangan yang sudah
  diterbitkan tetap mengikuti masa berlakunya sendiri.
- Skrip terminal memakai transaksi reset yang sama. Jalur reset terminal tetap
  meminta input tersembunyi operator. Generator acak digunakan pada dashboard
  dan penyediaan akun lewat terminal.

[Aturan database](../supabase/migrations/20261125094500_jaga_password_sementara.sql) ·
[Layanan penggantian](../src/services/password.server.ts) ·
[Penjaga fungsi privat](../src/integrations/supabase/akses-akun.ts)

## Bukti uji

| Pemeriksaan | Hasil |
| --- | --- |
| Build, TypeScript, lint | Lolos. Lint 0 error dan 7 peringatan Fast Refresh yang sudah ada. |
| Unit | 171 lulus. Tes ketahanan layanan mencakup generator, kegagalan Auth saat reset dan audit setelah reset. |
| PostgreSQL lokal | 21 migrasi terpasang pada lingkungan uji. 18 pemeriksaan lulus untuk status akun, sesi lama, hak akses privat, profil dan Storage; fixture SQL di-rollback. |
| Supabase Auth lokal | 14 pemeriksaan lulus. Dua sesi lama ditolak oleh database dan refresh token lama ditolak Auth. Login dengan password lama ditolak. Password sementara membuka sesi wajib ganti, password yang sama ditolak, password pribadi bisa dipakai untuk login ulang, dan password sementara berhenti berlaku. Dua sesi lama tetap ditolak setelah penggantian selesai. |
| Bundle peramban | Pencarian penanda reset, pemanggil penyelesaian internal, dan awalan generator tidak menemukan ketiganya di aset JS klien. |

[Fixture RLS](../scripts/test-password-rls.sql) ·
[Tes unit ketahanan akun](../scripts/test-ketahanan-akun.mjs) ·
[Peta skenario 32A](HARI-32A-PETA-AKUN.md)

## Batas hasil

Uji integrasi memakai akun sintetis, PostgreSQL lokal dan Supabase Auth v2.198.0.
Supabase Auth dikompilasi secara lokal dengan penyesuaian listener TCP Windows.
Layanan ganti password memanggil Auth asli lewat HTTP dan RPC PostgreSQL lewat
adapter uji. Layanan PostgREST produksi dan kegagalan jaringan sesudah Auth
sukses belum diuji. Bukti mentah disimpan di folder uji lokal di luar repo.

Migrasi dan aplikasi harus dirilis secara terkoordinasi saat penayangan disetujui.
Kode dan migrasi masih lokal. Akun pengurus dan database produksi tidak disentuh.
Cakupan uji peserta serta Hari 32C belum dimulai.


## Penutupan uji klik di localhost

| Pemeriksaan | Hasil |
| --- | --- |
| Login sebelum reset | Akun sintetis dapat membuka Bantuan pengurus pada 1440 × 900. |
| Login dengan password sementara | Formulir wajib ganti terbuka dengan tujuan kembali ke Bantuan pengurus. Tidak ada geser samping pada 375 × 740 dan 1440 × 900. |
| Simpan password pribadi | Hanif mengisi dan menyimpan di browser. Halaman Bantuan pengurus terbuka kembali, dialog hilang, dan konsol tab akhir mencatat 0 error. RPC penyelesaian mengembalikan sukses. |
| Sesi pembanding sebelum reset | Status database aktif sebelum reset dan masuk ulang segera setelah reset. Refresh token lama ditolak Auth. Sesudah password pribadi disimpan, sesi pembanding tetap berstatus masuk ulang. |
| Password sementara setelah selesai | Percobaan login ulang ditolak Auth. |

Muat ulang pertama di tab lama sempat menghasilkan galat jaringan pada browser.
Uji klik berlanjut dari tab lokal baru. Pencabutan sesi lama dibuktikan dengan
sesi pembanding nyata lewat PostgreSQL dan Supabase Auth lokal. Uji ini memakai
adapter REST lokal untuk menghubungkan aplikasi dengan database uji.

Akun sintetis dan berkas password sementara sudah dibersihkan. Tab dan server
uji ditutup. Produksi, push, dan Hari 32C tetap menunggu arahan.
