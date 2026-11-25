# Hari 32C — QA otomatis dan pemeriksaan akses lokal

25 November 2026 · Branch `revisi` · Kode uji basis `67cf93c`

## Hasil

| Lapisan | Hasil | Cakupan |
| --- | --- | --- |
| Unit | 171/171 | Berita, kegiatan, galeri, organisasi, pengaturan, media, tautan dan SEO. |
| Integrasi database | 145/145 | Supabase Auth, PostgREST 16.4, dan PostgreSQL 17.11 di localhost. Draf, review, terbit, peran, kontak privat, arsip, dan metadata Storage. |
| Regresi password dan sesi | 18/18 | Fixture SQL transaksi terisolasi. Termasuk akun wajib ganti, sesi sebelum reset, dan penolakan baca/tulis privat. |
| Aplikasi di Wrangler lokal | 26/26 | HTML lengkap pada 15 halaman, rute tidak ditemukan, akses dokumen, fungsi server, dan pemeriksaan 136 aset JavaScript klien. |
| Build langsung di Node | 26/27 | Galat render awal pada `/admin` tercatat pada uji pembanding ini. |
| Build, TypeScript, lint | Lulus | Lint 0 error dan 7 peringatan Fast Refresh yang sudah ada. |

Suite integrasi memakai salinan sementara `scripts/test-db.mjs` dengan tujuan
HTTP yang dikunci ke loopback dan kredensial sintetis. PostgREST dan Auth
menangani permintaan sungguhan. Pengujian yang membutuhkan layanan HTTP Supabase
Storage ditinggalkan atau diganti pemeriksaan metadata `storage.objects` lewat
aturan RLS yang sama di database. Bukti ini mencakup aturan metadata, sedangkan
perpindahan byte, pembuatan URL unduhan bertanda tangan, dan layanan B2 belum diuji.
Lima pemeriksaan publik gagal pada percobaan awal karena token anonim pada alat
uji belum berbentuk JWT. Setelah diperbaiki, rangkaian lengkap diulang dan lulus.
Tidak ada perubahan ke kode aplikasi.

[Uji integrasi dasar](../scripts/test-db.mjs) ·
[Fixture password](../scripts/test-password-rls.sql) ·
[PostgREST 16.4](https://github.com/PostgREST/postgrest/releases/tag/v16.4) ·
[Wrangler lokal](https://developers.cloudflare.com/workers/local-development/)

## Pemeriksaan akses

- Tamu hanya melihat dokumen publik. Gateway web mengembalikan 404 untuk
  dokumen BPH dan menyembunyikan judul serta path-nya. Akun uji BPH berhasil
  membaca dokumen yang sama lewat API database sebagai kontrol positif.
- Anggota, akun wajib ganti, akun nonaktif, dan tamu ditolak saat meminta
  pengaturan melalui fungsi server. BPH berhasil membuka pengaturan. Daftar
  akun terbuka untuk Super Admin dan ditolak untuk BPH.
- Fungsi server mengirim status HTTP 200 saat mengemas beberapa galat. Tes
  memeriksa pesan penolakan, ketiadaan hasil privat, dan header `no-store`.
- Aset JS klien diperiksa terhadap penanda implementasi layanan privat dan
  nilai service key sintetis. Tidak ditemukan kecocokan pada 136 berkas.

## Temuan terbuka

| Temuan | Bukti dan dampak |
| --- | --- |
| Fungsi server belum diberi arahan `noindex` yang sesuai | Build memakai awalan `/_serverFn/`, sementara aturan di `src/server.ts` dan `src/seo/sitemap.ts` masih menyebut `/_server/`. Header kosong teramati pada fungsi yang diuji. `no-store` dan pemeriksaan akses berfungsi pada sampel. |
| Render `/admin` berbeda antar-runtime | Pemanggilan build langsung dari Node mengembalikan HTTP 200 lalu gagal saat membaca aliran HTML. Pengujian via HTTP di Wrangler lokal menerima HTML lengkap pada rute yang sama. Dampak pada server produksi belum diukur. |

## Penutupan

Akun, metadata objek, antrean arsip, audit dokumen uji, dan role database
sementara terverifikasi bersih. Server dan port QA ditutup. Bukti keluaran tes
tersimpan pada folder lokal `_qa-hari32/32c` di luar repo. Sesi 32C berfokus pada pengujian otomatis. Produksi, deploy, dan
Hari 32D belum dikerjakan.
