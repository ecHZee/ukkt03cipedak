# Backup Konteks Proyek — Platform Digital Karang Taruna RW 03 Cipedak

> **WAJIB DIBACA PERTAMA** oleh siapa pun (manusia atau AI agent) sebelum mengerjakan apa pun di repo ini.
> Urutan baca: **file ini → bagian paling bawah `DEVLOG.md` → `docs/SCHEDULE.md`**.
> File ini merangkum percakapan Hanif × Claude Code (29 Sep – 1 Okt 2026) supaya konteks tidak hilang
> walau riwayat chat dipadatkan (auto-compact) atau pindah ke sesi baru.
> Terakhir diperbarui: 2026-11-25 11:08 WIB — Noindex fungsi server dan render awal admin diperbaiki serta terverifikasi lokal. 172 unit, 12 Node dari proses baru, 13 Wrangler lokal dan uji browser lulus. Produksi belum disentuh. 32D menunggu arahan. Lihat docs/HARI-32C-REVIEW.md.

---

## 1. Siapa & apa

- **Hanif** (Hanif Muhammad Zhafran Sutisna, S.Kom.) — anggota Bid. Media KT RW 03, sekaligus programmer &
  Super Admin web. Lebih nyaman berbahasa santai ("beb"), Bahasa Indonesia. Pakai **Antigravity IDE**
  (perintah `agy .` / `anti .` membuka Antigravity **IDE**, bukan versi agentic).
- Proyek: website profil + CMS **Karang Taruna RW 03, Kel. Cipedak, Kec. Jagakarsa, Jakarta Selatan**.
- Awalnya dibuat dengan Lovable + Hermes Agent (hasil: maket UI tanpa backend). Diaudit & dirombak oleh Claude Code.
- Repo: `github.com/ecHZee/ukkt03cipedak`, folder lokal `katar_profile/ukkt03cipedak`.
- Target utama: **"deploy lalu ditinggal"** — pengurus mengelola sendiri tanpa developer.

## 2. Aturan kerja (wajib)

1. Baca file ini + bawah `DEVLOG.md` sebelum mulai. Setiap sesi kerja **tambahkan 1 section di bawah `DEVLOG.md`**
   (append-only, jangan ubah section lama; waktu WIB).
2. Kerja di branch **`revisi`**; commit + push tiap akhir sesi. `main` hanya di-merge saat checkpoint
   (Checkpoint 1 sudah). `main` terhubung ke Lovable — **editor Lovable tidak dipakai lagi**, jangan force-push.
3. Supabase CLI **selalu** `npm run db -- <perintah>` (token akun Katar dari `.env.local`), **bukan** `npx supabase`
   — komputer Hanif punya `SUPABASE_ACCESS_TOKEN` global milik akun pribadi (proyek yolimen) yang harus tetap ada.
4. Rahasia (`.env.local`, token, password) tidak pernah dikirim lewat chat, di-screenshot, atau di-commit.
   Folder `rahasia/` (password awal akun) diabaikan git.
5. Jangan `git checkout -- src/routeTree.gen.ts` bila ada route baru — file itu harus ikut di-commit.
6. Migrasi database: tulis file SQL langsung di `supabase/migrations/<timestamp>_nama.sql`
   (`supabase migration new` pernah macet), lalu `npm run db -- db push --yes`.
7. Sebelum commit: `npx tsc --noEmit`, `npx eslint .` (0 error; 7 warning bawaan shadcn wajar),
   `npm run build`, dan `npm run test:db` bila menyentuh database.
8. Tes di browser panel: jangan logout sesi milik Hanif; pakai akun uji sementara lalu hapus.
9. Perubahan besar → tanya dulu; Hanif suka diberi pilihan + rekomendasi.

## 3. Stack & infrastruktur

| Bagian            | Pakai                                                                                                           | Catatan                                                                          |
| ----------------- | --------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Framework         | TanStack Start (React 19, SSR, Vite)                                                                            | route file-based di `src/routes`                                                 |
| UI                | Tailwind v4 + shadcn/ui                                                                                         | warna Benhur Blue #0047AB + Gold #D4A017, batik halus                            |
| Database & Auth   | Supabase **"Profile Web Database"** (ref `twmbcxjojknjtjwtntxr`, Singapore, Free)                               |                                                                                  |
| Media             | **B2 privat** untuk media CMS; **Supabase Storage** untuk foto profil/PDF                                       | R2 belum diaktifkan; snapshot Storage/B2 ke Drive privat sejakHari28             |
| Hosting           | **Cloudflare Workers** `katar-rw03`, alamat utama **https://ukkt03cipedak.pages.dev** via Pages Service Binding | auto-build Worker tiap push `revisi`; URL workers.dev tetap tersedia             |
| Anti-pause+backup | repo PRIVATE `ecHZee/katar-rw03-backup` (GitHub Actions)                                                        | ping tiap2hari; SQL Minggu01WIB → ZIP Storage/B2 ke Drive privat,4snapshot aktif |
| Email Katar       | ukktrw03cipedak@gmail.com                                                                                       |                                                                                  |

Env (`.env.local`, lihat `.env.example`): `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_URL`,
`SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (sb*secret*), `SUPABASE_ACCESS_TOKEN` (sbp\_, akun Katar),
`VITE_SITE_URL`. Pendaftaran publik di Supabase Auth **dimatikan**.

## 4. Data organisasi (sumber resmi)

- SK Karang Taruna Kelurahan Cipedak **No. 003/SK/KT-Cipedak/VI/2025**, ditetapkan **05 Juni 2025**
  (tanggal pelantikan belum dikonfirmasi Ketua → `tanggal_pelantikan` null). Masa bakti 2025–2028.
- **61 pengurus**: 2 Penasihat, 8 BPH (Ketua, 3 Wakil Ketua, Sekretaris+Wakil, Bendahara+Wakil), 51 anggota bidang.
  "59 pengurus aktif" = tanpa penasihat. **Kabid = nama urutan pertama** tiap bidang di SK.
- 7 bidang (nama revisi 1 Okt 2026; slug tetap):
  `okk` Organisasi, Kaderisasi, Keanggotaan (OKK) & Pemberdayaan SDM · `kerohanian` Kerohanian & Pembinaan Mental ·
  `lingkungan` Lingkungan Kemasyarakatan, Kemitraan & Tata Kelola Organisasi · `ekonomi` Ekonomi Mandiri &
  Kesejahteraan Sosial · `pendidikan` Pendidikan, Keolahragaan & Kebudayaan · `media` Media Publikasi,
  Dokumentasi & Digitalisasi · `inventaris` Inventarisasi & Kearsipan.
- Nama & gelar ditulis terpisah (gelar diseragamkan, mis. "S.Pd."). Hanif = anggota Bid. Media.
- Kontak (WA, IG, alamat, maps) **belum ada** → tabel `pengaturan` berisi null/"" dan web menyembunyikannya.

## 5. Scope (disepakati)

- Web **Karang Taruna**, tapi warga RW 03 dapat manfaat tanpa login (agenda, kas ringkas, UMKM, aspirasi,
  template surat unduhan) — Fase 5.
- **Tidak**: akun warga, pengajuan surat online (SKTM), janji temu RT/RW (wewenang RT/RW).

## 6. Akun, role & hak akses (keputusan final Hanif, 1 Okt 2026)

| Peran             | Siapa                                 | Hak                                                                                                           |
| ----------------- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| **Super Admin**   | programmer (username `ukkt03cipedak`) | segalanya + kelola akun                                                                                       |
| **Admin Level 1** | semua BPH (8)                         | kelola pengurus (tambah/hapus/pindah), setujui konten semua bidang, dokumen BPH, audit log, pengaturan        |
| **Admin Level 2** | 7 Kepala Bidang                       | konten bidangnya, beri/cabut izin anggota bidangnya                                                           |
| **Anggota**       | Anggota Bidang & Penasihat            | baca + ubah profil sendiri; buat/ubah **draft** di bidangnya bila diberi **izin kontribusi**; harus disetujui |

- DB: enum `app_role` = super_admin · admin · anggota. Role **diturunkan otomatis dari jabatan** di `pengurus`
  (trigger), kecuali super_admin. `profiles.bidang_id` null = lintas bidang.
- **Login dengan username** = kata pertama + terakhir nama (mis. `hanif.sutisna`), dipetakan ke email internal
  `<username>@akun.katar-rw03.internal`. Super Admin juga login dengan username (email Gmail disimpan di `email_kontak`).
- Password awal acak per orang (mis. "Mangga-4821-Elang"), **wajib ganti** saat login pertama (popup).
- **61 akun sudah dibuat** 1 Okt 2026; password awal di `rahasia/akun-awal-2026-10-01.csv` (lokal, jangan di-commit;
  bagikan lewat chat pribadi setelah web online, lalu hapus file).
- Password **tidak bisa dilihat siapa pun** (di-hash) — solusinya reset oleh Super Admin di menu **Akun**
  (`/admin/users`, Hari 8.6): ganti username, reset password (tampil sekali), nonaktif/aktifkan (ikut di-ban di Auth).
- Email & no. HP pribadi hanya terlihat oleh diri sendiri, Kabid bidangnya, dan BPH.
- Foto profil = foto di halaman Tentang; tampil publik hanya bila `izin_foto` (trigger mengosongkan bila tidak diizinkan).
- Login di **`/login`** (bukan /admin/masuk); CMS di `/admin/*`. Ikon kecil "Masuk pengurus" di navbar.
  Kunci 60 detik setelah 5× gagal. Belum ada "lupa password via email" (butuh SMTP; reset via Super Admin).
- ⚠️ Password Super Admin sempat terlihat di screenshot; Hanif sudah reset — pastikan **kuat sebelum online**.

## 7. Database (migrasi di `supabase/migrations`)

Tabel: `periode`, `bidang`, `pengurus`, `profiles`, `pengaturan`, `audit_log`, `kegiatan`, `berita`, `album`,
`media`, `dokumen`. Semua konten punya `status` (draft/review/terbit), `created_by` (dikunci trigger),
`terbit_at` & `disetujui_oleh` (otomatis), `is_dummy`. Audit log otomatis untuk semua tabel.
Helper RLS: `peran_saya`, `is_bph`, `is_pengurus`, `bidang_saya`, `bidang_akun_saya`, `kontributor_saya`,
`boleh_terbit`, `boleh_kelola`, `boleh_tulis_folder`. RPC: `atur_izin_kontribusi`, `ubah_profil_saya`,
`ubah_foto_saya`, `selesai_ganti_password`.
Storage: bucket `media` (publik), `dokumen-publik` (publik, PDF), `dokumen-internal` (privat, signed URL 10 menit);
path `<slug-bidang|umum|bph>/…`; foto profil `media/profil/<id-akun>/…`.
Dummy: 8 kegiatan + 6 berita (`npm run seed:dummy`, hapus: `-- --hapus`). Foto dummy belum (butuh izin unduh / foto asli).

## 8. Perintah penting

| Perintah                                                                                                                              | Fungsi                                                       |
| ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| `npm run dev`                                                                                                                         | jalankan lokal (http://localhost:5173)                       |
| `npm run test:db`                                                                                                                     | 83 tes CRUD/RLS/storage/akun (akun uji otomatis dibersihkan) |
| `npm run seed:dummy`                                                                                                                  | isi ulang konten contoh                                      |
| `npm run db -- <cmd>`                                                                                                                 | Supabase CLI akun Katar                                      |
| `npm run akun -- generate [--coba] \| buat \| daftar \| username <lama> <baru> \| reset <user> \| nonaktif <user> \| aktifkan <user>` | kelola akun                                                  |

## 9. Riwayat keputusan & masukan penting

- 25Nov: Hanif hanya mengizinkan Hari32A (pemetaan kondisi akun dan skenario uji). Jangan lanjut32B–32E. Tidak menjalankan tes aplikasi, mengubah akun/kode/DB, build, push atau deploy; dokumentasi disimpan lokal agar tidak memicu Cloudflare.

- 8Nov: Hanif menyetujui mulaiHari31/Q07. Ekspansistorage diparkir; layananberbayarharustanpaCC,utamakansaldo/VA/QRIS/e-wallet,GPNlangsungbelumterbukti. Paket32QAfungsi+keamanan/penguatanpasswordacak→wajibganti;33SOPpermintaanakunprivat;35regresiotomatismenyeluruh. Tidakmeresetakun asli tanpa permintaanpemilik. Kelima paketbukanlima harikalender.

- Klarifikasi28Okt setelah auditHari30: Hanif memilih target ekspansi100–200GB mediaaktif yang dipilah/diolah, bukan1TB atau seluruh mastermentah Drive. Penyedia/budget/aktivasi belum dipilih; tidak mengubah capRp0. Kapasitas backup ikut didesain untuk pertumbuhan.
- 28 Okt lanjutan: Hanif menyetujui Hari30 baru = audit kapasitas; bukan launch. Audit/read-only,proyeksi dan batasoffline selesai, implementasiperforma/backup selanjutnya terpisah. KuotaDriveberbagi5TB bukan asumsi15GB;RuangDrive longgar tidak mengatasi guardbackup256MiB/1000request.
- 28 Okt: Hanif menunda launching karena belum siap; Hari30 jadwal lama bukan tenggat. Minta perpanjangan pra-launch, kerangka uji BPH/Kabid/Forbit 3.0 (Forum Lab Digital Pemuda RW03), pembagian kendali Hanif/tim, audit kapasitas, kriteria siap publikasi dan operasional setelah publish. Tim belum resmi/anggota/PIC belum ditetapkan; paket peserta difinalkan H-x sesudah tanggal pertemuan jelas. Tidak otomatis memberi akses teknis atau CMS. Usulan Hari30–35 ada di `docs/PRA-LAUNCH-DAN-FORBIT.md`, belum implementasi.
- 27 Okt: Hanif mengizinkan proses paralel cloud/lokal untuk melegakan C; hapus hanya sesudah verifikasi isi salinan Drive per berkas. Tidak memerlukan salinan master lokal lengkap; unduh kembali sesuai kebutuhan, `_Pilihan Web` dipertahankan.
- Hari 29: fokus menstabilkan fitur dan tampilan yang sudah ada untuk pertemuan tim website; tidak menambah fitur/desain besar. Jadwal dan peserta belum ditentukan. Inventaris, skenario black-box/UAT serta lembar hasil disiapkan; hasil manusia tidak diisi oleh agen. Hanif belum punya/tidak yakin tentang pasangan B2 administrasi berizin writeKeys dan meminta rotasi ditunda sambil QA lain dilanjutkan.

- Penutup24Okt01:02: Hanif menandai fotohero kiriatas kolase2×2 untuk dicari penggantinya pada Hari27, lalu beristirahat. Catat3–5calon/lembarpilihan privat, konfirmasi konteks/izin dan pilihan sebelum pemasangan; bukan foto profil atau penggantian semua slot otomatis. Hari27 belum dimulai. Rencana: `docs/HARI-27-RENCANA.md`.

- Arahan Hanif24Okt: pengurus belum tersedia; lanjuttesHari26 teknis sambil menganalisis referensiMalakaJaya. DesainE dipertahankan, niatpengirim tidak ditebak, tidak mengirim pesan. Ujiagen tidak menggantikan pengamatan manusia.

- Arahan Hanif20Okt sesudahHari24: lanjut Hari25 sambil ishoma. Agen mengerjakan paket pelaksanaan
  dan simulasi teknis yang dapat dilakukan sendiri. Hari25–29 tetap masa uji pengurus beberapahari,
  bukan tambahan fitur otomatis atau bukti uji manusia. Tidak mengirim undangan/pesan, mengubah
  akun asli, mengarang hasil peserta atau menyetujui checkpoint/main. Tanggal mulai nyata menyusul.

- Keputusan terbaru Hanif 20 Okt: “lanjutkan aja selesaikan hari 24” sesudah kurasi/izin dicatat.
  Penahanan build/push/publikasi dicabut untuk pengisian awal; push hanya revisi, main tetap.
  Gunakan 8 foto berizin eksplisit ditambah 3 foto olahraga sesuai arahan penempatan Hanif;
  jangan mengarang konfirmasi tambahan pemilik/subjek olahraga. Tanggal tak pasti tetap kosong,
  berita hanya fakta yang dibenarkan; kegiatan tanpa jadwal tetap draf. Dummy dihapus setelah
  pengganti siap, dengan snapshot privat. Foto/sumber/receipt/izin tetap di luar repo publik.

- Keputusan Hanif 20 Okt sesudah Hari23: Hari24 dimulai dari kurasi foto kegiatan, bukan foto profil.
  Agen boleh memilah dan mengusulkan kandidat, lalu bertanya konteks kegiatan kepada Hanif.
  Belum build/upload/publikasi atau hapus dummy. Hasil foto/izin tetap privat di luar repo;
  push `revisi` ditahan juga karena memicu build Cloudflare. Persetujuan kurasi bukan izin tayang.

- Keputusan Hanif 20 Okt sesudah Hari22: tuntaskan pengembangan paket launching dahulu, baru
  uji ke anggota pada tahap revisi/evaluasi. Uji mandiri Hari22 tetap menunggu bukti manusia;
  ini tidak menghalangi Hari23 dan pengembangan berikutnya. Checkpoint3/4 belum otomatis
  diterima dan main tidak diubah. Domain berbayar tetap ditunda, alamat Pages dipertahankan.

- Arahan Hanif 19 Okt setelah Hari 19: tim menyeleksi foto awal berdasarkan checklist, lalu input
  manual setelah dipilih. `docs/CHECKLIST-FOTO-LAUNCH.md` menyiapkan 1–3 calon per kebutuhan,
  empat slot kolase, pengenalan/berita, 1–3 album dan potret bertahap; tidak mengunggah/menerbitkan
  foto dalam sesi perencanaan. Catatan hasil/izin tetap privat. Beranda masih memakai placeholder
  pada Hero/AboutPreview/BeritaLatest/GaleriPreview; upload album belum mengganti slot ini otomatis.
- Keputusan Hanif 18 Okt: gabungkan scope Hari 15 dengan `Client → ukkt03cipedak.pages.dev → Worker
katar-rw03` via Service Binding. Pages sebagai proxy, bukan redirect ke URL panjang atau migrasi penuh.
  Nama Pages belum dicek; pembelian domain ditunda. Worker/build/secrets aplikasi tetap dipakai,
  alamat baru untuk client hanya setelah uji fitur, sesi, akses dokumen, cache privat dan aset lolos.
  Sudah dijalankan di Hari 15; hasil dan batas uji: `docs/HARI-15-REVIEW.md`.
- Review lanjutan Hanif: foto dan detail modal menyatu lewat gradasi Benhur samar; arah ke kanan pada
  desktop/tablet dan ke bawah pada HP. Hanya tepi foto yang memudar; teks tetap utuh. Hari 15 baru dijelaskan.
- Review modal Hanif: foto potret besar di kiri, nama/jabatan/bidang/periode di kanan (HP ditumpuk).
  Foto disarankan 3:4, 900×1200 px; saran belum jadi syarat validasi. Hanif memilih crop interaktif
  **saat tahap CMS nanti**, sekarang modal + panduan. Foto rasio lain ditampilkan utuh di popup.
- Review Hanif sebelum Hari 15: BPH dan Kepala Bidang perlu kartu lebih besar. BPH bertingkat menurut
  jabatan: Ketua > Wakil Ketua > Sekretaris/Bendahara > wakilnya; Kabid lebar di atas anggota.
  Berlaku di direktori dan detail bidang, tetap desain E dan pemeriksaan izin yang sama.
- Hari 14 disetujui Hanif: Tentang ringkas + direktori terpisah + detail tujuh bidang.
  Sejarah/visi/misi maket tidak dipublikasikan sebagai fakta; menunggu naskah sah dari BPH.
  Tanggal SK tidak disamakan dengan pendirian/pelantikan. Dasar hukum diperbarui: Permensos 25/2019
  sebagaimana diubah dengan 9/2025 (JDIH BPK). Izin foto/Instagram diperiksa lagi sebelum serialisasi.
- Review Hanif 18 Okt: navbar desktop kembali **sejajar**, semua tujuan sekali klik:
  Tentang · Program · Kegiatan · Berita · Galeri · Arsip · Kontak. Kategori Tentang/Kabar/Lainnya tetap
  hanya di menu hamburger/"Lainnya". Desktop mulai 1024 px; HP/tablet memakai menu dan navigasi bawah.
- Riset ±20 website (Karang Taruna, desa, PA Singapore, Kitabisa, charity: water, GOV.UK) → arah desain
  "foto asli sebagai elemen utama", navigasi bawah ala aplikasi di HP, share WA, Google Calendar.
- Hanif mengaku kurang paham UI/UX → Claude mengusulkan desain; keputusan visual tetap biru-emas.
- Masukan teman full-stack Hanif (dokumen _Masukan-Pengembangan-Website-KT-RW03.docx_) sudah dirangkum di PLANNING.
- Hari 6.5 (review Hanif): satu desain hero untuk semua halaman, kolase beranda 2×2 simetris, revisi nama bidang.
- Sesi login pendek (5–10 menit) **tidak** dipakai: sesi tidak membebani server. Usulan: auto-logout setelah
  **30 menit tanpa aktivitas** + peringatan 1 menit — **belum diputuskan Hanif**.
- Badge BPH (emas) & Penasihat (gelap) di tab Pengurus.

## 10. Status terakhir

**25 November 2026 — Tindak lanjut temuan 32C selesai lokal:** konfigurasi
dan respons fungsi server memakai awalan yang sama untuk noindex. Layar
tunggu admin dimuat bersama definisi rute, sehingga aliran HTML di Node
lengkap. Verifikasi 172 unit, 12 Node, 13 Wrangler, dan browser lokal.
Akun sintetis serta proses uji sudah bersih. Tidak ada push atau deploy.

**25 November 2026 — Hari 32C selesai lokal:** 171 unit, 145 integrasi dengan
Auth dan PostgREST lokal, 18 regresi SQL, dan 26 pemeriksaan Wrangler lulus.
Pembanding Node: 26/27, galat aliran HTML pada `/admin` tidak muncul di Wrangler.
Awalan fungsi server belum cocok dengan aturan `noindex`. Penolakan akses
dan `no-store` terverifikasi pada sampel. Akun dan proses uji bersih.
Lihat `docs/HARI-32C-REVIEW.md`. Kode dan produksi belum disentuh.

**25 November 2026 — Hari 32B selesai di lingkungan lokal:** password sementara
acak, kewajiban ganti diperiksa server/database dan sesi sebelum reset ditolak.
Build, TypeScript, 171 unit, 18 PostgreSQL dan 14 Auth lokal lulus. Akun sintetis
dibersihkan dan server uji dihentikan. Uji klik localhost lulus. Hanif menyimpan
password akun sintetis dan kembali ke Bantuan pengurus. Sesi pembanding lama
tetap ditolak. Bukti dan batas: `docs/HARI-32B-REVIEW.md`. Cloud belum diuji
dan kode/migrasi belum ditayangkan.

**25 November 2026 — Hari32A selesai untuk pemetaan saja:** source aplikasi tetap2237f97,
branchrevisi; peta login/reset/wajibganti/peran dan14skenario tersedia di
`docs/HARI-32A-PETA-AKUN.md`. Semua hasil skenario **Belum diuji**. Inventaris7tesmock
ketahanan akun dibaca, tidak dijalankan. Catatan statis: ruang pilihan password
sementara terbatas, keterikatan wajibganti di server perlu ditindaklanjuti, sesi
setelah reset belum dibuktikan, resetCLI berbeda urutan/errorhandling dari dashboard.
Rincian teknis lokal di luar repo publik: `_qa-hari32/2026-11-25/` pada folder induk.
Tidak membuka dashboard/membaca rahasia, tidak akun/DB/cloudwrite, tidak perbaikan
kode/migrasi/tes aplikasi/build/push/deploy. Hanya cek dokumen,tautan,diff,append-only.
Dokumentasi lokal; Hari32 keseluruhan belum selesai dan32B–32E menunggu arahan.

**8 November 2026 — penutup lanjutan Hari31:** dcaaed9 online/checksukses22:35:22WIB.
Q07 targetmedianlab terpenuhi:beranda2,081/2,313detik dua batch,Galeri1,646/Pengurus1,445/
Arsip1,339. Satu berandarun2,979/TBT1157ms danGaleri2,735 tetap tercatat; bukan jaminan
semuarun/p75. Lighthouse resmi13.6/launcher1.2.3 terisolasi mengoreksi RenderDocument/modelH3;
hasil13.5tidak dibandingkan sebagai efek kode semata.171unit,tsc/build0,lint0error7warning,
133bundle/4nilaiprivat0temuan,32HTTP perorigin/20layoutprod danmenu/filter/modal/konsol0lulus.
HP375×740 normal5,635/reduce5,857layar. JS publik/SDKdipisah,querycachekhususArsip,
CSSinline,renderlebih ringan,prioritasJS/InterLow,sampulGaleriEagerHigh;foto cacheHTML
≤128KiB hanyasetelahpengaturanpubliksegar,byteidentik/fallback/no-store tetap.
Hasil/batas/cleanup: `docs/QA-Q07-PERFORMA.md` dan `docs/HARI-31-REVIEW.md`.
Hari32belumdimulai;akun/aset asli/migrasi/billing/cap/main tidak diubah di lanjutan ini.

**8 November 2026 — Hari31:** kode2f4a629 online/checksuccess17:35:22WIB. Gateway fotohero/About hanya menyajikan fotoaktif anonim sebelum cache; no-store pengunjung, bytefoto/desain tetap. 156unit/31HTTP masing-masing duaorigin/5lebar produksi lulus; tsc/build0,lint0error7warning. LCPmobile4,274→4,807detik,desktop satu run2,510detik: Q07 belum lulus. Foto terunduh lebih cepat pada trace, jedarender/JS perlu tindaklanjut. Globtes sempat menjalankan suiteDBparalel;26akun/2bidang/11konten/3filefixture dibersihkan,10tabelasli/Auth62dan30objekidentikpembanding. Runnerunit kini15file eksplisit. Server/tabQA/emulasi bersih; tanpa migrasi/resetakun asli/ubahbilling/cap/main. Review `docs/HARI-31-REVIEW.md`.

**28 Oktober 2026 — Hari30 baru, audit kapasitas selesai:** B2 private22versi/2.713.394byte, Supabase8objek/792.282byte,PDF0,unfinished0;DBall29.740.917byte (28,36MiB,termasuktemplate). DashboardB2cap10GBstorage/1GBdownloadharian/2500ClassB-C;CloudflareFree100krequest/hari/10msCPU;DriveAPIquota5.497.558.138.880byte,usage49.459.639.047byte,4snapshotmetadataverified/owneronly. Batashelperbackup256MiBsource/272MiBZIP/1000request/10kobjek merupakan temuan kapasitas, bukan kuota penyedia. Proyeksi dan SOP manual70/85/95% serta rancanganlive20MiB/15objek/100request/15menit/Rp0 tercatat, belum konfigurasi/uji cloud.38fixtureaplikasi+30unitbackup+5boundaryoffline lulus. Tidak upload/sourcewrite/config/key/billing/main/fitur baru. Lihat `docs/HARI-30-REVIEW.md`; Q07/rotasikey/cronpertama/restorepenuh/UAT/checkpoint tetap terbuka.

**28 Oktober 2026 — perencanaan perpanjangan:** launching ditunda tanpa tanggal, kerangka Forbit/pengujian/kapasitas/go-no-go/operasional terdokumentasi; daftar Hari30–35 masih usulan. Belum menjalankan audit kapasitas baru, mengubah role, membuat instrumen SUS final atau mengisi hasil peserta. Paket teknis Hari29 dan batas bukti tetap berlaku.

**Pemeliharaan storage 27 Oktober 2026 (di luar Hari 30):** seluruh 2.798 master lokal / 36.192.774.655 byte dicocokkan isi Drive sebelum dihapus per file. 10 readback SHA256 utuh, 2.788 seluruh rentang MD5 server + SHA256 lokal ulang; 2.796 ID Drive karena dua alias duplikat. 38 aset pilihan tetap identik; PDF 9.143.761 byte dipulihkan setelah sumber dihapus dan hash cocok, 5 tes penjagaan lulus. Tidak ada upload baru/perluasan izin/sharing/key/kode/DB. Master kini hanya di Drive; manifest pemulihan privat di `_evakuasi-aset/2026-10-27/`. Lihat `docs/ASET-LOKAL.md`. Hari 29 dan syarat launching yang terbuka tetap berlaku.

**26 Oktober 2026 — Hari 29: paket QA teknis dan persiapan tim selesai, kode cbc1fea online/check sukses 23.11.44 WIB; 68 HTTP dan 12 layout produksi lulus. 141 unit (termasuk 13 SEO), 164 DB, layanan 20/26/17, 13 B2 dan 135 layout lulus. Dashboard storage diperjelas, cleanup tes tahan respons hilang, tanggal runtime dipin. 62 akun aktif/61 pengurus cocok; 10 tabel dan Auth asli serta 30 objek/3.505.676 byte identik. Inventaris 13 fitur dan 44 skenario peserta tersedia; UAT belum dimulai. Rotasi key B2 ditunda atas pilihan Hanif; Q07 LCP median akhir 5,596 detik (baseline 4,723), cron pertama/restore Supabase penuh/HP fisik/WA/checkpoint tetap terbuka.** Bukti: `docs/HARI-29-REVIEW.md`.

**18 Okt 2026: proyek dialihkan ke Codex (GPT 6.1 Sol).** Paket serah terima: `docs/handoff/` (01–05) +
skill `.agents/skills/katar-*` (juga di `~/.codex/skills/`). Agen baru wajib membacanya setelah file ini.
(8 Okt 2026)

Selesai: Hari 1–9 (lihat `DEVLOG.md`). Web ONLINE di https://katar-rw03.ukktrw03cipedak.workers.dev
(Cloudflare: build var VITE\_\* ; runtime secrets SUPABASE_URL/PUBLISHABLE_KEY/SERVICE_ROLE_KEY, diisi Hanif).
Supabase Auth Site URL = link online. Uji E2E online 8/8. Backup & ping berjalan (repo private).
**Hari 10 selesai (9 Okt):** logo resmi, navbar berkelompok, navigasi bawah HP, bug geser-samping beres.
**Checkpoint 2 lolos (9 Okt)** → main = revisi (82487f5); Cloudflare tetap dari `revisi` sampai launching.
**Hari 11 selesai:** beranda HP 6,05 layar, bagian Ajakan, banner pengumuman (pengaturan `pengumuman`).
**Hari 12: online di revisi (6bab8bf), siap review Hanif.** Detail `/kegiatan/$slug` &
`/berita/$slug`, kartu bertaut, share WA/native, Calendar WIB, metadata SSR absolut (cover/logo fallback).
Daftar dipindah ke route index; induk hanya Outlet. Tidak ada migrasi/perubahan DB. Tes konten terisolasi
`npm run test:konten` 15/15; tsc, lint (0 error/7 warning), build, HTTP & browser lokal lolos.
Hanif memberi **akses penuh untuk menuntaskan Hari 12**: alur commit/push `revisi` diizinkan. Cek produksi
dilakukan sesudah push: 13 URL valid 200, 2 slug hilang 404, OG SSR absolut dan browser 360/1440 px lolos;
hasil akhir ada pada laporan penutup chat 18 Okt. Preview WA nyata menunggu review
Hanif. Panduan: `docs/HARI-12-REVIEW.md`.
**Koreksi review 18 Okt:** hamburger di header untuk lebar <1024 px membuka menu yang sama dengan
"Lainnya" di navigasi bawah. Tombol minimal 44 px; judul/deskripsi dialog, Escape dan fokus kembali ke
pemicu sudah diuji. Lokal 360/375/768/840/1023/1024/1440 px tanpa overflow horizontal, console 0 error;
tsc/build lolos, lint 0 error/7 warning. Verifikasi produksi koreksi dilakukan setelah push, hasil di chat.
Calendar tanpa selesai memakai praisian satu jam dengan penjelasan, tidak mengubah DB; rutin tanpa tanggal
dan acara batal tidak diberi Calendar; acara seharian belum didukung karena belum ada penanda di skema.
**Hari 13 online & siap review (kode 60d3125):** daftar album bersampul menautkan
`/galeri/$album`, isi album/media terbit, masonry 1/2/3 kolom, lightbox portal Radix ke body,
geser/pan/zoom/cubit, keyboard & fokus, video file + embed YouTube/Instagram/TikTok dengan tautan cadangan.
Lazy load, dimensi foto, fallback foto hilang; parser video menolak host tiruan; TikTok memakai player/v1.
8/8 tes galeri + 15/15 regresi, tsc/build lolos, lint 0 error/7 warning; browser 360/375/840/1440 px tanpa
overflow. Album lokal 50 foto sintetis: 5 foto dimuat awal, 50 setelah scrolling; native video terputar,
console 0 error. Pinch diuji sintetis, HP fisik & playback konten asli IG/TikTok masih perlu review.
DB produksi belum memiliki album; online tetap keadaan kosong sampai ada unggahan (admin & B2 Hari 19).
Tidak ada perubahan DB/RLS/akun/dependensi; fixture dan konfigurasi QA sementara tidak masuk build/repo.
Produksi lolos: 10 route valid HTTP 200, slug album hilang 404, canonical/OG SSR absolut,
browser 360/840/1440 px tanpa overflow dan console 0 error. Working tree bersih, server uji dimatikan.
Panduan: `docs/HARI-13-REVIEW.md`.
**Koreksi review navbar:** dropdown desktop diganti tujuh tautan sejajar sesuai permintaan Hanif.
Menu hamburger/Lainnya tetap berkelompok dan mengambil tujuan dari daftar yang sama. Lokal sembilan
lebar 360–1440 px tanpa overflow; desktop 1024–1440 px satu baris tanpa menabrak logo/aksi. Tujuh tujuan,
keyboard, penanda aktif termasuk detail kegiatan, kategori HP, Escape dan fokus kembali lolos;
tsc/build lolos, lint 0 error/7 warning, console 0 error. Kode `5d2082d` online: HTML memuat tujuh tautan,
tanpa dropdown desktop; 10 route HTTP 200. Browser produksi 1024 px satu baris tanpa tabrakan/overflow,
360 px tetap menu berkelompok; klik Program/Galeri, Escape/fokus lolos, console 0 error. Server uji dimatikan.
**Hari 14 online (kode 534a487), QA lokal dan produksi lolos:** Tentang memakai accordion profil/riwayat/dasar hukum,
direktori `/tentang/pengurus` 61 kartu (2 penasihat + 8 BPH + 51 bidang), inisial berwarna, badge peran,
filter sembilan kelompok, dan popup portal dengan pemulihan fokus. Detail `/program/$bidang` memuat fokus,
pengurus, dan kegiatan terbit yang sesuai; indeks menautkan tujuh detail. Parent hanya Outlet.
61 nama/gelar dari DOM cocok dengan seed lampiran SK; bidang 7/4/8/8/13/7/4. Foto/Instagram wajib izin;
tidak memilih email/telepon pribadi. Tidak ada migrasi/RLS/akun/dependensi baru. 8 tes organisasi + 15 konten

- 8 galeri = 31/31, tsc/build lolos, lint 0 error/7 warning. Browser 20 kombinasi di 360/375/840/1024/1440 px
  tanpa overflow; filter/profil/keyboard/navigasi lolos. Vite sempat re-optimize accordion; restart + tab bersih
  lolos tanpa console error. HTTP lokal dan produksi: 18 valid 200, 3 slug hilang 404. Produksi memuat
  61 nama/gelar sesuai seed, canonical/OG tepat, browser 20 kombinasi di lima lebar yang sama tanpa overflow,
  filter/profil/accordion dan klik bidang → kegiatan lolos; console 0 error/0 warning. Server uji dimatikan.
  Narasi sejarah/visi/misi belum disahkan BPH sehingga disembunyikan, tanggal SK ditulis sesuai jenisnya.
  Panduan: `docs/HARI-14-REVIEW.md`.
  **Review sorotan jabatan online (a474025):** kartu Ketua lebar penuh berlatar Benhur, tiga Wakil Ketua besar
  setara, Sekretaris/Bendahara menengah dan wakilnya lebih kecil. Tujuh Kabid mendapat kartu lebar di atas
  anggota, juga di detail bidang. Semua 61 nama tetap sekali dan sesuai seed. Hierarki luas kartu BPH
  terukur benar pada 360/375/840/1024/1440 px; 10 kombinasi direktori/detail tanpa overflow. Profil lima
  jenis kartu, keyboard, portal dan fokus kembali lolos; console 0 error/0 warning. tsc/build lolos,
  lint 0 error/7 warning, regresi organisasi 8/8. Tidak ada perubahan DB/akun/dependensi. Produksi: 18 URL
  valid 200, 3 hilang 404; jumlah dan penanda semua kartu sesuai. Browser 10 kombinasi/lima lebar yang sama
  tanpa overflow, hierarki terukur benar, profil/filter/fokus lolos; console 0 error/0 warning. Server uji
  dimatikan dan workerd tidak tersisa; Hari 15 belum dimulai.
  **Review modal potret online (dc0489b):** popup 820 px, bingkai foto 3:4 kiri dan detail kanan mulai 640 px;
  HP foto di atas. Foto utuh (object-contain), inisial bila kosong/gagal; close 44 px tetap terlihat saat
  scroll. 14 kombinasi profil/layar termasuk 360×560 dan 840×400 tanpa overflow; foto sintetis potret,
  lanskap dan rusak diuji tanpa DB/Storage. tsc/build lolos, lint 0 error/7 warning, regresi organisasi 8/8,
  console 0 error/0 warning. Panduan 900×1200 ditambahkan di Foto Profil dan `docs/FOTO-PROFIL.md`;
  form hanya perubahan teks, alur unggah tidak berubah dan tidak diuji ulang dengan akun.
  Produksi: 18 valid 200, 3 hilang 404; 61 kartu/avatar utuh. Modal diuji di tujuh ukuran termasuk layar
  pendek; susunan/overflow/portal/tombol 44 px benar, profil Ketua/Kabid dan Escape/fokus lolos,
  console 0 error/0 warning. Server uji dimatikan. Crop interaktif menunggu CMS sesuai pilihan Hanif;
  Hari 15 belum dimulai.
  **Review gradasi modal online (63b79ad):** latar Benhur 7% → 2% → latar halaman dan tepi akhir foto memudar.
  Garis pemisah kolom serta bingkai detail dihapus supaya menjadi satu permukaan. Tujuh ukuran layar
  360/375/840/1024/1440 px termasuk 360×560 dan 840×400 lolos: arah gradasi/susunan benar, tanpa
  overflow, teks tanpa mask, tombol 44 px dan modal tetap dalam viewport. Escape/fokus Kabid lolos,
  console 0 error/warning; tsc/build lolos, lint 0 error/7 warning bawaan. Uji DB tidak diulang karena
  hanya CSS modal, tanpa perubahan data/izin/akun. Produksi: penanda potret-menyatu dan gradasi aktif;
  tujuh ukuran layar sama lolos, PageDown mencapai bawah, fokus kembali ke Ketua/Kabid, console
  0 error/warning. Direktori tetap 61 kartu. HTTP 18 URL valid 200 dan 3 slug hilang 404 setelah deploy.
  Screenshot/JSON/log di arsip QA luar repo; server uji dimatikan, workerd tidak tersisa. Hari 15 belum dimulai.
  **Rencana Hari 15 diperbarui (18 Okt):** arsip/kontak/filter/redirect + Pages sebagai alamat publik pendek
  di depan Worker, sesuai persetujuan Hanif. Perbarui fitur dulu, uji pada Worker, kemudian uji proxy Pages
  sebelum peralihan URL publik/Auth. Nama Pages, kompatibilitas proxy dan kuota belum dibuktikan.
  Rencana gabungan tersimpan di `docs/HARI-15-RENCANA.md`, jadwal dan handoff; implementasi belum dimulai.
  **Hari 15 berjalan (18 Okt):** Hanif memberi arahan mulai dan meminta rincian Hari 16 setelah selesai.
  Arsip berjenjang, filter URL bersama, kontak/peta resmi, redirect /lpj dan label publik sudah diimplementasikan.
  Proxy Pages `ukkt03cipedak` aktif: Service Binding KATAR_APP → katar-rw03, branch revisi, fail closed.
  VITE_SITE_URL Worker dan Supabase Auth Site URL sudah menjadi https://ukkt03cipedak.pages.dev;
  signup tetap nonaktif, redirect allow-list tetap. Secret aplikasi tetap Worker. Suite DB 83/83,
  tes publik baru 10/10, konten 15/15, organisasi 8/8; 20 kombinasi layar lokal tanpa overflow.
  Fixture empat akun/empat dokumen/tiga PDF sementara diuji untuk lima peran; pembersihan setelah QA produksi.
  Rincian dan hasil akhir: `docs/HARI-15-REVIEW.md`. Kode produksi diperiksa setelah push.
  **Hari 15 selesai (ab804b1):** produksi Pages dan Worker 44/44 pemeriksaan route (18 valid 200 + tiga
  hilang 404 + redirect 301 berfilter per alamat), lima aset 200. Penanda baru, canonical/OG Pages dan
  no-store benar; HTML anonim tidak memuat dokumen internal. Browser Pages 20/20 kombinasi layar,
  filter/refresh/Back/Forward dan berita utama mengikuti bidang lolos, console 0 error/warning.
  POST server-function lewat Pages menolak anonim/BPH dan berhasil bagi Super Admin uji, username
  sementara dipulihkan; GET-ke-POST 405. Enam pemeriksaan RPC, error TanStack dideserialisasi (bisa HTTP 200).
  Semua empat akun/profil, empat dokumen, tiga PDF dan audit uji sudah dihapus; Storage/Auth/audit
  diverifikasi 0 tersisa, berkas kredensial dan skrip sementara dihapus. tsc/build exit 0, lint akhir
  0 error/7 warning bawaan. Tidak ada nilai service-role di bundle. Vite/workerd/port uji sudah kosong.
  Screenshot/JSON/log di arsip QA luar repo; `docs/HARI-15-REVIEW.md` memuat rincian.
  **Hari 16 siap review, belum ditutup penuh (18 Okt):** kode final `ac75043` online. Target 44 px,
  kontras, hierarki judul/skip link, jeda, info statis pada reduced-motion, fokus drawer/dialog CMS
  dan pencarian pengurus diperbaiki. Font desain E lokal (OFL), logo WebP lossless responsif,
  canonical absolut. Lokal 155 publik + 20 admin, produksi 155 kombinasi unik pada lima lebar
  360/390/768/1024/1440 tanpa overflow/kontrol kecil; lebar aktual di-assert setelah koreksi alat.
  Axe lokal 62+8 dan produksi 62 tanpa pelanggaran otomatis. Kontras manual 9/9. Modal/lightbox,
  swipe/cubit/pan sintetis lolos; bukan uji HP fisik. Tiga akun UI sementara/profil/audit dihapus,
  diverifikasi 0, kredensial/fixture dibersihkan; akun asli tidak disentuh. Regresi 41/41, DB 83/83,
  TypeScript/build 0, lint 0 error/7 warning. HTTP Pages+Worker 82/82, 8 aset immutable, no-store benar.
  Sesi audit lama merekam React #418, tidak terulang pada replay bersih 31 route/axe setelah siap;
  konsol ulang 0. Penyebab catatan lama belum pasti, gangguan QUIC IAB juga dicatat di review.
  Lighthouse final slow4G/CPU4×: LCP beranda 2,741/2,833/2,690 dtk, median 2,741 (baseline 4,912),
  CLS/TBT 0, a11y/SEO/best-practices 100. **Target <2,5 masih terbuka**. Eksperimen optional font,
  CSS inline dan font base64 dibuang karena tidak membaik; akhir memakai CSS/font terpisah + swap/preload.
  Rincian/batas bukti: `docs/HARI-16-REVIEW.md`. Main tetap 82487f5 sampai persetujuan Checkpoint 3. Cloudflare tetap dari
  `revisi` sampai launching; main hanya diperbarui pada checkpoint (bukan otomatis setelah Hari 12).
  ⚠️ Versi dependensi laptop (npm, tanpa lockfile, lebih baru) ≠ Cloudflare (`bun.lock`, TanStack Start 1.167):
  API baru bisa jalan di lokal tapi 500 di produksi (kasus `.validator` → pakai `.inputValidator`). Rencana:
  selaraskan lockfile. Log error produksi: Cloudflare → katar-rw03 → Observability → Events.
  Domain `workers.dev` tidak bisa tanpa nama worker. Rencana terbaru memakai Pages sebagai proxy di
  Hari 15 untuk alamat pendek gratis; pembelian domain sendiri (mis. .my.id) tetap ditunda sampai siap.

**Keputusan storage (9 Okt 2026)** — Supabase Free terlalu kecil untuk "portal arsip" (1 GB, egress ±5 GB/bln;
video mustahil). Kartu BSI Hanif belum bisa (saldo kosong) → R2 ditunda. Dipakai **Backblaze B2** (akun email
Katar, tanpa kartu): bucket **`katar-rw03-media`**, PRIVATE, encryption on, object lock off, lifecycle "keep only
last version", region US West, endpoint `s3.us-west-004.backblazeb2.com`, semua caps $0 (tak mungkin ditagih).
**Koreksi harga, diverifikasi 19 Okt 2026:** 10 GB simpan gratis; egress gratis hingga 3× rata-rata simpan
bulanan; transaksi Class A/B/C gratis pada harga umum. Dashboard akun Katar masih menampilkan cap $0:
10 GB simpan, 1 GB unduh/hari, 2.500 transaksi B/C per hari. Patuh batas akun nyata ini. Rujukan
resmi & rincian ada di `docs/B2-SETUP.md`. Tetap disajikan lewat Worker dengan cache per data center
(nama unik immutable); eviction/MISS di lokasi lain bisa membaca B2 lagi. Cap/billing tidak dinaikkan.
Pembagian: foto terkompres & video (≤200 MB, saran 720p) → B2 · PDF → Supabase Storage · file asli resolusi
penuh → GDrive Katar (tombol "Unduh asli" per album). Application key B2 dibuat saat Hari 19. Semua upload lewat
satu pintu `src/services/storage.ts`. Opsi R2 tetap terbuka bila ada kartu (bisa dipakai bersamaan, total 20 GB).
**Keputusan desain (9 Okt 2026):** dibuat 5 contoh beranda di `katar_profile/_contoh-desain/` (di luar repo, berisi
foto orang; server lokal `contoh-desain` port 8090): A Buletin Warga, B Poster Kampung, C Album Kenangan,
D Kekinian (bento/stories), E = desain web sekarang + foto asli. **Hanif memilih E** → Fase 2 = memoles desain
yang ada (bukan desain ulang total): isi foto asli, logo resmi, navbar sejajar + menu berkelompok/navigasi bawah HP (review 18 Okt),
perbaiki overflow horizontal di HP (hiasan `-right-32` di hero & marquee), kurangi ciri slop yang paling kentara.
Foto terpilih (37 WebP + contact sheet) kini di `katar_profile/_aset-lokal/_Pilihan Web/`,
master album kini di Drive Katar privat; salinan `_aset-lokal/_Siap Upload/` telah dibersihkan setelah verifikasi isi 27 Okt (lihat `docs/ASET-LOKAL.md`).
Catatan lama — Desain: hindari ciri "AI slop" (Inter, label kapital berspasi, gradasi, kotak bulat+bayangan di mana-mana, hero
tengah + 3 kartu ikon); utamakan foto & konten asli, font serif bernuansa buletin warga, warna emblem
(biru tua/kuning/merah), motto "Aktif, Inovatif, Egaliter". Arah desain dipilih Hanif di awal Hari 10.
Logo resmi di `public/logo/` dari PNG transparan resolusi tinggi (Picsart, logo ±2078 px): 1024, 512, 192, 180, 48.
WA sekretariat = WA Ketum (disimpan di `pengaturan.kontak.whatsapp`). Menu "Untuk Warga" disembunyikan sampai Fase 5.
PR Hanif: password Super Admin kuat; simpan & nanti hapus CSV password awal; kumpulkan logo, nomor WA sekretariat,
akun IG resmi, ±20 foto kegiatan.

**Hari 17 (18 Okt):** ringkasan admin dan form kegiatan nyata, draf/review/terbit sesuai peran,
jadwal WIB + rutin teks, validasi/slug unik, versi suntingan, query privat via JWT/RLS. Pemakaian
Storage aktual atas permintaan BPH/Super Admin; B2 tetap Hari 19. Tanpa migrasi/dependensi baru.
12 tes unit, 20 integrasi service/RLS, 83 regresi DB, 46 regresi publik, 12 RPC localhost;
15 kombinasi layout lima lebar dan enam axe tanpa pelanggaran. Browser empat peran, publikasi
langsung terlihat di SSR beranda/agenda/detail lalu ditarik. Hasil: `docs/HARI-17-REVIEW.md`.
Produksi lolos 28 RPC + 50 HTTP/aset/header, 15 kombinasi browser publik. Penulisan privat memakai
JWT/RLS; respons Worker langsung kini private/no-store juga (temuan produksi yang diperbaiki).
7 akun/profil, 2 kegiatan dan audit uji dihapus, pembacaan ulang sisa 0; server/file sementara bersih.
Hari 18 (editor berita + setujui/tolak) belum dimulai.

**Audit penutup Hari 1–17 (18 Okt, baseline 4875794):** hasil lengkap dan matriks 17 hari di
`docs/QA-HARI-01-17.md`. Audit selesai, bukan persetujuan launching. Ulang seluruh 161 tes lolos,
tsc/build exit 0, lint 0 error/7 warning. Produksi 72 status/header/redirect sesuai; metadata og:url
tiga halaman belum lengkap. Browser 31 route × lima lebar (360/768/1024/1440/1920) tanpa overflow,
62 axe tanpa pelanggaran otomatis, menu 840 px/filter/modal/redirect admin anonim lolos.
LCP tiga run 4,683/1,481/2,905 detik (median 2,905); tinggi beranda 375×740 normal 7,35 layar,
reduced-motion 7,82, sehingga syarat Hari 11/16 belum penuh. Data aktif 61 nama cocok seed,
8 kegiatan/6 berita semuanya dummy; backup remote c1caaaa tercatat 18 Okt 03:02 WIB,
status ping terbaru dan restore drill belum diverifikasi; backup belum mencakup objek Storage.
**Temuan prioritas:** akun nonaktif masih dapat unggah foto profil sendiri; cabut izin menyembunyikan
foto tetapi URL berkas lama tetap publik (API dan UI sintetis). Service akun dapat mengabaikan error
langkah lanjutan; login saat query profil gagal macet; sidebar menghilangkan isian kegiatan tanpa
peringatan. Bukti jalur gagal dibedakan dari suite lulus. Rekomendasi: remediasi sebelum membagikan
akun/foto asli dan sebelum fitur Hari 18, termasuk samakan lockfile. Ini belum implementasi.
Tidak mengubah aplikasi/migrasi/dashboard/akun asli. Tujuh akun/profil, satu pengurus/periode tidak
aktif, foto dan audit sementara dihapus; sisa diverifikasi 0, kredensial/route/skrip uji dibersihkan,
server dihentikan. Hari 18 tidak dimulai; main lokal 4bd423c/origin-main 82487f5 tetap.

**Hari 18 selesai (19 Okt, kode 477f51c):** CMS berita nyata dengan sampul/pratinjau, draf/review/terbit,
setujui/tolak, tarik/hapus dan pembatasan peran. Remediasi Q01–Q05/Q09: Storage profil mensyaratkan
akun aktif; pilihan A Hanif menghapus objek lama sebelum ganti/cabut izin (salinan/cache unduhan
tidak bisa ditarik kembali); guard database, kegagalan akun/audit ditangani, login pulih setelah
koneksi gagal, penjagaan isian berita/kegiatan. Dua migrasi baru sudah diterapkan (12 total).
Bun 1.4.3 frozen dengan bun.lock tetap, 70 versi langsung cocok; kesenjangan dependensi lama
diselesaikan, tetap pakai .inputValidator. CLI berflag lewat `node scripts/supabase.mjs ...` langsung:
PowerShell/npm sempat membuang --dry-run sehingga push berjalan langsung; tidak menghapus data asli.
206/206 tes, tsc/build exit 0, lint 0 error/7 warning, 17 RPC localhost, 70 layout dan 16 axe lolos.
Produksi 34 RPC + 40 HTTP/aset/header, 15 kombinasi browser publik tanpa overflow/konsol error.
Fungsi server baru terbukti aktif pada Pages/Worker. 7 akun/profil, pengurus/periode inaktif,
berita/media/berkas/audit uji dibersihkan dan sisa diverifikasi 0; baseline Auth/profiles62,
pengurus61/kegiatan8/berita6, server/workerd/port uji kosong, kredensial dan skrip uji dihapus.
Rincian, batas bukti dan hasil produksi/cleanup akhir: `docs/HARI-18-REVIEW.md`.

**Penataan arsip lokal (19 Okt, sesudah Hari 18):** atas permintaan Hanif, 37 WebP + contact sheet,
master 2.798 berkas untuk album/data asli Hari 19/24 dan lima HTML referensi disimpan di folder
saudara repo `katar_profile/_aset-lokal/`. SHA256 2.841 berkas di lokasi baru cocok. Delapan ZIP lama
(3.883 entri) dan 336 pembanding identik dengan salinan yang tetap disimpan; lima file lepas sudah
di-backup/diunduh ulang, total 349 berkas duplikat/tercadang (53,26 GB) dibersihkan dari Downloads.
Drive akun Katar dibaca ulang: 53 folder/2.960 item; 2.802 ID lama cocok nama/ukuran/modified time.
Enam file tambahan + satu paket aset/referensi di-backup privat, tujuh readback SHA256 cocok.
Tidak mengklaim hash baru seluruh Drive lama: master lokal 36,20 GB tetap disimpan. Lokasi lama
Downloads sudah dihapus setelah kosong. Rincian publik `docs/ASET-LOKAL.md`, manifest/receipt privat
di `katar_profile/_arsip-audit/2026-10-19/`. Tidak mengubah aplikasi/DB/deploy atau memulai Hari 19.

**Hari 19 (19 Okt, implementasi dan QA lokal):** CMS album massal nyata, foto WebP1920/thumb480,
video ≤200 MiB/tautan, Drive asli, draf/review/terbit, cover/caption/urutan dan progres/jeda/retry.
Bucket private B2 tersambung, CORS empat origin spesifik, dua secret runtime diisi Hanif.
260/260 suite, tsc/build exit0, lint0 error/7 warning, 20 RPC Worker lokal; batch UI 30/30
foto sintetis, offline4/30 lalu lanjut otomatis, pilih ulang tidak menggandakan. Cache MISS→HIT,
HEAD/Range/video lolos dan tarik album 404 sebelum cache. Dua migrasi baru (14 total).
Produksi40RPC+40HTTP/header lolos, lima lebar album dan dua axe tanpa pelanggaran;
foto/video GET/HEAD/Range serta MISS→HIT.20GET ulang HIT (CGK/SIN), tarikdraf404 sebelumcache.
Hapus versi B2 tepatpath (DELETE biasa hanya marker) teruji; cleanup31reservasi termasuk1viaRPC,
7akun/profil, album/media/audit dan semua versi objek fixture sisa0. Baseline Auth/profiles62,
pengurus61/kegiatan8/berita6/album0/media0. Kode a09cfd8, web online, server/workerd ditutup.
HP fisik30 foto dan grafik transaksi provider terpisah. Rincian `docs/HARI-19-REVIEW.md`.

**Hari 20 (19 Okt 2026):** form PDF nyata dengan metadata/akses/status dan pratinjau, pengelolaan
pengurus Level 1, crop 3:4 + avatar 1:1 + Simpan/Batal/izin. Semua PDF baru tetap privat di
Supabase; publik lewat `/berkas/dokumen/<id>` yang memeriksa izin per request, internal signed URL
600 detik. Jalur arsip sendiri tidak dapat ditimpa/dihapus saat terdaftar; uploader yang kehilangan
hak BPH juga ditolak. Pergantian/hapus mencatat `arsip_sampah`, cleanup dapat dicoba ulang.
Migrasi 20261019140000 + 20261019150000 diterapkan (16 lokal/remote cocok); migrasi lama utuh.
Pengurus punya status aktif; nonaktif/periode tidak berjalan menonaktifkan akun dan menyinkronkan
peran. Mengaktifkan data pengurus tidak membuka akun otomatis. BPH tidak mengubah Super Admin;
pengurus terkait akun tidak dihapus langsung. Menambah pengurus tidak otomatis membuat akun.
Foto baru memerlukan persetujuan, penggantian/pencabutan menghapus objek lama. Storage dan DB
bukan satu transaksi: jika DB gagal sesudah hapus file, UI meminta muat ulang/unggah ulang.
Signed URL lama tetap berlaku sampai kedaluwarsa; salinan unduhan/cache eksternal tidak ditarik.
313 tes otomatis (94 unit + 156 DB + 20 kegiatan + 26 berita/foto + 17 arsip/pengurus), tsc/build
bersih, lint 0 error/7 warning. QA browser 360/768/1024/1440/1920, crop 900×1200, izin/guard,
axe dan konsol lokal lolos. Produksi Pages/Worker40RPC+30HTTP lolos; kode7c1e386/Worker97d2f5ea. QA produksi lima lebar/axe/konsol lolos.
Cleanup7akun+2pengurus+1periode+PDF/foto/audit sisa0, baseline62Auth/profil61pengurus. URL foto hangat
sempat200setelahhapusfisik, lalu400; cache eksternal tidak dijanjikan hilang instan. Kredensialfixture/
.dev.vars dihapus, server/workerd/tabQA ditutup; sesi Hanif tetap. Rincian `docs/HARI-20-REVIEW.md`.
Checklist foto sudah ditulis ulang untuk tim nonteknis. Konten/foto asli belum diinput; Hari 21
belum dimulai, main tidak diubah.

**Hari 21 (20 Okt 2026, selesai dan online):** Pengaturan nyata untuk BPH/Super Admin,
12 key dengan RPC atomik dan pemeriksaan versi, validasi server/RLS, serta logo/foto 2×2 desain E.
Kontak melalui loader publik; pengumuman memiliki tanggal terakhir tampil WIB. Gambar lewat
storage.ts, WebP maksimal1920piksel/2MiB, folder sendiri. Reservasi dan antrean cleanup persisten;
unggahan baru dilindungi satu jam, aset aktif tidak dapat ditimpa/dihapus. Log database nyata
memiliki filter dan pagination25; nilai kontak/password serta JSON sebelum/sesudah tidak dikirim
browser. Akun tetap khusus Super Admin, peran mengikuti jabatan. Tombol44px dan kontras akun
nonaktif dipoles. SMTP/undangan email di luar scope21 yang disepakati.

Empat migrasi baru (20 total), semuanya dry-run lalu push. SQLSTATE aplikasi P0021 menggantikan
40001 yang respons konfliknya diamati lambat; handler tetap kompatibel. Konfirmasi memakai
modal aplikasi.355tes (109unit+164DB+20kegiatan+26berita+17arsip/pengurus+19pengaturan) lolos,
tsc/build exit0, lint0error/7warning,24RPC Worker lokal. Wrangler4.151.1 memakai override
compatibility-date19Okt untuk lokal; runtime produksi diverifikasi terpisah.48RPC+40HTTP kedua
origin lolos. Kode40eeaf6 dan koreksi39dd0fe online; koreksi konflik kelas warna ditemukan dari
screenshot/computedstyle walau axe sebelumnya tidak menangkapnya, lalu diperbaiki dan diuji ulang.

Browser25kombinasi lima halaman/lima lebar tanpa overflow, axe0violations dan konsol akhir bersih.
Nomor WA asli dipertahankan; nomor/pengumuman/aset uji memakai transaksi rollback. UI menyimpan
kalimat beranda yang sama dan menormalisasi isian opsional kosong. Akun asli tidak direset atau
dinonaktifkan. Cleanup7akun/profil, objek, antrean dan audit fixture terbukti0; baseline Auth/profiles62,
pengurus61,kegiatan8,berita6. Token browser fixture, kredensial dan file sementara dibersihkan;
server/workerd berhenti dan port uji kosong. Rincian/batas bukti `docs/HARI-21-REVIEW.md`.

**Hari 22 (20 Okt 2026):** panduan bahasa umum bergambar `docs/PANDUAN-PENGURUS.md` dan
`/admin/bantuan` dengan menu semua akun aktif, topik/tautan sesuai peran. Tidak ada migrasi,
perubahan izin atau dependensi. QA lokal: tsc/build0, lint0error/7warning,14regresi berita/akun,
13pemeriksaan layanan/RLS,25kombinasi lima peran/lima lebar tanpa overflow,axe3peran0pelanggaran.
Alur anggota draf/pratinjau/review dan Kabid kembali draf, pembatalan isian/keyboard/menuHP lolos.
Tulisan latihan tidak diterbitkan; screenshot akun/data sintetis tanpa rahasia. Review
`docs/HARI-22-REVIEW.md` mencatat produksi/cleanup serta temuan transient Vite/login.
Kode4f64a9f online, Cloudflarechecksuccess09:25WIB;40HTTP/aset/headerkeduaorigin+6dokumen/gambar
GitHublolos.95berkaspublik/4nilaiprivat0temuan.7akun/profil+1beritalatihan/auditdibersihkan,
sisa0;baseline62Auth/profil61pengurus8kegiatan6berita. TokenAuthlokal0,viewportpulih,servermati.
**Uji mandiri anggota Media baru belum dilakukan; Checkpoint4 belum disetujui, main tetap.**

**Hari 23 (20 Okt 2026, selesai dan online):** metadata konsisten Pages, sitemap/robots dinamis
anonim (16 URL, tanpa dummy), JSON-LD organisasi publik dan Web Analytics pada halaman publik
Pages. Tidak membeli domain. Guard admin/login memakai dokumen baru, memperbaiki React #418
yang direproduksi di build Worker; hak akses tetap. Kode `1bbe28a`, Cloudflare sukses 09:59:18 WIB.
212 tes (48 sumber + 164 DB), tsc/build0, lint0error/7warning, 31 HTTP lokal + 64 produksi,
25 layout lokal + 15 produksi pada 360/768/1024/1440/1920 lolos; konsol produksi bersih, Q08 ditutup.
94 berkas bundle/4 nilai privat:0 temuan. Script beacon200/collector204 dan pageview SPA tanpa
query terbukti. Dashboard menyertakan bot:2kunjungan/3tayangan QA, bukan trafik warga atau bukti Q07.
Fixture tersisa0; baseline62Auth/profil61pengurus8kegiatan6berita, album/media/dokumen/antrean0.
Kredensial/token lokal dibersihkan, tab QA ditutup, viewport pulih, server/workerd berhenti.
Review `docs/HARI-23-REVIEW.md`. Uji manusia/Checkpoint3/4 menunggu; main tetap, Hari24 belum dimulai.

**Hari 24 (20 Okt, selesai untuk pengisian awal dan online):**
Kurasi326foto/10lembar kontak;326SHA256lokal cocok, Drive cocok nama/ukuran, bukan hash isi cloud.
Arahan terbaru melanjutkan sampai selesai mencabut hold awal. Terpasang4album/11foto (pemotretan,
rapatRT,galangdana,olahraga beberapa sesi),2berita faktual,4fotohero+About dari pengaturan.
Tanggal album kosong;4kegiatan draft karena jadwal belum diketahui. Metadata konflik A/B dan
kameraC2012 tidak dipakai sebagai fakta.8foto izin eksplisit+3olahraga sesuai arahan penempatan;
C176/C89/C139 tak diunggah. Tidak menambah potret profil/PDF atau membuka seluruh Drive.
GatewaycoverB2 diperbaiki, kartu berita/galeri memakai sampul asli; snapshot privat sebelum14dummy
(8kegiatan6berita) dihapus, sisa0pada5tabel. Kontak/logo tetap, hanya situs.tampilan berubah.
127unit+246DB=373teslolos;tsc/build0,lint0error7warning,93bundle/4nilai privat0temuan.
108HTTPWorkerlokal,45kombinasi9halaman×5lebar,lightboxkeyboard/konsol lolos. Baseline62Auth/
profil61pengurus tetap;4album,13media,2berita,4kegiatan draft,dokumen0,antreanaset0;11reservasi
selesai adalah bukti media sah, bukan fixture. KoreksiHEADcachefetchB2 no-store pada1ae5b8d,
Worker332a1870/build49s Ready. Pages123+Worker108HTTP lolos;11thumbnailHEADdinginMISS200
laluGETSHA256cocok.45layoutproduksi/filter/lightbox/konsol lolos. Server/workerd/tabQAditutup,
portuji kosong,.dev.vars0. Review `docs/HARI-24-REVIEW.md`. BatasQ06/Q07/checkpoint tetap.

**Hari25 (20Okt, persiapan teknis selesai; uji peserta belum):** paket `docs/UJI-COBA-PENGURUS.md`
berbahasa umum+formatkendala/catatanharianprivat;simulasiBuildWorkerlokal7akunsetara peran.
127regresi+13layanan/RLS,11interaksiUI,25layout(20Kabid4pembaca1BPH),38HTTP3origin lolos.
AnggotaBantuan→beritadraf→sunting→review→Kabidkembalikandraf→anggotalihatkembali;
kegiatantanpajadwalditolaksaatdiajukantetapbolehdraf,albumkosongdraf,pembacatanpatomboltulis.
Tidak menerbitkanlatihan/unggahobjek/ubahkodeaplikasi/migrasi.7Auth/profil+3kontenlatihan/audit
bersih,8tabelasliSHA256identik,Auth62/profil62/pengurus61tetap;4kegiatan2berita4album13media.
Tsc/build0,lint0error7warning;consoleakhirbersih. Credentials/.dev.vars0,tabQAditutup,
viewportpulih,portuji/workerdkosong. DuaurutanotomasiLogoutdikoreksi,bukanbugaplikasibaru.
MCPgraphgagalsambung,fallbacksumberlangsung;tidakubahglobal. Review `docs/HARI-25-REVIEW.md`.
Paket48f2139 checkCloudflarecompleted/success13:28:17WIB;31HTTP/dokumenpasca-pushlolos,
93bundle/4nilaiprivat0temuan,11tautanMDvalid. PersiapanHari25ditutup, main tetap.
Belumada pesertamanusia/tanggalmulai/3haritanpakendalakritis;Checkpoint3/4/main tetap.

**Koreksi review beranda setelahHari25:** ruang kosong statistik akibat grid tetap4kolom saat
KegiatanTercatat0disembunyikan. StatsStrip kini kolom mengikuti1/2/3item,4item2kolomHP/4desktop;
3angka59/7/7tetap,tidakubahDB.5lebarlokal360/375/768/1235/1440lolos,tsc/build0,lint0error7warning.
Koreksi0fc6a4fonline/checksuccess13:40:49WIB;5lebarproduksi+24HTTPkeduaoriginlolos,console0.
93bundle/4nilaiprivat0temuan;server/workerd/portuji/.dev.vars/tabQA dibersihkan. Ujimanusia/
checkpoint tetapmenunggu.

**Hari26 (24Okt, QA teknis sambil menunggu peserta):** tinggi beranda lokal375×740 normal5318→4253px, reduced5520→4417px;30layout/373pemeriksaan logis lolos. Backup privat2306a88 baru, pemulihan14tabel/30FK dan30objek denganhashcocok. Batas Auth/Storage/Vault, performa, produksi dan cleanup di `docs/HARI-26-REVIEW.md`. ReferensiMalakaJaya dianalisis tanpa mengganti desain. Produksi30layout+34HTTP lolos, ukuran sama denganlokal;kodec97843b aktif00:43:25WIB. Q07median5,095detik masihbelumlulus. Server/env/container/tabQA bersih.

**Hari27 (26Okt, selesai dan online):** pilihankandidat1/izin publik dikonfirmasi sebelum unggah;kolase2×2tetap,Aboutmengikutifotopertama.128unit+164DB+19integrasi lolos;11pengaturanlain/8tabelbisnisidentik,62Auth/profil61pengurus tetap. Metadataprivat16policy/7trigger/20migrasidiinventaris,tanparestoreonline. TujuanDriveprivatdisetujui,otomasibelum. Kode9d38628checksuccess09:28:31;34HTTP+5lebarproduksilolos,tinggi375normal4248/reduced4412px. LCPakhir7,255/7,015/6,491detik,median7,015,Q07tetapterbuka;3kategori100. Server/env/workerd/tabQA bersih. Bukti/batasdi reviewHari27.

**Koreksi hero setelah reviewHari27 (26Okt, selesai/online):** Hanif menginginkan foto pilihan sebagai background yang memudar ke kanan, menggantikan kolase2×2 pada hero beranda. Teksdesktopkanan,HPfotolataratas;foto1Abouttetap,3fotolaintersimpan. TanpaubahDB/aset/izin. Tsc/build0,lint0error7warning;5lebarlokallolos,tinggi375normal4166/reduced4330px. Kode4d0b4c7checksuccess10:06:40,34HTTP/5lebarproduksilolos,tinggisamadenganlokal. LCP4,249/4,354/7,443detik,median4,354;Q07tetapterbuka. Server/tabQA/emulasibersih. DetaildiakhirreviewHari27.

**Polesan setelah anotasi hero (26Okt, selesai/online):** desktopjudul/tombolturun24px,birukanan30→20%,fototengah16→26%,ujungkanan0→10%,teksisiputihpenuh. Tsc/build0,lint0error7warning,6lebarlokallolos. SekalianfolderDriveprivatownerKatar+snapshotmanual30objek/3.505.676byte;ZIPdiunduhulang/hasharsipcocok/30objekrestorehashcocok. Otomasimingguan/retensi4/restoreSupabasepenuhbelum. Kode9ea3fcechecksuccess10:29:54;34HTTP/6lebarproduksilolos,tombolberfungsi,konsol0. Auditaksesibilitas/best-practices/SEO100. Server/env/3tabQA/emulasibersih. RinciandiakhirreviewHari27.

**Hari28 (26Okt, implementasi/QA teknis selesai):** Hari28 selesai untuk implementasi dan QA teknis: thumbnail online fe69487, tiga halaman info/privasi/ketentuan online b0b7d32; 136unit/13SEO/34HTTP+6HTTPbaru/18layoutbaru produksi lulus. Audit Cloudflare/B2/Supabase30objek/3.505.676byte. OAuth In production, scopeDrive.file,8secrets terenkripsi privat dan BACKUP_OBJECTS_ENABLED=true. Run manual40290636134 dan SQL40291146573→objekotomatis40291368220 sukses. Retensi live4aktif/tertuaSampah, simulasi gagal mempertahankan4, restore30hash cocok. Kodeprivat5dea296/30tes. Cronmingguan pertama sesudah aktivasi belum diamati (nominal1Nov01.00WIB). LCPmedian6,223detik/Q07, rotasi keyweb B2, restoreSupabasepenuh/ujianggota/HPfisik/WA/checkpoint masih terbuka. Bukti docs/HARI-28-REVIEW.md.

## 11. Rencana ke depan (ringkas)

**Sesudah 32C (25 Nov):** temuan render Node dan arahan noindex fungsi
server sudah diperbaiki serta diuji ulang lokal. Hasil QA tetap belum
mencakup runtime produksi, Storage HTTP/B2, dan UAT peserta. Tunggu arahan
Hanif untuk 32D.

**Sesudah 32B (25 Nov):** siapkan koordinasi migrasi dan rilis saat diarahkan.
Uji klik login → wajib ganti → kembali ke tujuan sudah selesai di localhost.
Tunggu arahan Hanif untuk 32C. Rencana 32D–32E, UAT peserta dan launching
masih terpisah.

**Sesudah32A (25Nov):** hentikan pekerjaan pada pemetaan. Jika Hanif mengarahkan32B,
prioritaskan penjagaan wajibganti di server, kekuatan generator, keputusan sesi
setelah reset dan kesetaraan jalur terminal/dashboard. Gunakan14skenario pada
`docs/HARI-32A-PETA-AKUN.md`; semua masihBelum diuji. Rancangan migrasi/implementasi,
akun uji, pemeriksaan cloud, uji32C, rotasikey32D danpemulihan32E belum dimulai.
Pekerjaan/testberat dipisah perbagian dengan batas sesi; tidak otomatis dilanjutkan.

**Setelah penutup Q07 (8Nov22:51):** Hari31 targetmedianlab terpenuhi dengan outlier
tercatat; **jangan mulai Hari32 otomatis**. Paket32 sesuai kesepakatan memuat QA
fungsional/keamanan dan alur password sementara acak→wajibganti ketika Hanif mengarahkan.
Pantau kembali outlierTBT1157ms, cache foto dingin dan interaksi pada regresi32/35.
UAT44kasus/pengujianHPfisik/WA,rotasikeyB2,cronnyata/restorepenuh,checkpoint/main dan
launch tetap belum dinyatakan selesai. Catatan rencana lama berikut merupakan riwayat.


- Ekspansi storage diparkir atas arahan Hanif; calon berbayar harus tanpaCC (saldo/VA/QRIS/e-wallet diutamakan, GPN langsung belum terbukti). Evaluasi berikutnya untuk mediaaktif yang dapat tumbuh100–200GB; bahan web terkurasi, masterasli tetapDrive. Belum menyetujui provider/biaya/migrasi; targetbukan syarat kapasitas terpakai saatlaunch.
- Hari31 diagnosis/implementasi/QA selesai, tetapi Q07 tetap terbuka: medianLCP4,807detik>2,5. Tindaklanjuti isolasi JS publik/admin dan rantai preload/hydration dengan pengukuran per perubahan; jangan meluluskan hasil scriptdiblokir. Paket32 berikutnya belum dimulai: QA fungsional/keamanan termasuk password sementara acak, wajibganti dan pengujian sesi/bypass. Paket33 SOP permintaan akun pribadi→SuperAdmin,35 regresi otomatis menyeluruh. Tidak mereset password akun nyata tanpa permintaan pemilik. Tindaklanjuti desainkapasitasbackup (256MiB/1000request/memori/job25menit) pada paketkeamanan/backup sebelum memperluasmedia;tidakmenaikkankonstanta/cap/billingtanpadesain/uji. Rancanganlivebatas20MiB/15objek/100request/15menit/Rp0 belumdijalankan.
- Ikuti `docs/PRA-LAUNCH-DAN-FORBIT.md`: usulan mulai audit kapasitas terukur, Q07, key/backup, kolaborasi dan operasional sebelum versi calon uji. Finalisasi UAT/black-box/SUS mendekati pertemuan saat tanggal jelas; peserta dan pembagian kewenangan diputuskan bersama. Launching kini milestone terpisah setelah bukti dan persetujuan, bukan otomatis Hari30.
- Untuk kurasi berikutnya, unduh master terpilih dari Drive memakai manifest pemulihan privat; jangan menganggap folder master lama di C masih berisi arsip.
- Berikutnya: Hanif membentuk tim dan menentukan pertemuan/peserta, membagikan akses secara privat, lalu menjalankan `docs/SKENARIO-UJI-TIM.md` dan mencatat hasil privat. Q07, rotasi B2 ketika akses pemilik siap, cron pertama dan restore Supabase penuh tetap ditindaklanjuti terpisah; tidak otomatis memulai Hari 30 atau launching. Hari 29 tidak menggantikan uji manusia beberapa hari/checkpoint. Restore penuh memerlukan target terisolasi yang disetujui.

- Hari27 dilaksanakan26Okt: fotohero pilihan/izin Hanif terpasang,4berkas914.736→450.334byte,caption tetap;bug header WebP diperbaiki.311pemeriksaan lokal+34HTTP/5lebarproduksilolos,cleanupselesai,Q07median7,015detikbelumlulus. Tujuan backup Drive privat mingguan4snapshot/Rp0 disetujui, pemasangan akses/otomasi terpisah. Review `docs/HARI-27-REVIEW.md`.

- Hari26 melanjutkan QA teknis sesuai arahan Hanif; peserta pengurus belum tersedia. Q06 produksi lulus pada konten kini (5,75/5,97layar). Q07 tetap terbuka (LCP5,095/1,316/6,007detik); cadangan objek otomatis/offsite dan restore Supabase penuh perlu tindak lanjut terpisah.

- Hari24 pengisian awal selesai dan online, bukti/deploy/cleanup di `docs/HARI-24-REVIEW.md`.
  Empat draf kegiatan menunggu jadwal terverifikasi; tidak menebak tanggal agar dapat terbit.
- Persiapan Hari25 selesai. Berikutnya Hanif menunjuk anggotaMedia baru dan pemeriksa serta
  tanggal mulai nyata; gunakan `docs/UJI-COBA-PENGURUS.md`. Media2berita1album dan tiapKabid1kegiatan
  denganbahan sah, catatkendala/cobaulangbeberapahari. Jangan menganggap simulasi agen atau konten
  Hari24 menggantikan tugas peserta. Checkpoint/main tetap menunggu; Q07/HPfisik/WA/restore Supabase lengkap terbuka. Q06 terukur lulus di Hari26.

- Hari 20 diimplementasikan sesuai rencana: arsip privat/gateway publik, CRUD pengurus Level 1,
  crop 3:4 + pratinjau avatar dan izin foto. Bukti/deploy/cleanup: `docs/HARI-20-REVIEW.md`. Tim
  menyeleksi foto lewat `docs/CHECKLIST-FOTO-LAUNCH.md` yang sudah memakai bahasa umum.
- Hari21 selesai dan online (`docs/HARI-21-REVIEW.md`). Hari22 panduan/Bantuan tersedia (`docs/HARI-22-REVIEW.md`). Uji mandiri anggota Media dan review Checkpoint4 menunggu setelah pengembangan siap; Hari23 sudah selesai. Domain berbayar ditunda, main tetap.
- Hari 19 CMS album massal + B2 online dan QA teknis/cleanup selesai, bukti
  di `docs/HARI-19-REVIEW.md`. HP fisik30foto dan grafik ClassB terisolasi masih menunggu. Application Key dimasukkan Hanif di lokal dan Runtime Secret Worker.
  Hari 20 ditangani terpisah di review terbaru. Target tinggi beranda kini lulus pada kontenHari26; LCP <2,5 dan Checkpoint 3
  tetap terbuka; metadata tiga halaman (Q08) ditutup pada Hari23. Preview WA/HP fisik/restore Supabase lengkap belum dibuktikan; drill aplikasi/objek terbatas selesaiHari26.
- **Fase 2 (10–16)** memoles desain E: berikutnya Hari 15 arsip/kontak/filter + alamat Pages → Worker
  (`docs/HARI-15-RENCANA.md`) selesai; hasil Hari 16 di `docs/HARI-16-REVIEW.md`; Checkpoint 3 belum disetujui.
  Penyesuaian sorotan jabatan Hari 14 online dan lolos produksi; review Hanif dan naskah sejarah/visi/misi sah dari BPH menyusul.
- **Fase 3 (17–22)** admin: dashboard & form kegiatan, editor berita + setujui/tolak, upload album massal,
  form dokumen + CRUD pengurus (Level 1), pengaturan/audit log/(opsional) lupa password email, panduan pengurus.
  Sertakan crop foto profil 3:4 dengan pratinjau potret + avatar dan langkah Simpan (pilihan Hanif saat review modal).
- **Fase 4 (23–30)** domain + SEO + analytics, hapus dummy & isi data asli, uji coba pengurus 1 minggu, launching.
- **Fase 5** fitur warga: RSVP, kas, pendaftaran anggota, aspirasi, UMKM, template surat, inventaris, absensi QR,
  liga 17an, generator LPJ.

---

### Cara memperbarui file ini

Di akhir setiap sesi besar, perbarui bagian **6, 9, 10, 11** bila ada keputusan baru. Ringkas, tanpa rahasia.
