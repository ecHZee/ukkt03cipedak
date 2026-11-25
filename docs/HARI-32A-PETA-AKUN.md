# Hari 32A — Peta akun dan rencana pengujiannya

25 November 2026 · Dasar kode: `2237f97`, branch `revisi`.

**Status: pemetaan selesai; seluruh skenario di bawah belum dijalankan pada 32A.**
Hanif hanya menyetujui pemetaan kondisi akun dan skenario. Tidak memperbaiki kode,
menjalankan tes aplikasi, membuka dashboard, membuat/reset akun, atau mengubah database.
Tidak menjalankan build, benchmark, push, maupun deploy. Hari 32B–32E belum dimulai.

## Yang sudah tersedia

Alur yang dituju: minta akun secara privat kepada Hanif → menerima username dan
password sementara → login → mengganti password → memakai CMS sesuai peran.
Permintaan/pembagian akun merupakan proses manusia; bukan otomatisasi yang sudah dibuat.

| Tahap | Kondisi yang terlihat pada kode | Batas kesimpulan |
| --- | --- | --- |
| Identitas login | Username dinormalisasi dan dipetakan ke email internal; email penuh juga diterima. | Belum mencoba akun asli atau mencocokkan daftar akun cloud hari ini. |
| Pemeriksaan akun | Sesudah login, aplikasi membaca profil. Profil tidak ada/nonaktif menutup sesi lokal; gangguan pembacaan profil diberi pesan dan tidak otomatis dianggap nonaktif. | Perilaku sesi aktual tetap perlu uji. |
| Hak akses | Halaman Akun dan aksi reset di server dibatasi kepada Super Admin aktif. Ada penjagaan agar reset dashboard tidak menargetkan diri sendiri. | Pemeriksaan tombol saja tidak membuktikan perlindungan server; skenario akses langsung disiapkan. |
| Password sementara | Dashboard membuat password acak dengan sumber acak kriptografis dan pola dua kata + empat angka. | Ragam kombinasi masih terbatas; perlu evaluasi penguatan pada 32B. |
| Reset dashboard | Penanda wajib ganti dipasang sebelum password diubah. Jika langkah Auth gagal, penanda sebelumnya dicoba dipulihkan. Kegagalan audit menghasilkan peringatan. | Penanganan keadaan parsial tersedia dalam kode; belum diuji ulang hari ini. |
| Hasil reset | UI menampilkan password sementara pada dialog dengan tombol salin. Dialog tidak langsung tertutup oleh Escape/klik luar. | Ini bukan bukti password tidak pernah tersimpan dalam clipboard, salinan penerima, atau berkas lama. |
| Login pertama | Popup wajib ganti tidak dapat ditutup dengan Escape/klik luar; tersedia jalan keluar dengan logout. | Popup bukan bukti bahwa seluruh akses langsung sudah terkunci di server. |
| Password pribadi | Validasi aplikasi minimal 10 karakter, huruf dan angka; konfirmasi harus sama. Aplikasi mengubah password di Auth, lalu memperbarui penanda selesai. | Kebijakan Auth cloud dan keterikatan kedua langkah belum diperiksa langsung. |
| Jalur terminal | Ada skrip pembuatan massal dan reset administratif. Reset terminal meminta password dari operator; urutannya berbeda dari dashboard. | Jangan menganggap semua jalur memiliki perilaku identik. Skrip tidak dijalankan. |
| Pembatas percobaan | Form memiliki penundaan setelah lima kegagalan, dicatat di penyimpanan browser. | Pembatas global di server dan konfigurasi Supabase belum diverifikasi. Jangan menganggap pindah browser ikut terkunci. |

Jumlah akun aktif, status wajib ganti tiap orang, kekuatan password yang sedang dipakai,
dan riwayat reset aktual **tidak diperiksa**. Angka audit lama tidak dijadikan kondisi hari ini.

## Prioritas pemeriksaan berikutnya

Ini hasil pembacaan kode, bukan bukti serangan atau konfirmasi celah pada produksi.
Rincian teknis peninjauan disimpan lokal di luar repo publik sampai ditindaklanjuti.

| ID | Yang perlu diperhatikan | Tindak lanjut yang diusulkan |
| --- | --- | --- |
| P32-01 | Generator memang acak, tetapi ruang pilihan password sementara terbatas. | 32B: tetapkan generator yang lebih kuat dan selaraskan jalur yang dipakai. |
| P32-02 | Keterikatan kewajiban ganti password dengan pemeriksaan server belum memadai dalam jalur yang ditinjau. | Prioritas 32B: rancang penjagaan yang tidak bergantung popup; buktikan dengan uji akses langsung. |
| P32-03 | Penanganan sesi yang sudah terbuka ketika reset belum jelas dari alur reset. | 32B: tetapkan perilaku sesi setelah reset; uji tab/perangkat lama dan login baru. |
| P32-04 | Urutan dan pemeriksaan kegagalan reset terminal berbeda dari dashboard. | 32B: sepakati jalur operasional; samakan penjagaan jalur yang tetap digunakan. |

Kebijakan sesi yang perlu diputuskan sebelum implementasi: rekomendasi awal adalah
reset membuat pengguna login ulang sebelum melanjutkan. Ini belum menjadi perilaku
yang terpasang; mekanisme dan batas token lama harus dibuktikan, bukan dijanjikan.

## Skenario yang akan dipakai

Semua hasil berstatus **Belum diuji — 32A hanya menyusun**. Harapan di bawah adalah
kriteria yang akan diperiksa, bukan pernyataan bahwa aplikasi sudah memenuhi semuanya.
Satu skenario dapat mempunyai beberapa variasi peran atau kegagalan.

| ID | Kondisi/tindakan pada akun uji | Hasil yang diharapkan | Status |
| --- | --- | --- | --- |
| AK32-01 | Login dengan identitas/password sah; variasi username dan email yang didukung. | Akun yang benar terbuka dengan hak yang benar; normalisasi tidak menukar identitas. | Belum diuji |
| AK32-02 | Password salah, akun tidak dikenal, dan gangguan jaringan/profil yang disimulasikan. | Pesan kredensial tidak membocorkan keberadaan akun; gangguan dibedakan; form bisa dicoba lagi. | Belum diuji |
| AK32-03 | Akun uji nonaktif: login baru dan akses dengan sesi lama. | Tidak dapat mengakses operasi terlindung; pemulihan koneksi tidak mengaktifkan akun. | Belum diuji |
| AK32-04 | Super Admin uji mereset akun uji lain melalui dashboard. | Password sementara dibuat, wajib ganti aktif, hasil ditampilkan dan audit benar tanpa nilai password. | Belum diuji |
| AK32-05 | Pemanggil anonim, Anggota/Penasihat, Kabid dan BPH mencoba pengelolaan/reset akun secara langsung; variasi reset diri sendiri pada SA. | Ditolak sesuai kewenangan, target tidak berubah, tidak ada password baru dikembalikan. | Belum diuji |
| AK32-06 | Login menggunakan password sementara; coba Escape, klik luar, navigasi dan logout. | Wajib ganti tetap berlaku sebelum menggunakan fungsi terlindung; logout tetap tersedia. | Belum diuji |
| AK32-07 | Akun wajib ganti mencoba aksi terlindung tanpa mengikuti popup. | Server/database menolak tindakan yang semestinya belum boleh, meskipun UI dilewati. | Belum diuji |
| AK32-08 | Akun wajib ganti mencoba mengaku selesai tanpa benar-benar mengganti password. | Kewajiban tidak dapat dihapus melalui pernyataan sepihak pengguna. | Belum diuji |
| AK32-09 | Password terlalu pendek, tanpa huruf/angka, konfirmasi berbeda, dan mengulang password sementara. | Ditolak sesuai kebijakan yang disepakati; kegagalan tidak menghapus kewajiban. Pemeriksaan server turut dibuktikan. | Belum diuji |
| AK32-10 | Ganti ke password pribadi yang sah, logout, lalu login ulang. | Password pribadi bekerja; password sementara tidak bisa dipakai untuk login baru; kewajiban selesai secara benar. | Belum diuji |
| AK32-11 | Reset ketika akun uji masih login di tab/perangkat lain; gunakan sesi/token lama. | Perilaku sesuai keputusan sesi setelah reset; tidak ada jalan melewati wajib ganti atau akses terlarang. | Belum diuji |
| AK32-12 | Injeksi kegagalan penanda, Auth, pemulihan penanda dan audit pada reset. | Tidak ada sukses palsu; keadaan parsial dan pemulihannya jelas. Password yang sudah berlaku tidak hilang hanya karena audit gagal. | Belum diuji |
| AK32-13 | Password berhasil berubah tetapi penyimpanan status selesai gagal; coba muat ulang/pemulihan. | Pesan menjelaskan keadaan sebenarnya; tidak mengaku semua langkah sukses atau membuka akses sebelum syarat terpenuhi. | Belum diuji |
| AK32-14 | Dialog hasil reset ditutup/dibuka kembali; tinjau log, penyimpanan browser dan reset terminal dengan fixture. | Tidak ada fitur mengambil ulang password lama; nilai tidak bocor ke log/audit/URL. Perbedaan jalur terminal terungkap dan ditangani. | Belum diuji |

Rencana ini memperluas kasus akun AKN01–AKN04 pada
[skenario uji tim](SKENARIO-UJI-TIM.md); tidak menggantikan 44 kasus peserta atau mengisi hasil UAT.

## Tes lama yang sudah tersedia, bukan hasil baru

`scripts/test-ketahanan-akun.mjs` memuat **7 tes mock layanan**: kegagalan penanda,
Auth, ban, pembukaan ban, audit reset, audit status, dan reset normal. Itu inventaris
source, bukan tujuh kelulusan baru. Mock tidak membuktikan UI, token/sesi nyata,
aturan database cloud, atau pencabutan akses pada perangkat lain.

Pencarian sumber juga menemukan referensi kewajiban password pada suite pengaturan
DB dan tes JWT nonaktif pada suite DB. Tidak ada suite yang dijalankan pada 32A;
inventaris ini tidak mengklaim mencakup seluruh pengujian proyek.

## Batas pelaksanaan nanti

- 32B/32C baru dijalankan setelah arahan Hanif; skenario dipilih bertahap, tidak diborong.
- Mulai dari fixture/mock terisolasi. Login browser memakai akun uji di localhost,
  bukan sesi atau akun asli Hanif/pengurus. Uji cloud yang menulis perlu lingkungan
  dan batas fixture yang jelas terlebih dahulu karena database proyek dipakai produksi.
- Tidak menyiarkan percobaan login, memindai layanan tanpa batas, atau menghabiskan
  kuota untuk membuktikan rate limit. Gunakan simulasi dan sampel yang disetujui.
- Hasil nanti mencatat waktu, versi, peran, harapan/aktual, status, bukti dan cleanup;
  jangan memakai HTTP 200 saja sebagai bukti operasi berhasil.
- Tidak mencatat password/token pada laporan, screenshot, Git atau percakapan.
- Batas satu sesi pengujian disepakati sebelum mulai; hambatan dilaporkan sebelum
  memperluas pekerjaan. Tidak menjalankan Lighthouse untuk pemetaan akun.

## Sumber yang ditinjau

- [Login](../src/routes/login.tsx), [layanan Auth](../src/services/auth.ts),
  [penjaga admin](../src/routes/admin.tsx), [kerangka CMS](../src/components/admin/AdminShell.tsx).
- [Pengelolaan akun UI](../src/routes/admin.users.tsx),
  [fungsi akun](../src/services/akun.functions.ts), [layanan akun server](../src/services/akun.server.ts),
  [popup wajib ganti](../src/components/admin/GantiPasswordWajib.tsx).
- [Middleware token](../src/integrations/supabase/auth-middleware.ts),
  [migrasi akun](../supabase/migrations/20261001152628_akun_dari_jabatan.sql),
  [migrasi helper peran](../supabase/migrations/20260930161751_role_programmer_admin.sql).
- [Skrip akun terminal](../scripts/akun.mjs),
  [tes mock ketahanan akun](../scripts/test-ketahanan-akun.mjs).

Source lokal tidak membuktikan kesamaan konfigurasi/fungsi database live hari ini.
**Definisi selesai 32A:** peta alur tersedia, risiko dipisahkan dari bukti runtime,
skenario dan kriteria hasil tertulis, serta batas pekerjaan berikutnya jelas.
