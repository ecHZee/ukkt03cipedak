/**
 * Tes CRUD + hak akses database (RLS) memakai akun uji sementara.
 *
 * Pakai: npm run test:db
 *
 * Model role: super_admin · admin lintas bidang (BPH) · admin bidang (Kabid) · anggota.
 * Anggota berizin hanya membuat/mengajukan draf; pengunjung tidak punya akun.
 *
 * Alur: buat 2 bidang uji + 5 akun uji (BPH, Kabid A/B, anggota A/lintas bidang) → jalankan skenario
 * Create/Read/Update/Delete → hapus SEMUA data & akun uji.
 * Butuh SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, SUPABASE_SERVICE_ROLE_KEY di .env.uji.local.
 * Aman dijalankan berulang; tidak menyentuh data asli.
 */
import { createClient } from "@supabase/supabase-js";
import { randomBytes, randomUUID } from "node:crypto";
import { dataResetPassword, passwordSementara } from "../src/lib/reset-password.server.mjs";
import { bersihkanRunDatabase } from "./helpers/bersihkan-run-db.mjs";
import { envUji, sqlLokal } from "./helpers/db-uji.mjs";
import { cocokPenolakan } from "./helpers/penolakan.mjs";

const {
  SUPABASE_URL: URL,
  SUPABASE_PUBLISHABLE_KEY: PUBLISHABLE,
  SUPABASE_SERVICE_ROLE_KEY: SECRET,
} = envUji();

const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(URL, SECRET, opts);
const anon = createClient(URL, PUBLISHABLE, opts);

const RUN = randomBytes(3).toString("hex"); // penanda unik per run
const slug = (s) => `uji-${RUN}-${s}`;

// ---------------------------------------------------------------- pencatat hasil
const hasil = [];
function catat(nama, lolos, detail = "") {
  hasil.push({ nama, lolos });
  console.log(`${lolos ? "  ✅" : "  ❌"} ${nama}${!lolos && detail ? `  → ${detail}` : ""}`);
}
/** Harus berhasil dan (opsional) memenuhi syarat. */
async function harusBoleh(nama, aksi, syarat = (d) => d && (!Array.isArray(d) || d.length > 0)) {
  const { data, error } = await aksi();
  catat(nama, !error && syarat(data), error?.message ?? JSON.stringify(data)?.slice(0, 80));
  return data;
}
/** Harus gagal dengan alasan yang benar, bukan sekadar gagal. */
async function harusDitolak(nama, harap, aksi) {
  if (typeof aksi !== "function") throw new Error(`${nama}: kode penolakan belum diisi`);
  const { lolos, nyata, harap: teks } = cocokPenolakan(await aksi(), harap);
  catat(nama, lolos, `${nyata}, harusnya ${teks}`);
}

// ---------------------------------------------------------------- setup
const akun = {}; // nama → { id, client }
const bidang = {}; // A/B → id
const pengurusUji = []; // baris pengurus sementara (tes jabatan)

async function buatAkun(nama, role, bidangId) {
  const email = `uji-${nama.toLowerCase()}-${RUN}@example.com`;
  const password = randomBytes(18).toString("base64url");
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (error) throw new Error(`buat akun ${nama}: ${error.message}`);
  const id = data.user.id;
  akun[nama] = { id, client: null }; // dicatat dulu supaya tetap dihapus bila langkah berikut gagal
  const p = await admin.from("profiles").insert({
    harus_ganti_password: false,
    id,
    nama_tampilan: `Uji ${nama}`,
    role,
    bidang_id: bidangId ?? null,
  });
  if (p.error) throw new Error(`profil ${nama}: ${p.error.message}`);
  const client = createClient(URL, PUBLISHABLE, opts);
  const s = await client.auth.signInWithPassword({ email, password });
  if (s.error) throw new Error(`login ${nama}: ${s.error.message}`);
  akun[nama].client = client;
}

async function setup() {
  const { data, error } = await admin
    .from("bidang")
    .insert([
      { slug: slug("a"), nama_resmi: "Bidang Uji A", nama_singkat: "Uji A" },
      { slug: slug("b"), nama_resmi: "Bidang Uji B", nama_singkat: "Uji B" },
    ])
    .select("id, slug");
  if (error) throw new Error(`bidang uji: ${error.message}`);
  bidang.A = data.find((b) => b.slug === slug("a")).id;
  bidang.B = data.find((b) => b.slug === slug("b")).id;

  await buatAkun("bph", "admin"); // admin lintas bidang
  await buatAkun("kabidA", "admin", bidang.A);
  await buatAkun("kabidB", "admin", bidang.B);
  await buatAkun("anggotaA", "anggota", bidang.A);
  await buatAkun("anggotaJ", "anggota");
}

// ---------------------------------------------------------------- bersih-bersih
async function bersihkan() {
  // Cari ulang lewat penanda run, bukan hanya ID yang sempat diterima client.
  await bersihkanRunDatabase(admin, RUN, fileUji);
}

// ---------------------------------------------------------------- skenario
async function tesBerita() {
  console.log("\n📰 Berita");
  const A = akun.kabidA.client;
  const Bk = akun.kabidB.client;
  const P = akun.bph.client;

  await harusDitolak("Pengunjung (tanpa akun) tidak bisa membuat berita", "42501", () =>
    anon
      .from("berita")
      .insert({ judul: "x", slug: slug("anon") })
      .select(),
  );
  const draft = await harusBoleh("Kabid A bisa membuat draft di bidangnya", () =>
    A.from("berita")
      .insert({ judul: "Draft Kabid A", slug: slug("draft"), bidang_id: bidang.A })
      .select()
      .single(),
  );
  const id = draft?.id;
  await harusBoleh(
    "Pembuat terisi otomatis (tidak bisa dipalsukan)",
    () =>
      A.from("berita")
        .insert({
          judul: "Palsu",
          slug: slug("palsu"),
          bidang_id: bidang.A,
          created_by: akun.bph.id,
        })
        .select()
        .single(),
    (d) => d?.created_by === akun.kabidA.id,
  );
  await harusDitolak("Kabid A tidak bisa membuat berita di bidang B", "42501", () =>
    A.from("berita")
      .insert({ judul: "x", slug: slug("lintas"), bidang_id: bidang.B })
      .select(),
  );
  await harusDitolak("Pengunjung tidak bisa melihat draft", "baris=0", () =>
    anon.from("berita").select().eq("id", id),
  );
  await harusDitolak("Kabid B tidak bisa melihat draft bidang A", "baris=0", () =>
    Bk.from("berita").select().eq("id", id),
  );
  await harusBoleh("BPH bisa melihat draft semua bidang", () =>
    P.from("berita").select().eq("id", id),
  );
  await harusBoleh("Kabid A bisa mengubah beritanya", () =>
    A.from("berita").update({ judul: "Draft Diubah" }).eq("id", id).select(),
  );
  await harusBoleh(
    "Kabid A bisa langsung menerbitkan & tanggal terbit terisi otomatis",
    () => A.from("berita").update({ status: "terbit" }).eq("id", id).select().single(),
    (d) => d?.status === "terbit" && Boolean(d?.terbit_at),
  );
  await harusBoleh("Pengunjung bisa melihat berita terbit", () =>
    anon.from("berita").select().eq("id", id),
  );
  await harusBoleh("Kabid B bisa melihat berita terbit bidang A", () =>
    Bk.from("berita").select().eq("id", id),
  );
  await harusDitolak("Kabid B tidak bisa mengubah berita bidang A", "baris=0", () =>
    Bk.from("berita").update({ judul: "Diubah B" }).eq("id", id).select(),
  );
  await harusDitolak("Kabid B tidak bisa memindahkan berita A ke bidangnya", "baris=0", () =>
    Bk.from("berita").update({ bidang_id: bidang.B }).eq("id", id).select(),
  );
  await harusDitolak("Kabid A tidak bisa memindahkan beritanya ke bidang B", "42501", () =>
    A.from("berita").update({ bidang_id: bidang.B }).eq("id", id).select(),
  );
  await harusDitolak("Kabid B tidak bisa menghapus berita bidang A", "baris=0", () =>
    Bk.from("berita").delete().eq("id", id).select(),
  );
  await harusDitolak("Pengunjung tidak bisa menghapus berita", "baris=0", () =>
    anon.from("berita").delete().eq("id", id).select(),
  );
  await harusBoleh("BPH bisa mengubah berita bidang mana pun", () =>
    P.from("berita").update({ ringkasan: "Dirapikan BPH" }).eq("id", id).select(),
  );
  const umum = await harusBoleh("BPH bisa membuat & menerbitkan berita umum (tanpa bidang)", () =>
    P.from("berita")
      .insert({ judul: "Pengumuman", slug: slug("umum"), status: "terbit" })
      .select()
      .single(),
  );
  await harusDitolak("Kabid A tidak bisa mengubah berita umum buatan BPH", "baris=0", () =>
    A.from("berita").update({ judul: "x" }).eq("id", umum?.id).select(),
  );
  await harusBoleh("Kabid A bisa menghapus beritanya sendiri", () =>
    A.from("berita").delete().eq("id", id).select(),
  );
}

async function tesDokumen() {
  console.log("\n📁 Dokumen (akses berjenjang)");
  const P = akun.bph.client;
  const A = akun.kabidA.client;
  const dasar = { kategori: "lainnya", tahun: 2026, status: "terbit", bidang_id: bidang.A };
  await harusBoleh("BPH bisa mengunggah dokumen publik, anggota, dan BPH", () =>
    P.from("dokumen")
      .insert([
        { ...dasar, judul: `publik-${RUN}`, akses: "publik" },
        { ...dasar, judul: `anggota-${RUN}`, akses: "anggota" },
        { ...dasar, judul: `bph-${RUN}`, akses: "bph" },
      ])
      .select(),
  );
  const lihat = async (c) =>
    ((await c.from("dokumen").select("akses").like("judul", `%-${RUN}`)).data ?? [])
      .map((d) => d.akses)
      .sort()
      .join(",");
  const pengunjung = await lihat(anon);
  catat("Pengunjung hanya melihat dokumen publik", pengunjung === "publik", pengunjung);
  const kabidB = await lihat(akun.kabidB.client);
  catat("Admin bidang melihat publik + anggota (tanpa BPH)", kabidB === "anggota,publik", kabidB);
  const bph = await lihat(P);
  catat("BPH melihat semua", bph === "anggota,bph,publik", bph);
  await harusDitolak("Kabid tidak bisa membuat dokumen berakses BPH", "42501", () =>
    A.from("dokumen")
      .insert({ judul: "x", kategori: "lainnya", tahun: 2026, akses: "bph", bidang_id: bidang.A })
      .select(),
  );
  await harusBoleh("Kabid bisa mengunggah dokumen publik bidangnya", () =>
    A.from("dokumen")
      .insert({ ...dasar, judul: `lpj-kabid-${RUN}`, akses: "publik", kategori: "lpj-kegiatan" })
      .select(),
  );
  await harusDitolak("Kabid tidak bisa menurunkan akses dokumen BPH jadi publik", "baris=0", () =>
    A.from("dokumen").update({ akses: "publik" }).eq("judul", `bph-${RUN}`).select(),
  );
}

async function tesAlbumMedia() {
  console.log("\n🖼️  Album & media");
  const A = akun.kabidA.client;
  const P = akun.bph.client;
  const album = await harusBoleh("Kabid bisa membuat album draft", () =>
    A.from("album")
      .insert({ judul: "Album Uji", slug: slug("album"), bidang_id: bidang.A })
      .select()
      .single(),
  );
  await harusBoleh("Kabid bisa menambah foto ke album", () =>
    A.from("media")
      .insert({
        album_id: album?.id,
        bidang_id: bidang.A,
        jenis: "foto",
        storage_path: `uji/${RUN}.webp`,
      })
      .select(),
  );
  await harusDitolak("Pengunjung tidak melihat foto di album draft", "baris=0", () =>
    anon.from("media").select().eq("album_id", album?.id),
  );
  await harusDitolak("Kabid B tidak bisa menambah foto ke album bidang A", "42501", () =>
    akun.kabidB.client
      .from("media")
      .insert({
        album_id: album?.id,
        bidang_id: bidang.A,
        jenis: "foto",
        storage_path: "uji/x.webp",
      })
      .select(),
  );
  await harusBoleh("Kabid bisa menerbitkan albumnya", () =>
    A.from("album").update({ status: "terbit" }).eq("id", album?.id).select(),
  );
  await harusBoleh("Pengunjung melihat foto setelah album terbit", () =>
    anon.from("media").select().eq("album_id", album?.id),
  );
  await harusDitolak("Link video wajib https", "23514", () =>
    P.from("media")
      .insert({
        album_id: album?.id,
        bidang_id: bidang.A,
        jenis: "embed",
        embed_url: "http://contoh.test/v",
      })
      .select(),
  );
  await harusBoleh("Link video https (YouTube/IG/TikTok) diterima", () =>
    A.from("media")
      .insert({
        album_id: album?.id,
        bidang_id: bidang.A,
        jenis: "embed",
        embed_url: "https://youtu.be/uji",
      })
      .select(),
  );
}

async function tesKegiatan() {
  console.log("\n📅 Kegiatan");
  const A = akun.kabidA.client;
  await harusBoleh("Kabid bisa membuat & menerbitkan kegiatan terjadwal", () =>
    A.from("kegiatan")
      .insert({
        judul: "Kerja Bakti Uji",
        slug: slug("kegiatan"),
        bidang_id: bidang.A,
        mulai: "2026-10-04T07:00:00+07:00",
        selesai: "2026-10-04T10:00:00+07:00",
        status: "terbit",
      })
      .select(),
  );
  await harusDitolak("Waktu selesai sebelum mulai ditolak", "23514", () =>
    A.from("kegiatan")
      .insert({
        judul: "Salah Jam",
        slug: slug("salah-jam"),
        bidang_id: bidang.A,
        mulai: "2026-10-04T10:00:00+07:00",
        selesai: "2026-10-04T07:00:00+07:00",
      })
      .select(),
  );
}

async function tesAkunDanAudit() {
  console.log("\n🔐 Akun & audit log");
  const A = akun.kabidA.client;
  const P = akun.bph.client;
  await harusDitolak("Kabid tidak bisa menjadikan dirinya Super Admin", "baris=0", () =>
    A.from("profiles").update({ role: "super_admin" }).eq("id", akun.kabidA.id).select(),
  );
  await harusDitolak("Kabid tidak bisa melepas batas bidangnya", "baris=0", () =>
    A.from("profiles").update({ bidang_id: null }).eq("id", akun.kabidA.id).select(),
  );
  await harusDitolak("BPH tidak bisa membuat akun (khusus Super Admin/programmer)", "42501", () =>
    P.from("profiles").insert({ id: akun.kabidB.id, nama_tampilan: "x", role: "admin" }).select(),
  );
  await harusDitolak("BPH tidak bisa mengubah role akun lain", "baris=0", () =>
    P.from("profiles").update({ role: "super_admin" }).eq("id", akun.kabidB.id).select(),
  );
  await harusDitolak("Kabid tidak bisa membaca audit log", "baris=0", () =>
    A.from("audit_log").select().limit(1),
  );
  await harusBoleh("BPH bisa membaca audit log", () => P.from("audit_log").select().limit(1));
  await harusBoleh(
    "Aksi Kabid tercatat di audit log dengan user yang benar",
    () => admin.from("audit_log").select("tabel, aksi").eq("user_id", akun.kabidA.id),
    (d) => d?.some((r) => r.tabel === "berita" && r.aksi === "INSERT"),
  );
}

// ---------------------------------------------------------------- storage
const fileUji = []; // [bucket, path] untuk dibersihkan
const WEBP = Buffer.from("RIFF\u0000\u0000\u0000\u0000WEBPVP8 ", "binary");
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a7l8AAAAASUVORK5CYII=",
  "base64",
);
const PDF = Buffer.from("%PDF-1.4\n%uji\n", "utf8");

async function unggahUji(client, bucket, path, isi, contentType) {
  // Catat sebelum request: upload mungkin tersimpan meskipun respons jaringan hilang.
  fileUji.push([bucket, path]);
  const { data, error } = await client.storage.from(bucket).upload(path, isi, { contentType });
  return { data: error ? null : data, error };
}

async function tesStorage() {
  console.log("\n🗂️  Penyimpanan file (Storage)");
  const A = akun.kabidA.client;
  const Bk = akun.kabidB.client;
  const P = akun.bph.client;
  const sA = slug("a");
  const sB = slug("b");

  const profilPath = `profil/${akun.kabidA.id}/${RUN}.webp`;
  await harusBoleh("Akun aktif boleh unggah foto profil sendiri", () =>
    unggahUji(A, "media", profilPath, WEBP, "image/webp"),
  );
  await harusBoleh("Fallback canvas PNG diterima di folder profil sendiri", () =>
    unggahUji(
      A,
      "media",
      `profil/${akun.kabidA.id}/${RUN}-png.webp`,
      new Blob([PNG], { type: "image/png" }),
      "image/webp",
    ),
  );
  await harusDitolak("Bucket media menolak Blob bertipe video/mp4", "storage-415", () =>
    unggahUji(
      A,
      "media",
      `profil/${akun.kabidA.id}/${RUN}-video.webp`,
      new Blob([Buffer.from("uji")], { type: "video/mp4" }),
      "video/mp4",
    ),
  );
  await admin.from("profiles").update({ aktif: false }).eq("id", akun.kabidA.id);
  try {
    await harusDitolak("JWT akun nonaktif ditolak saat unggah foto profil", "storage-403", () =>
      unggahUji(A, "media", `profil/${akun.kabidA.id}/${RUN}-nonaktif.webp`, WEBP, "image/webp"),
    );
    await harusDitolak(
      "JWT akun nonaktif ditolak saat mengganti foto profil",
      ["storage-403", "storage-404"],
      () => A.storage.from("media").update(profilPath, WEBP, { contentType: "image/webp" }),
    );
    await harusDitolak("JWT akun nonaktif tidak bisa hapus foto profil", "baris=0", () =>
      A.storage.from("media").remove([profilPath]),
    );
    const cek = await admin.storage.from("media").list(`profil/${akun.kabidA.id}`);
    catat(
      "Objek foto tetap ada sesudah upaya hapus nonaktif",
      cek.data?.some((f) => f.name === `${RUN}.webp`),
    );
  } finally {
    await admin.from("profiles").update({ aktif: true }).eq("id", akun.kabidA.id);
  }

  await harusDitolak("Pengunjung tidak bisa mengunggah foto", "storage-403", () =>
    unggahUji(anon, "media", `umum/${RUN}-anon.webp`, WEBP, "image/webp"),
  );
  await harusBoleh("Kabid A bisa mengunggah foto ke folder bidangnya", () =>
    unggahUji(A, "media", `${sA}/${RUN}-a.webp`, WEBP, "image/webp"),
  );
  await harusDitolak("Kabid A tidak bisa mengunggah ke folder bidang B", "storage-403", () =>
    unggahUji(A, "media", `${sB}/${RUN}-a.webp`, WEBP, "image/webp"),
  );
  await harusBoleh("Kabid A bisa mengunggah ke folder umum", () =>
    unggahUji(A, "media", `umum/${RUN}-a.webp`, WEBP, "image/webp"),
  );
  await harusDitolak("File selain gambar/video ditolak di bucket media", "storage-415", () =>
    unggahUji(A, "media", `${sA}/${RUN}-a.txt`, Buffer.from("halo"), "text/plain"),
  );
  const url = anon.storage.from("media").getPublicUrl(`${sA}/${RUN}-a.webp`).data.publicUrl;
  const r = await fetch(url);
  catat("Foto bisa dibuka publik lewat URL", r.ok, String(r.status));

  await Bk.storage.from("media").remove([`${sA}/${RUN}-a.webp`]);
  const masihAda = await fetch(url, { cache: "no-store" });
  catat("Kabid B tidak bisa menghapus foto bidang A", masihAda.ok, String(masihAda.status));

  await harusBoleh("Kabid A bisa mengunggah dokumen internal bidangnya", () =>
    unggahUji(A, "dokumen-internal", `${sA}/${RUN}.pdf`, PDF, "application/pdf"),
  );
  await harusDitolak("Kabid A tidak bisa mengunggah ke folder internal BPH", "storage-403", () =>
    unggahUji(A, "dokumen-internal", `bph/${RUN}-a.pdf`, PDF, "application/pdf"),
  );
  await harusBoleh("BPH bisa mengunggah ke folder internal BPH", () =>
    unggahUji(P, "dokumen-internal", `bph/${RUN}.pdf`, PDF, "application/pdf"),
  );
  await harusBoleh(
    "Pengurus lain (Kabid B) bisa membuka dokumen internal bidang A (link sementara)",
    () => Bk.storage.from("dokumen-internal").createSignedUrl(`${sA}/${RUN}.pdf`, 60),
  );
  await harusDitolak("Kabid tidak bisa membuka dokumen internal BPH", "storage-404", () =>
    A.storage.from("dokumen-internal").createSignedUrl(`bph/${RUN}.pdf`, 60),
  );
  await harusDitolak("Pengunjung tidak bisa membuka dokumen internal", "storage-404", () =>
    anon.storage.from("dokumen-internal").createSignedUrl(`${sA}/${RUN}.pdf`, 60),
  );
  const bocor = await fetch(
    anon.storage.from("dokumen-internal").getPublicUrl(`${sA}/${RUN}.pdf`).data.publicUrl,
  );
  catat("Dokumen internal tidak bisa dibuka lewat URL publik", !bocor.ok, String(bocor.status));
}

// ---------------------------------------------------------------- anggota & persetujuan
async function tesAnggota() {
  console.log("\n🙋 Anggota, izin kontribusi & persetujuan");
  const G = akun.anggotaA.client;
  const A = akun.kabidA.client;
  const Bk = akun.kabidB.client;

  await harusDitolak("Anggota tanpa izin tidak bisa membuat berita", "42501", () =>
    G.from("berita")
      .insert({ judul: "x", slug: slug("g-tanpa-izin"), bidang_id: bidang.A })
      .select(),
  );
  await harusDitolak("Kabid B tidak bisa memberi izin ke anggota bidang A", "42501", () =>
    Bk.rpc("atur_izin_kontribusi", { p_profil: akun.anggotaA.id, p_izin: true }).then((r) => ({
      data: r.error ? null : [1],
      error: r.error,
    })),
  );
  await harusDitolak("Anggota tidak bisa memberi izin ke dirinya sendiri", "42501", () =>
    G.rpc("atur_izin_kontribusi", { p_profil: akun.anggotaA.id, p_izin: true }).then((r) => ({
      data: r.error ? null : [1],
      error: r.error,
    })),
  );
  await harusBoleh("Kabid A bisa memberi izin kontribusi ke anggotanya", () =>
    A.rpc("atur_izin_kontribusi", { p_profil: akun.anggotaA.id, p_izin: true }).then((r) => ({
      data: r.error ? null : [1],
      error: r.error,
    })),
  );
  const draft = await harusBoleh("Anggota berizin bisa membuat draft di bidangnya", () =>
    G.from("berita")
      .insert({ judul: "Draft Anggota", slug: slug("g-draft"), bidang_id: bidang.A })
      .select()
      .single(),
  );
  await harusDitolak("Anggota berizin tidak bisa membuat di bidang lain", "42501", () =>
    G.from("berita")
      .insert({ judul: "x", slug: slug("g-lintas"), bidang_id: bidang.B })
      .select(),
  );
  await harusDitolak("Anggota tidak bisa langsung menerbitkan", "42501", () =>
    G.from("berita")
      .insert({ judul: "x", slug: slug("g-terbit"), bidang_id: bidang.A, status: "terbit" })
      .select(),
  );
  await harusBoleh("Anggota bisa mengajukan review", () =>
    G.from("berita").update({ status: "review" }).eq("id", draft?.id).select(),
  );
  await harusDitolak("Anggota tidak bisa menerbitkan draftnya", "42501", () =>
    G.from("berita").update({ status: "terbit" }).eq("id", draft?.id).select(),
  );
  await harusBoleh(
    "Kabid A menyetujui & tercatat sebagai penyetuju",
    () => A.from("berita").update({ status: "terbit" }).eq("id", draft?.id).select().single(),
    (d) => d?.status === "terbit" && d?.disetujui_oleh === akun.kabidA.id,
  );
  await harusDitolak("Anggota tidak bisa mengubah berita yang sudah terbit", "baris=0", () =>
    G.from("berita").update({ judul: "diam-diam" }).eq("id", draft?.id).select(),
  );
  await harusDitolak("Anggota tidak bisa menghapus berita yang sudah terbit", "baris=0", () =>
    G.from("berita").delete().eq("id", draft?.id).select(),
  );
  await harusDitolak(
    "Anggota berizin tidak mengunggah foto ke folder bidangnya",
    "storage-403",
    () => unggahUji(G, "media", `${slug("a")}/${RUN}-g.webp`, WEBP, "image/webp"),
  );
  await harusDitolak("Anggota tidak bisa mengunggah ke folder umum", "storage-403", () =>
    unggahUji(G, "media", `umum/${RUN}-g.webp`, WEBP, "image/webp"),
  );
  await harusBoleh("Kabid A bisa mencabut izin kontribusi", () =>
    A.rpc("atur_izin_kontribusi", { p_profil: akun.anggotaA.id, p_izin: false }).then((r) => ({
      data: r.error ? null : [1],
      error: r.error,
    })),
  );
  await harusDitolak("Setelah izin dicabut, anggota tidak bisa membuat draft lagi", "42501", () =>
    G.from("berita")
      .insert({ judul: "x", slug: slug("g-dicabut"), bidang_id: bidang.A })
      .select(),
  );

  // Profil sendiri
  await harusBoleh("Anggota bisa mengubah nama, email & no. HP sendiri", () =>
    G.rpc("ubah_profil_saya", {
      p_nama: "Anggota Uji",
      p_email: "anggota.uji@example.com",
      p_hp: "081234567890",
    }).then((r) => ({ data: r.error ? null : [1], error: r.error })),
  );
  await harusDitolak(
    "Anggota tidak bisa langsung mengubah role/izin di tabel profiles",
    "baris=0",
    () => G.from("profiles").update({ izin_kontribusi: true }).eq("id", akun.anggotaA.id).select(),
  );
  await harusDitolak("Anggota tidak bisa melihat akun orang lain", "baris=0", () =>
    G.from("profiles").select().eq("id", akun.kabidA.id),
  );
  await harusBoleh(
    "Kabid A bisa melihat kontak anggota bidangnya",
    () => A.from("profiles").select("no_hp").eq("id", akun.anggotaA.id),
    (d) => d?.[0]?.no_hp === "081234567890",
  );
  await harusDitolak("Kabid B tidak bisa melihat kontak anggota bidang A", "baris=0", () =>
    Bk.from("profiles").select("no_hp").eq("id", akun.anggotaA.id),
  );
  const kontakPublik = await anon.from("profiles").select("no_hp").eq("id", akun.anggotaA.id);
  catat(
    "Pengunjung tidak bisa melihat kontak pribadi",
    !kontakPublik.data?.length,
    JSON.stringify(kontakPublik.data),
  );
}

// ---------------------------------------------------------------- role dari jabatan
async function tesJabatan() {
  console.log("\n🪪 Role otomatis dari jabatan");
  const { data: periode } = await admin.from("periode").select("id").eq("aktif", true).single();
  const { data: p, error } = await admin
    .from("pengurus")
    .insert({
      periode_id: periode.id,
      nama: `Uji Jabatan ${RUN}`,
      jabatan: "Anggota Bidang",
      grup: "bidang",
      bidang_id: bidang.A,
    })
    .select("id")
    .single();
  if (error) throw new Error(`pengurus uji: ${error.message}`);
  pengurusUji.push(p.id);
  await admin
    .from("profiles")
    .update({ pengurus_id: p.id, role: "admin", bidang_id: null })
    .eq("id", akun.anggotaJ.id);
  const lihat = async () =>
    (await admin.from("profiles").select("role, bidang_id").eq("id", akun.anggotaJ.id).single())
      .data;
  let r = await lihat();
  catat(
    "Ditautkan ke 'Anggota Bidang' → role anggota (isian manual diabaikan)",
    r?.role === "anggota" && r?.bidang_id === bidang.A,
    JSON.stringify(r),
  );
  await admin.from("pengurus").update({ jabatan: "Kepala Bidang" }).eq("id", p.id);
  r = await lihat();
  catat(
    "Jabatan diubah jadi Kepala Bidang → role admin bidang",
    r?.role === "admin" && r?.bidang_id === bidang.A,
    JSON.stringify(r),
  );
  await admin
    .from("pengurus")
    .update({ grup: "bph", jabatan: "Sekretaris", bidang_id: null })
    .eq("id", p.id);
  r = await lihat();
  catat(
    "Dipindah ke BPH → admin lintas bidang",
    r?.role === "admin" && r?.bidang_id === null,
    JSON.stringify(r),
  );
}

// Aturan baru Hari 19: uji RPC langsung melalui JWT, termasuk upaya melewati UI.
async function tesGaleriB2() {
  console.log("\n📸 Galeri massal B2 (aturan database)");
  const A = akun.kabidA.client,
    B = akun.kabidB.client,
    G = akun.anggotaA.client;
  const form = {
    judul: "UJI album Hari 19",
    slug: slug("h19-anggota"),
    deskripsi: "Dokumentasi QA sintetis",
    tanggal: "2026-10-19",
    bidang_id: bidang.A,
    status: "draft",
    gdrive_url: "",
  };
  const simpan = (c, d) => c.rpc("simpan_album_admin", { p_data: d });
  const a = await harusBoleh("Kabid membuat album melalui RPC atomik", async () =>
    simpan(A, { ...form, slug: slug("h19-kabid") }),
  );
  await harusDitolak("Tamu tidak dapat memanggil simpan album", "42501", async () =>
    simpan(anon, form),
  );
  await harusDitolak("Anggota tanpa kontribusi tidak dapat membuat album", "42501", async () =>
    simpan(G, form),
  );
  await admin.from("profiles").update({ izin_kontribusi: true }).eq("id", akun.anggotaA.id);
  const g = await harusBoleh("Kontributor membuat draf album sendiri", async () => simpan(G, form));
  const versi = async (id) => (await admin.from("album").select("*").eq("id", id).single()).data;
  const meta = async (id, delta = {}) => {
    const r = await versi(id);
    return { ...form, id, slug: r.slug, versi: r.updated_at, ...delta };
  };
  const hash = "1".repeat(64);
  const d = {
    album_id: g.id,
    hash_sumber: hash,
    jenis: "foto",
    mime: "image/webp",
    ukuran_bytes: 100,
    thumb_bytes: 50,
    lebar: 100,
    tinggi: 100,
    caption: "UJI foto",
  };
  const reserve = (c, data) => c.rpc("reservasi_galeri", { p_data: data });
  await harusDitolak("Kontributor tidak menyisipkan foto ke album Kabid se-bidang", "42501", () =>
    G.from("media")
      .insert({
        album_id: a.id,
        bidang_id: bidang.A,
        jenis: "foto",
        storage_path: "media/uji.webp",
      })
      .select(),
  );
  await harusDitolak("Kontributor tidak mencadangkan unggahan pada album orang lain", "42501", () =>
    reserve(G, { ...d, album_id: a.id }),
  );
  await harusDitolak("Kabid lintas bidang tidak dapat mencadangkan unggahan", "42501", () =>
    reserve(B, d),
  );
  await harusDitolak("Reservasi menolak hash tidak valid", "23514", () =>
    reserve(G, { ...d, hash_sumber: "palsu" }),
  );
  await harusDitolak("Reservasi menolak foto melebihi 20 MB", "23514", () =>
    reserve(G, { ...d, ukuran_bytes: 21 * 1024 * 1024 }),
  );
  const u = await harusBoleh(
    "Reservasi membentuk path staging/final server",
    () => reserve(G, d),
    (r) => r.staging_path.startsWith("galeri/staging/") && !r.final_path.includes("staging"),
  );
  await harusBoleh(
    "Pilihan ulang file yang sama memakai reservasi yang sama",
    () => reserve(G, d),
    (r) => r.id === u.id,
  );
  await harusDitolak("Browser tidak dapat menandai sendiri verifikasi selesai", "42501", () =>
    G.from("galeri_unggahan").update({ status: "siap" }).eq("id", u.id).select(),
  );
  await harusDitolak("Finalisasi sebelum verifikasi server ditolak", "42501", () =>
    G.rpc("selesaikan_galeri", { p_id: u.id }),
  );
  await harusDitolak("Media dengan path B2 palsu ditolak walaupun hak album benar", "42501", () =>
    G.from("media")
      .insert({
        album_id: g.id,
        bidang_id: bidang.A,
        jenis: "foto",
        storage_path: "b2:" + u.final_path,
      })
      .select(),
  );
  await admin.from("galeri_unggahan").update({ status: "siap" }).eq("id", u.id);
  await harusDitolak("Pengelola lain tidak dapat finalisasi reservasi orang", "42501", () =>
    A.rpc("selesaikan_galeri", { p_id: u.id }),
  );
  await harusBoleh(
    "Finalisasi menautkan objek terverifikasi ke media",
    () => G.rpc("selesaikan_galeri", { p_id: u.id }),
    (r) => r === u.id,
  );
  await harusBoleh(
    "Retry finalisasi idempoten tanpa media ganda",
    () => G.rpc("selesaikan_galeri", { p_id: u.id }),
    (r) => r === u.id,
  );
  catat(
    "Satu media dan sampul otomatis setelah retry",
    (await admin.from("media").select("id").eq("album_id", g.id)).data.length === 1 &&
      (await versi(g.id)).cover_id === u.id,
  );
  await harusDitolak("Path final media tidak dapat diganti langsung", "42501", () =>
    G.from("media")
      .update({ storage_path: "b2:" + u.final_path.replace(/\.webp$/, "_thumb.webp") })
      .eq("id", u.id)
      .select(),
  );
  await harusDitolak("Sampul lintas album ditolak pada tabel langsung", "P0001", () =>
    A.from("album").update({ cover_id: u.id }).eq("id", a.id).select(),
  );
  await harusDitolak("Bidang album berisi media dikunci", "P0001", () =>
    admin.from("album").update({ bidang_id: bidang.B }).eq("id", g.id).select(),
  );
  await harusDitolak("Tautan asli di luar Drive ditolak database", "23514", async () =>
    simpan(G, {
      ...form,
      id: g.id,
      versi: (await versi(g.id)).updated_at,
      gdrive_url: "https://evil.invalid/drive",
    }),
  );
  await harusDitolak("Versi album basi ditolak", "P0021", async () =>
    simpan(G, { ...form, id: g.id, versi: g.updated_at }),
  );
  const aksi = async (c, aksi, extra = {}) =>
    c.rpc("atur_media_album", {
      p_data: { album_id: g.id, versi: (await versi(g.id)).updated_at, aksi, ...extra },
    });
  await harusBoleh("Caption tersimpan lewat RPC", () =>
    aksi(G, "caption", { media_id: u.id, caption: "UJI keterangan tersimpan" }),
  );
  await harusBoleh("Video dari tautan ditambahkan", () =>
    aksi(G, "embed", { url: "https://youtu.be/abcdefghijk", caption: "UJI video" }),
  );
  const emb = (
    await admin.from("media").select("id").eq("album_id", g.id).eq("jenis", "embed").single()
  ).data;
  await harusDitolak("Sampul video ditolak", "P0001", () => aksi(G, "cover", { media_id: emb.id }));
  await harusBoleh("Urutan media dapat diubah", () => aksi(G, "naik", { media_id: emb.id }));
  catat(
    "Urutan tetap tersimpan setelah query ulang",
    (await admin.from("media").select("id").eq("album_id", g.id).order("urutan")).data[0].id ===
      emb.id,
  );
  await harusDitolak("Kontributor tidak dapat menerbitkan album", "42501", async () =>
    simpan(G, await meta(g.id, { status: "terbit" })),
  );
  await harusBoleh("Kontributor mengajukan review album", async () =>
    simpan(G, await meta(g.id, { status: "review" })),
  );
  await harusBoleh(
    "Kabid menyetujui album anggota",
    async () => simpan(A, await meta(g.id, { status: "terbit" })),
    (r) => r.disetujui_oleh === akun.kabidA.id,
  );
  await harusBoleh(
    "Publik melihat media album terbit",
    () => anon.from("media").select("id").eq("album_id", g.id),
    (r) => r.length === 2,
  );
  await harusDitolak("Kontributor tidak mengubah media album terbit", "baris=0", () =>
    G.from("media").update({ caption: "ditolak" }).eq("id", u.id).select(),
  );
  await harusDitolak("Unggahan baru ke album terbit ditolak", "42501", () =>
    reserve(A, { ...d, hash_sumber: "2".repeat(64) }),
  );
  await harusBoleh("Kabid menarik album ke draf", async () =>
    simpan(A, await meta(g.id, { status: "draft" })),
  );
  await harusDitolak("Publik tidak melihat media setelah penarikan", "baris=0", () =>
    anon.from("media").select("id").eq("album_id", g.id),
  );
  await admin.from("profiles").update({ aktif: false }).eq("id", akun.kabidA.id);
  await harusDitolak("JWT akun yang dinonaktifkan tidak mengelola album", "42501", async () =>
    simpan(A, await meta(a.id)),
  );
  await admin.from("profiles").update({ aktif: true }).eq("id", akun.kabidA.id);
  await harusBoleh("Penghapusan media menandai objek untuk cleanup", () =>
    aksi(G, "hapus", { media_id: u.id }),
  );
  catat(
    "Reservasi batal tetap menyimpan path untuk retry cleanup",
    (await admin.from("galeri_unggahan").select("status").eq("id", u.id).single()).data.status ===
      "batal",
  );
}

// Hari 20: RPC dan namespace Storage baru harus menjaga akses sampai level objek.
async function tesHari20() {
  console.log("\n📁 Arsip privat dan pengurus Hari 20");
  const P = akun.bph.client,
    A = akun.kabidA.client,
    B = akun.kabidB.client;
  const path = `arsip/${akun.kabidA.id}/${crypto.randomUUID()}.pdf`;
  await harusBoleh("Kabid mengunggah PDF ke namespace arsip milik sendiri", () =>
    unggahUji(A, "dokumen-internal", path, PDF, "application/pdf"),
  );
  await harusDitolak("Kabid tidak mengunggah arsip atas nama akun lain", "storage-403", () =>
    unggahUji(
      A,
      "dokumen-internal",
      `arsip/${akun.kabidB.id}/${crypto.randomUUID()}.pdf`,
      PDF,
      "application/pdf",
    ),
  );
  const dasar = {
    judul: `UJI H20 ${RUN}`,
    kategori: "lainnya",
    tahun: 2026,
    tanggal: null,
    bidang_id: bidang.A,
    akses: "anggota",
    status: "draft",
    storage_path: "privat:" + path,
    ukuran_bytes: PDF.length,
  };
  const simpan = (c, d) => c.rpc("simpan_dokumen_admin", { p_data: d });
  const d = await harusBoleh("Kabid menyimpan arsip draft terverifikasi melalui RPC", () =>
    simpan(A, dasar),
  );
  if (!d?.id) throw new Error("Arsip fixture gagal dibuat");
  const row = async () => (await admin.from("dokumen").select("*").eq("id", d.id).single()).data;
  const edit = async (c, delta = {}) => {
    const r = await row();
    return simpan(c, { ...r, versi: r.updated_at, ...delta });
  };
  await harusDitolak("Draf arsip tidak terbaca anonim", "baris=0", () =>
    anon.from("dokumen").select("id").eq("id", d.id),
  );
  await harusDitolak(
    "Storage draf tidak dapat ditandatangani Kabid bidang lain",
    "storage-404",
    () => B.storage.from("dokumen-internal").createSignedUrl(path, 60),
  );
  await harusDitolak("PDF terdaftar tidak dapat dihapus langsung melalui Storage", "baris=0", () =>
    A.storage.from("dokumen-internal").remove([path]),
  );
  await harusDitolak(
    "PDF arsip tidak dapat ditimpa di tempat",
    ["storage-403", "storage-404"],
    () => A.storage.from("dokumen-internal").update(path, PDF, { contentType: "application/pdf" }),
  );
  await harusDitolak("Kabid tidak dapat menyunting arsip lintas bidang via RPC", "42501", () =>
    edit(B, { judul: "mencoba" }),
  );
  await harusDitolak("Versi dokumen lama ditolak RPC", "P0021", () =>
    edit(A, { versi: "2020-01-01T00:00:00Z" }),
  );
  await harusDitolak("Kabid tidak dapat menetapkan akses BPH", "42501", () =>
    edit(A, { akses: "bph" }),
  );
  await harusBoleh("BPH mengubah akses PDF menjadi BPH", () =>
    edit(P, { akses: "bph", status: "terbit" }),
  );
  await harusDitolak("Pemilik unggahan yang bukan BPH tidak membaca PDF BPH", "storage-404", () =>
    A.storage.from("dokumen-internal").createSignedUrl(path, 60),
  );
  await harusDitolak("Pemilik tetap tidak bisa menghapus berkas BPH tersembunyi", "baris=0", () =>
    A.storage.from("dokumen-internal").remove([path]),
  );
  await harusBoleh("BPH dapat membuka PDF BPH", () =>
    P.storage.from("dokumen-internal").createSignedUrl(path, 60),
  );
  await harusBoleh("BPH menerbitkan dokumen untuk seluruh pengurus", () =>
    edit(P, { akses: "anggota" }),
  );
  await harusBoleh("Pengurus bidang lain membaca dokumen anggota yang terbit", () =>
    B.storage.from("dokumen-internal").createSignedUrl(path, 60),
  );
  await harusDitolak("Anonim tetap tidak mendapat signed URL bucket privat", "storage-404", () =>
    anon.storage.from("dokumen-internal").createSignedUrl(path, 60),
  );
  await harusBoleh("BPH menarik arsip menjadi draf", () => edit(P, { status: "draft" }));
  await harusDitolak("Setelah ditarik, pembaca lain tidak memperoleh URL baru", "storage-404", () =>
    B.storage.from("dokumen-internal").createSignedUrl(path, 60),
  );
  const pid = pengurusUji.at(-1);
  let p = (await admin.from("pengurus").select("*").eq("id", pid).single()).data;
  const saveP = (c, v) => c.rpc("simpan_pengurus_admin", { p_data: v });
  await harusDitolak("Kabid ditolak RPC kelola pengurus", "42501", () =>
    saveP(A, { ...p, versi: p.updated_at, nama: "Tidak boleh" }),
  );
  await harusDitolak("Sunting pengurus dengan versi lama ditolak", "P0021", () =>
    saveP(P, { ...p, versi: "2020-01-01T00:00:00Z" }),
  );
  await harusBoleh("BPH menonaktifkan pengurus melalui RPC", () =>
    saveP(P, { ...p, versi: p.updated_at, aktif: false }),
  );
  const akunJ = (
    await admin.from("profiles").select("aktif,role").eq("id", akun.anggotaJ.id).single()
  ).data;
  catat(
    "Menonaktifkan pengurus menonaktifkan akun dan menurunkan role",
    akunJ?.aktif === false && akunJ?.role === "anggota",
  );
  await harusDitolak("Pengurus nonaktif tidak dikirim ke anonim", "baris=0", () =>
    anon.from("pengurus").select("id").eq("id", pid),
  );
  await harusBoleh("BPH tetap melihat pengurus nonaktif untuk administrasi", () =>
    P.from("pengurus").select("id").eq("id", pid),
  );
  await harusDitolak("JWT lama akun nonaktif tidak menulis kegiatan", "42501", () =>
    akun.anggotaJ.client
      .from("kegiatan")
      .insert({ judul: "UJI lama", slug: slug("h20-nonaktif") })
      .select(),
  );
  p = (await admin.from("pengurus").select("*").eq("id", pid).single()).data;
  await harusBoleh("BPH mengaktifkan kembali data pengurus", () =>
    saveP(P, { ...p, versi: p.updated_at, aktif: true }),
  );
  catat(
    "Mengaktifkan pengurus tidak diam-diam mengaktifkan akun yang ditutup",
    (await admin.from("profiles").select("aktif").eq("id", akun.anggotaJ.id).single()).data
      ?.aktif === false,
  );
  await harusDitolak("Pengurus terkait akun tidak dihapus langsung", "23514", () =>
    P.from("pengurus").delete().eq("id", pid).select(),
  );
}

async function tesHari21() {
  console.log("\n⚙️ Pengaturan Hari 21");
  const P = akun.bph.client,
    A = akun.kabidA.client;
  await harusBoleh("BPH membaca pengaturan situs", () =>
    P.from("pengaturan").select("key").eq("key", "situs.tampilan"),
  );
  await harusBoleh("Publik membaca tampilan situs", () =>
    anon.from("pengaturan").select("key").eq("key", "situs.tampilan"),
  );
  await harusDitolak("BPH tidak melewati RPC dengan update langsung", "baris=0", () =>
    P.from("pengaturan").update({ value: "UJI" }).eq("key", "kontak.whatsapp").select(),
  );
  await harusDitolak("Anon tidak menyimpan pengaturan", "42501", () =>
    anon.rpc("simpan_pengaturan_situs", { p_data: {}, p_versi: {} }),
  );
  await harusDitolak("Kabid tidak menyimpan pengaturan via RPC", "42501", () =>
    A.rpc("simpan_pengaturan_situs", { p_data: {}, p_versi: {} }),
  );
  await harusDitolak("BPH tidak menyimpan payload/versi kosong", "P0001", () =>
    P.rpc("simpan_pengaturan_situs", { p_data: {}, p_versi: {} }),
  );
  await harusDitolak("Kabid tidak membaca antrean aset situs", "baris=0", () =>
    A.from("aset_situs_sampah").select(),
  );
  await harusDitolak("BPH tidak menyisipkan audit palsu", "42501", () =>
    P.from("audit_log").insert({ tabel: "pengaturan", aksi: "UPDATE" }).select(),
  );
}

const TAHAP = 3; // Naikkan jadi 7 setelah 7C dan 7F selesai.
const RPC_ANON_DISETUJUI = []; // Diisi di 7F dari matriks yang disetujui, bukan dari hasil tes.
const tertunda = [];
async function mulaiTahap(tahap, nama, aksi) {
  if (TAHAP >= tahap) return aksi();
  tertunda.push(nama);
  console.log(`  ⏭️ ${nama}: menunggu Tahap ${tahap}`);
}
/** Persiapan wajib berhasil. Kalau gagal, skenarionya tidak berarti apa-apa. */
async function siapkan(nama, kueri) {
  const { data, error } = await kueri;
  if (error || !data) throw new Error(`persiapan ${nama}: ${error?.message ?? "kosong"}`);
  return data;
}

/** Semua RPC aplikasi, dengan isian yang sah supaya yang menolak benar-benar pagar aksesnya. */
function panggilanRpc() {
  const acak = randomUUID();
  const album = { judul: "UJI", slug: slug("neg-rpc"), bidang_id: bidang.A, status: "draft" };
  const unggahan = {
    album_id: acak,
    hash_sumber: "9".repeat(64),
    jenis: "foto",
    mime: "image/webp",
    ukuran_bytes: 100,
    thumb_bytes: 50,
    lebar: 100,
    tinggi: 100,
  };
  const dokumen = { judul: "UJI", kategori: "lainnya", tahun: 2026, bidang_id: bidang.A };
  return [
    ["atur_izin_kontribusi", { p_profil: akun.anggotaA.id, p_izin: true }],
    ["atur_media_album", { p_data: { album_id: acak, aksi: "bersihkan" } }],
    ["reservasi_galeri", { p_data: unggahan }],
    ["selesaikan_galeri", { p_id: acak }],
    ["simpan_album_admin", { p_data: album }],
    ["simpan_berita_admin", { p_data: { ...album, pinned: false } }],
    ["simpan_dokumen_admin", { p_data: { ...dokumen, akses: "anggota", status: "draft" } }],
    ["simpan_pengaturan_situs", { p_data: {}, p_versi: {} }],
    ["simpan_pengurus_admin", { p_data: { nama: "UJI" } }],
    ["ubah_foto_saya", { p_foto_path: null, p_izin: false }],
    ["ubah_profil_saya", { p_nama: "UJI", p_email: "", p_hp: "" }],
    ["selesaikan_password_terverifikasi", { p_id: akun.anggotaA.id, p_sesi: acak, p_reset: "uji" }],
  ];
}
const TABEL = [
  "album",
  "arsip_sampah",
  "aset_situs_sampah",
  "audit_log",
  "berita",
  "bidang",
  "dokumen",
  "galeri_unggahan",
  "kegiatan",
  "media",
  "pengaturan",
  "pengurus",
  "periode",
  "profiles",
];

async function tesNegatif() {
  console.log("\n🚫 Dua belas skenario negatif");
  const G = akun.anggotaA.client; // kontributor bidang A
  const J = akun.anggotaJ.client; // anggota tanpa bidang
  const A = akun.kabidA.client;
  const idG = akun.anggotaA.id;
  const media = (c) => c.storage.from("media");
  const url = (bucket, path) => anon.storage.from(bucket).getPublicUrl(path).data.publicUrl;
  const masihAda = async (nama, bucket, path) => {
    const r = await fetch(url(bucket, path), { cache: "no-store" });
    catat(nama, r.ok, String(r.status));
  };
  await admin.from("profiles").update({ izin_kontribusi: true }).eq("id", idG);

  /** Berita kontributor lengkap dengan baris media dan berkas aslinya. */
  const beritaBersampul = async (status, { nama = status, unggah = true } = {}) => {
    const path = `berita/${idG}/${RUN}-${nama}.webp`;
    if (unggah) await siapkan(`berkas ${nama}`, unggahUji(G, "media", path, WEBP, "image/webp"));
    const m = await siapkan(
      `media ${status}`,
      admin
        .from("media")
        .insert({ bidang_id: bidang.A, jenis: "foto", storage_path: path, created_by: idG })
        .select()
        .single(),
    );
    const b = await siapkan(
      `berita ${status}`,
      admin
        .from("berita")
        .insert({
          judul: `UJI ${status}`,
          slug: slug(`neg-${nama.replaceAll("_", "-")}`),
          bidang_id: bidang.A,
          status,
          cover_id: m.id,
          created_by: idG,
        })
        .select()
        .single(),
    );
    return { path, m, b };
  };

  try {
    // 1. SEC-09
    const draf = await beritaBersampul("draft");
    const review = await beritaBersampul("review");
    const terbit = await beritaBersampul("terbit");
    const lihat = (id) => () => anon.from("media").select("id,storage_path").eq("id", id);
    await harusDitolak("[1] Anon tidak membaca sampul draf", "baris=0", lihat(draf.m.id));
    await harusDitolak("[1] Anon tidak membaca sampul review", "baris=0", lihat(review.m.id));
    await harusBoleh("[1] Anon tetap membaca sampul terbit", lihat(terbit.m.id));
    await admin.from("berita").update({ status: "draft" }).eq("id", terbit.b.id);
    await harusDitolak(
      "[1] Sampul hilang setelah beritanya ditarik",
      "baris=0",
      lihat(terbit.m.id),
    );
    await admin.from("berita").update({ status: "terbit" }).eq("id", terbit.b.id);

    // 2. SEC-10
    const pdf = `${slug("a")}/${RUN}-neg.pdf`;
    await siapkan("PDF publik", unggahUji(A, "dokumen-publik", pdf, PDF, "application/pdf"));
    await harusBoleh("[2] Pemilik tetap bisa mendaftar foldernya", () =>
      media(G).list(`berita/${idG}`),
    );
    await harusDitolak("[2] Anon tidak mendaftar isi media", "baris=0", () =>
      media(anon).list(`berita/${idG}`),
    );
    await harusDitolak("[2] Anon tidak mendaftar dokumen-publik", "baris=0", () =>
      anon.storage.from("dokumen-publik").list(slug("a")),
    );
    await masihAda("[2] Foto terbit tetap terbuka lewat alamat publik", "media", terbit.path);

    // 3. SEC-08
    await harusDitolak("[3] Kabid tidak mengatur akun tanpa bidang", "42501", () =>
      A.rpc("atur_izin_kontribusi", { p_profil: akun.anggotaJ.id, p_izin: true }),
    );

    // 4. SEC-08, draf yang pembuatnya kosong
    const album = await siapkan(
      "album yatim",
      admin
        .from("album")
        .insert({ judul: "UJI yatim", slug: slug("neg-yatim"), bidang_id: bidang.A })
        .select()
        .single(),
    );
    const dokumen = await siapkan(
      "dokumen yatim",
      admin
        .from("dokumen")
        .insert({ judul: "UJI yatim", kategori: "lainnya", tahun: 2026, bidang_id: bidang.A })
        .select()
        .single(),
    );
    catat("[4] Persiapan: pembuatnya memang kosong", !album.created_by && !dokumen.created_by);
    const unggahan = (pembuat, digit) => ({
      album_id: album.id,
      created_by: pembuat,
      hash_sumber: digit.repeat(64),
      jenis: "foto",
      mime: "image/webp",
      ukuran_bytes: 100,
      thumb_bytes: 50,
      lebar: 100,
      tinggi: 100,
      staging_path: `galeri/staging/${RUN}-${digit}.webp`,
      final_path: `galeri/${slug("a")}/${RUN}-${digit}.webp`,
      status: "siap",
    });
    const milikG = await siapkan(
      "unggahan kontributor",
      admin.from("galeri_unggahan").insert(unggahan(idG, "3")).select().single(),
    );
    await siapkan(
      "unggahan Kabid",
      admin.from("galeri_unggahan").insert(unggahan(akun.kabidA.id, "4")).select().single(),
    );
    const {
      staging_path: _s,
      final_path: _f,
      status: _st,
      created_by: _c,
      ...pesan
    } = unggahan(idG, "5");
    for (const [rpc, isi] of [
      ["simpan_album_admin", { p_data: { ...album, versi: album.updated_at, judul: "UJI ubah" } }],
      ["reservasi_galeri", { p_data: pesan }],
      ["selesaikan_galeri", { p_id: milikG.id }],
      [
        "atur_media_album",
        { p_data: { album_id: album.id, versi: album.updated_at, aksi: "bersihkan" } },
      ],
      [
        "simpan_dokumen_admin",
        { p_data: { ...dokumen, akses: "anggota", versi: dokumen.updated_at, judul: "UJI ubah" } },
      ],
    ])
      await harusDitolak(`[4] Kontributor ke draf yatim lewat ${rpc}`, "42501", () =>
        G.rpc(rpc, isi),
      );

    // 5. SEC-07
    const baris = (c) => c.from("media");
    await harusBoleh("[5] Kontributor masih boleh mengubah sampul drafnya", () =>
      baris(G).update({ caption: "UJI" }).eq("id", draf.m.id).select(),
    );
    await harusDitolak("[5] Kontributor tidak mengubah sampul terbit", "42501", () =>
      baris(G).update({ caption: "UJI tukar" }).eq("id", terbit.m.id).select(),
    );
    await harusDitolak("[5] Kontributor tidak menghapus sampul terbit", "42501", () =>
      baris(G).delete().eq("id", terbit.m.id).select(),
    );
    await harusDitolak("[5] Berkas sampul terbit tidak terhapus", "baris=0", () =>
      media(G).remove([terbit.path]),
    );
    await masihAda("[5] Berkasnya masih ada setelah dicoba dihapus", "media", terbit.path);
    await harusBoleh("[5] Kabid tetap boleh mengubah sampul terbit", () =>
      baris(A).update({ caption: "UJI Kabid" }).eq("id", terbit.m.id).select(),
    );

    await harusBoleh(
      "[CP 7B] Kabid bisa menyimpan kegiatan dengan sampul Storage yang baku",
      () =>
        A.from("kegiatan")
          .insert({
            judul: "Kegiatan Uji Bersampul",
            slug: slug("kegiatan-bersampul"),
            bidang_id: bidang.A,
            mulai: "2026-10-04T07:00:00+07:00",
            status: "review",
            cover_id: review.m.id,
          })
          .select("cover:media!kegiatan_cover_id_fkey(storage_path)")
          .single(),
      (d) => d?.cover?.storage_path === review.path,
    );

    const sampulThumb = await beritaBersampul("terbit", { nama: "khusus_thumb" });
    await harusDitolak("[CP 7B] Hapus sampul terbit bernama _thumb.webp", "baris=0", () =>
      media(G).remove([sampulThumb.path]),
    );
    await masihAda("[CP 7B] Sampul _thumb.webp masih tersedia", "media", sampulThumb.path);
    const turunan = terbit.path.replace(/\.webp$/, "_thumb.webp");
    await harusDitolak("[CP 7B] Padanan thumbnail dari sampul terbit terkunci", "storage-403", () =>
      unggahUji(G, "media", turunan, WEBP, "image/webp"),
    );
    for (const path of [
      `berita/${idG}/a.webp?v=1`,
      `x/../berita/${idG}/a.webp`,
      `berita//${idG}/a.webp`,
    ]) {
      await harusDitolak(`[CP 7B] Jalur tidak baku ditolak (${path})`, "23514", () =>
        baris(G).insert({ bidang_id: bidang.A, jenis: "foto", storage_path: path }).select(),
      );
    }
    for (const status of ["review", "terbit"]) {
      const { path } = await beritaBersampul(status, {
        nama: `${status}-belakangan`,
        unggah: false,
      });
      catat(
        `[CP 7B] INSERT storage.objects untuk sampul ${status} ditolak RLS (42501)`,
        sqlLokal(`
          begin;
          set local role authenticated;
          set local request.jwt.claim.sub = '${idG}';
          do $uji$
          begin
            insert into storage.objects (bucket_id, name) values ('media', '${path}');
            raise exception 'RLS harus menolak INSERT objek sampul';
          exception when insufficient_privilege then
            if sqlerrm not like '%row-level security%' then raise; end if;
          end;
          $uji$;
          select true;
          rollback;
        `) === "t",
      );
      await harusDitolak(
        `[CP 7B] Storage API menolak unggah susulan sampul ${status}`,
        "storage-403",
        () => unggahUji(G, "media", path, WEBP, "image/webp"),
      );
      await harusBoleh(`[CP 7B] BPH yang berhak terbit bisa melengkapi sampul ${status}`, () =>
        unggahUji(akun.bph.client, "media", path, WEBP, "image/webp"),
      );
    }

    // 6. HYG-15
    for (const [bucket, akhiran, isi, tipe] of [
      ["dokumen-publik", "pdf", PDF, "application/pdf"],
      ["dokumen-internal", "pdf", PDF, "application/pdf"],
      ["media", "webp", WEBP, "image/webp"],
    ])
      await harusDitolak(`[6] Kontributor tidak menulis ke ${bucket}/<bidang>`, "storage-403", () =>
        unggahUji(G, bucket, `${slug("a")}/${RUN}-g6.${akhiran}`, isi, tipe),
      );
    const publik = (c) => c.storage.from("dokumen-publik");
    await harusDitolak(
      "[6] Kontributor tidak menimpa PDF publik",
      ["storage-403", "storage-404"],
      () => publik(G).update(pdf, PDF, { contentType: "application/pdf" }),
    );
    await harusDitolak("[6] Kontributor tidak menghapus PDF publik", "baris=0", () =>
      publik(G).remove([pdf]),
    );
    await masihAda("[6] PDF publik masih ada", "dokumen-publik", pdf);

    // 7. HYG-18
    for (const [rpc, isi] of panggilanRpc())
      await harusDitolak(`[7] Anon tidak memanggil ${rpc}`, "42501", () => anon.rpc(rpc, isi));
    await harusBoleh(
      "[7] status_akses_akun untuk anon tetap masuk_ulang",
      () => anon.rpc("status_akses_akun"),
      (d) => d === "masuk_ulang",
    );

    // 8. Tabel internal
    for (const t of ["arsip_sampah", "aset_situs_sampah", "audit_log", "galeri_unggahan"]) {
      await harusDitolak(`[8] Anon tidak membaca ${t}`, ["baris=0", "42501"], () =>
        anon.from(t).select().limit(5),
      );
      if (t !== "galeri_unggahan")
        await harusDitolak(`[8] Anggota tidak membaca ${t}`, "baris=0", () =>
          J.from(t).select().limit(5),
        );
    }
    await harusBoleh("[8] Persiapan: ada unggahan milik Kabid", () =>
      admin.from("galeri_unggahan").select("id").eq("created_by", akun.kabidA.id),
    );
    await harusDitolak("[8] Anggota tidak membaca unggahan Kabid", "baris=0", () =>
      G.from("galeri_unggahan").select().eq("created_by", akun.kabidA.id),
    );

    // 9. Akun yang masih wajib ganti password
    await admin.from("profiles").update({ harus_ganti_password: true }).eq("id", akun.anggotaJ.id);
    await harusBoleh(
      "[9] Statusnya wajib_ganti",
      () => J.rpc("status_akses_akun"),
      (d) => d === "wajib_ganti",
    );
    for (const [rpc, isi] of panggilanRpc())
      await harusDitolak(`[9] Wajib ganti tidak memanggil ${rpc}`, "42501", () => J.rpc(rpc, isi));
    const hitung = async (c, t) =>
      (await c.from(t).select("*", { count: "exact", head: true })).count ?? 0;
    for (const t of TABEL) {
      const [punya, umum] = [await hitung(J, t), await hitung(anon, t)];
      const batas = t === "profiles" ? 1 : umum;
      catat(`[9] Wajib ganti membaca ${t} tidak lebih dari ${batas}`, punya <= batas, `${punya}`);
    }
    const s = slug("neg-wajib");
    for (const [t, isi] of [
      ["album", { judul: "UJI", slug: s }],
      ["berita", { judul: "UJI", slug: s }],
      ["dokumen", { judul: "UJI", kategori: "lainnya", tahun: 2026 }],
      ["kegiatan", { judul: "UJI", slug: s }],
      ["media", { jenis: "foto", storage_path: `berita/${akun.anggotaJ.id}/x.webp` }],
    ])
      await harusDitolak(`[9] Wajib ganti tidak menulis ${t}`, "42501", () =>
        J.from(t).insert(isi).select(),
      );

    // 10. HYG-14
    await mulaiTahap(7, "[10] Konten tidak lengkap", async () => {
      await harusDitolak("[10] Album terbit tanpa sampul", "23514", () =>
        A.from("album")
          .insert({ judul: "UJI", slug: slug("neg-10"), bidang_id: bidang.A, status: "terbit" })
          .select(),
      );
      await harusDitolak("[10] Dokumen terbit tanpa file", "23514", () =>
        A.from("dokumen")
          .insert({
            judul: "UJI",
            kategori: "lainnya",
            tahun: 2026,
            bidang_id: bidang.A,
            akses: "publik",
            status: "terbit",
          })
          .select(),
      );
    });

    // 11. HYG-19
    await mulaiTahap(7, "[11] Hapus akun", async () => {
      await buatAkun("hapus", "anggota", bidang.A);
      const idH = akun.hapus.id;
      const u = await siapkan(
        "unggahan akun hapus",
        admin
          .from("galeri_unggahan")
          .insert({ ...unggahan(idH, "6"), status: "selesai" })
          .select()
          .single(),
      );
      const m = await siapkan(
        "media akun hapus",
        admin
          .from("media")
          .insert({
            id: u.id,
            album_id: album.id,
            bidang_id: bidang.A,
            jenis: u.jenis,
            mime: u.mime,
            ukuran_bytes: u.ukuran_bytes,
            storage_path: `b2:${u.final_path}`,
            created_by: idH,
          })
          .select()
          .single(),
      );
      const r = await admin.auth.admin.deleteUser(idH);
      catat("[11] Akun terhapus", !r.error, r.error?.message);
      await harusBoleh(
        "[11] Pembuatnya jadi kosong, medianya tetap ada",
        () => admin.from("media").select("created_by").eq("id", m.id).single(),
        (d) => d?.created_by === null,
      );
      await harusBoleh("[11] Kabid tetap bisa menyunting media itu", () =>
        baris(A).update({ caption: "UJI" }).eq("id", m.id).select(),
      );
    });
  } finally {
    await admin.from("profiles").update({ izin_kontribusi: false }).eq("id", idG);
    await admin.from("profiles").update({ harus_ganti_password: false }).eq("id", akun.anggotaJ.id);
  }
  await tesKatalog();
}

// 12. Dibaca dari katalog, jadi tabel atau policy baru yang lupa dijaga langsung ketahuan.
async function tesKatalog() {
  const k = JSON.parse(
    sqlLokal(`
      with t as (
        select c.oid, c.relname, c.relrowsecurity from pg_class c
        where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p')
      ), p as (select * from pg_policies where schemaname in ('public', 'storage'))
      select json_build_object(
        'tabel', (select json_agg(relname order by relname) from t),
        'tanpa_rls', (select count(*) from t where not relrowsecurity),
        'tulis_bebas', (select count(*) from p where cmd <> 'SELECT' and permissive = 'PERMISSIVE'
          and 'true' in (coalesce(qual, ''), coalesce(with_check, ''))),
        'policy_public', (select count(*) from p where schemaname = 'public'),
        'policy_storage', (select count(*) from p where schemaname = 'storage'),
        'definer_tanpa_search_path', (select count(*) from pg_proc f
          where f.pronamespace = 'public'::regnamespace and f.prosecdef
            and not exists (select 1 from unnest(f.proconfig) x where x like 'search_path=%')),
        'anon_bisa_tulis', (select count(*) from t where has_table_privilege('anon', oid, 'INSERT')
          or has_table_privilege('anon', oid, 'UPDATE') or has_table_privilege('anon', oid, 'DELETE')
          or has_table_privilege('anon', oid, 'TRUNCATE')),
        'rpc_anon', (select coalesce(json_agg(f.proname order by f.proname), '[]') from pg_proc f
          where f.pronamespace = 'public'::regnamespace and f.prorettype <> 'trigger'::regtype
            and has_function_privilege('anon', f.oid, 'EXECUTE')));
    `),
  );
  const sama = (nama, nyata, harap) =>
    catat(`[12] ${nama}`, String(nyata) === String(harap), `${nyata}, harusnya ${harap}`);
  sama("Daftar tabel public", k.tabel, TABEL);
  sama("Tabel tanpa RLS", k.tanpa_rls, 0);
  sama("Policy tulis yang selalu true", k.tulis_bebas, 0);
  sama("Policy public", k.policy_public, 42);
  sama("Policy storage", k.policy_storage, 22);
  sama("SECURITY DEFINER tanpa search_path", k.definer_tanpa_search_path, 0);
  await mulaiTahap(7, "[12] Hak akses anon", async () => {
    sama("Tabel yang bisa ditulis anon", k.anon_bisa_tulis, 0);
    sama("Fungsi yang bisa dipanggil anon", k.rpc_anon, RPC_ANON_DISETUJUI);
  });
}

// ---------------------------------------------------------------- jalankan
let gagalTeknis = null;
async function tesPasswordAwal() {
  console.log("\n🔑 Masa berlaku password awal");
  await buatAkun("awal", "anggota", bidang.A);
  const { id, client } = akun.awal;
  const ubah = (isi) => admin.from("profiles").update(isi).eq("id", id).select("id");
  const status = () => client.rpc("status_akses_akun");

  await harusBoleh("Profil ditandai wajib ganti", () => ubah({ harus_ganti_password: true }));
  await harusBoleh("Password awal yang masih berlaku", status, (d) => d === "wajib_ganti");
  await harusBoleh("Masa password awal uji dapat dimundurkan", () =>
    ubah({ password_awal_sampai: new Date(Date.now() - 60_000).toISOString() }),
  );
  await harusBoleh("Password awal yang sudah lewat", status, (d) => d === "masuk_ulang");
  const percobaan = await client
    .from("profiles")
    .update({ password_awal_sampai: "2099-01-01" })
    .eq("id", id)
    .select();
  catat(
    "Akun tidak memperpanjang masa passwordnya sendiri",
    !percobaan.error && percobaan.data.length === 0,
  );

  await harusBoleh("Masa uji dipulihkan sebelum reset", () =>
    ubah({ password_awal_sampai: new Date(Date.now() + 3_600_000).toISOString() }),
  );
  await harusBoleh("Sesi masih sah tepat sebelum reset", status, (d) => d === "wajib_ganti");
  const password = passwordSementara();
  const reset = await admin.auth.admin.updateUserById(id, dataResetPassword(password));
  catat("Auth menerima reset password sementara", !reset.error);
  await harusBoleh(
    "Reset memberi masa baru",
    () => admin.from("profiles").select("harus_ganti_password,password_awal_sampai").eq("id", id),
    ([profil]) =>
      profil.harus_ganti_password &&
      Date.parse(profil.password_awal_sampai) > Date.now() + 518_400_000,
  );
  await harusBoleh("Sesi sebelum reset sudah mati", status, (d) => d === "masuk_ulang");

  const baru = createClient(URL, PUBLISHABLE, opts);
  const login = await baru.auth.signInWithPassword({
    email: `uji-awal-${RUN}@example.com`,
    password,
  });
  catat("Akun masuk dengan password hasil reset", !login.error);
  await harusBoleh(
    "Sesi baru wajib mengganti password",
    () => baru.rpc("status_akses_akun"),
    (d) => d === "wajib_ganti",
  );
}

async function tesKuotaFolderStorage() {
  console.log("\nKuota byte dan jumlah file Storage");
  const { id, client } = akun.anggotaA;
  await siapkan(
    "aktifkan kontributor kuota",
    admin.from("profiles").update({ izin_kontribusi: true }).eq("id", id).select("id").single(),
  );
  try {
    for (const [folder, bucket, ekstensi, tipe, isi, ambangMiB, fileAwal] of [
      ["berita", "media", "webp", "image/webp", WEBP, 90, 9],
      ["arsip", "dokumen-internal", "pdf", "application/pdf", PDF, 80, 4],
    ]) {
      const awalan = `${folder}/${id}/`;
      const filter = `bucket_id = '${bucket}' and starts_with(name, '${awalan}')`;
      const unggah = () =>
        unggahUji(client, bucket, `${awalan}${randomUUID()}.${ekstensi}`, isi, tipe);
      const byteAwal = Number(
        sqlLokal(`
        select coalesce(sum((metadata->>'size')::bigint), 0) from storage.objects where ${filter}
      `),
      );
      const sampel = [];
      for (let n = 0; n < fileAwal; n++) {
        const file = await siapkan(`unggah ${folder} di dalam kuota`, unggah());
        sampel.push(file.path);
      }
      catat(
        `[CP 7B] ${fileAwal} unggahan ${folder} di dalam kuota berhasil`,
        sampel.length === fileAwal,
      );

      // Besarkan metadata fixture lokal saja agar uji tidak menyalin berkas puluhan MiB.
      const byteTambahan = ambangMiB * 1024 * 1024 - byteAwal;
      const perFile = Math.floor(byteTambahan / fileAwal);
      const sisa = byteTambahan % fileAwal;
      const daftar = sampel.map((path) => `'${path}'`).join(", ");
      sqlLokal(`
        update storage.objects set metadata = jsonb_set(metadata, '{size}', to_jsonb(
          ${perFile} + case when name = '${sampel[0]}' then ${sisa} else 0 end
        )) where ${filter} and name in (${daftar})
      `);

      const paralel = await Promise.all([unggah(), unggah()]);
      const berhasil = paralel.filter(({ data, error }) => data && !error).length;
      const ditolak = paralel.filter((hasil) => cocokPenolakan(hasil, "storage-403").lolos).length;
      catat(
        `[CP 7B] ${folder} di ambang byte: dua unggahan paralel, tepat satu diterima`,
        berhasil === 1 && ditolak === 1,
        `diterima ${berhasil}, ditolak karena akses/kuota ${ditolak}`,
      );
      const total = Number(
        sqlLokal(`
        select sum((metadata->>'size')::bigint) from storage.objects where ${filter}
      `),
      );
      catat(
        `[CP 7B] Total ${folder} tetap di bawah 100 MiB`,
        total === ambangMiB * 1024 * 1024 + isi.length,
      );
      await harusDitolak(
        `[CP 7B] ${folder} di atas ambang byte menolak unggahan berikutnya`,
        "storage-403",
        unggah,
      );

      if (folder === "arsip") {
        sqlLokal(`
          update storage.objects set metadata = jsonb_set(metadata, '{size}', to_jsonb(${isi.length}))
          where ${filter} and name in (${daftar})
        `);
        const jumlah = Number(sqlLokal(`select count(*) from storage.objects where ${filter}`));
        for (let n = jumlah; n < 12; n++)
          await siapkan("unggah arsip di dalam batas jumlah", unggah());
        const sesudah = Number(sqlLokal(`select count(*) from storage.objects where ${filter}`));
        catat("[CP 7B] Folder arsip menerima tepat 12 file kecil", sesudah === 12);
        await harusDitolak("[CP 7B] Folder arsip menolak file ke-13", "storage-403", unggah);
      }
    }
  } finally {
    await siapkan(
      "pulihkan izin kontributor kuota",
      admin.from("profiles").update({ izin_kontribusi: false }).eq("id", id).select("id").single(),
    );
  }
}

const kontrolMigrasi = sqlLokal(
  "select to_regprocedure('public.jaga_versi_media()') is not null and " +
    "to_regprocedure('public.berkas_terkunci(text)') is not null and " +
    "to_regprocedure('katar_storage.folder_masih_muat(text,text,uuid)') is not null",
);
if (kontrolMigrasi !== "t")
  throw new Error("Pasang migrasi sampai CP 7B pada database lokal sebelum tes.");

try {
  console.log(`🧪 Tes CRUD & hak akses (run ${RUN})`);
  await setup();
  await tesBerita();
  await tesDokumen();
  await tesAlbumMedia();
  await tesKegiatan();
  await tesAkunDanAudit();
  await tesStorage();
  await tesNegatif();
  await tesAnggota();
  await tesJabatan();
  await tesGaleriB2();
  await tesHari20();
  await tesHari21();
  await tesKuotaFolderStorage();
  await tesPasswordAwal();
} catch (e) {
  gagalTeknis = e;
} finally {
  await bersihkan();
}

const lolos = hasil.filter((h) => h.lolos).length;
console.log(`\n${lolos}/${hasil.length} tes lolos · data & akun uji sudah dihapus`);
if (tertunda.length) console.log(`\n${tertunda.length} pemeriksaan menunggu Tahap 7`);
if (gagalTeknis) console.error("✖ Tes berhenti:", gagalTeknis.message);
process.exit(gagalTeknis || lolos !== hasil.length ? 1 : 0);
