/**
 * Akses konten publik (kegiatan, berita, album, dokumen, pengaturan) dari Supabase.
 * Dipakai di loader route → data diambil saat render di server (SSR).
 * Yang terlihat ditentukan RLS: pengunjung hanya mendapat konten berstatus terbit.
 */
import { supabase } from "@/integrations/supabase/client";
import type {
  Album,
  AlbumDetail,
  Berita,
  BeritaDetail,
  Kegiatan,
  KegiatanDetail,
  Pengaturan,
  Pengumuman,
  SampulKonten,
} from "@/domains/konten/types";
import type { Dokumen, DokumenKategori } from "@/domains/dokumen/types";
import { urlPublik } from "@/services/media-publik";
import { tampilanForm, urlAman } from "@/lib/pengaturan-admin";

import type { FilterArsip, FilterBerita, FilterGaleri, FilterKegiatan } from "@/lib/filter-publik";
import type { Database } from "@/integrations/supabase/types";
import { formatTanggal, pilihKegiatanTerdekat } from "@/lib/konten-publik";
export { formatTanggal, pilihKegiatanTerdekat, linkWhatsApp } from "@/lib/konten-publik";

const TZ = "Asia/Jakarta";

function gagal(label: string, error: { message: string } | null): never {
  throw new Error(`Gagal memuat ${label}: ${error?.message ?? "data kosong"}`);
}

/** "Sab, 10 Okt 2026 · 19.30 WIB" */
function formatJadwal(iso: string) {
  const d = new Date(iso);
  const tgl = d.toLocaleDateString("id-ID", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: TZ,
  });
  const jam = d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", timeZone: TZ });
  return `${tgl} · ${jam} WIB`;
}

function formatUkuran(bytes: number | null) {
  if (bytes == null) return null;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// ------------------------------------------------------------------ kegiatan

const UKURAN_HALAMAN = 24;
const UKURAN_BACA_BANYAK = 500;
const OFFSET_MAKSIMUM = 2_147_483_647 - UKURAN_HALAMAN;

function rentangHalaman(halaman = 1) {
  const awal = (halaman - 1) * UKURAN_HALAMAN;
  return awal > OFFSET_MAKSIMUM ? null : ([awal, awal + UKURAN_HALAMAN] as const);
}

function hasilHalaman<T>(data: T[]) {
  return { items: data.slice(0, UKURAN_HALAMAN), adaBerikut: data.length > UKURAN_HALAMAN };
}

function relasiBidang(bidang?: string) {
  return bidang && bidang !== "umum" ? "bidang!inner(slug)" : "bidang(slug)";
}

function polaIlike(teks: string) {
  return "%" + teks.replace(/[\\%_]/g, "\\$&") + "%";
}

type BarisKegiatan = Pick<
  Database["public"]["Tables"]["kegiatan"]["Row"],
  "id" | "slug" | "judul" | "ringkasan" | "mulai" | "rutin" | "lokasi" | "tahap"
> & { bidang: { slug: string } | null };

function dariKegiatan(k: BarisKegiatan): Kegiatan {
  return {
    id: k.id,
    slug: k.slug,
    judul: k.judul,
    ringkasan: k.ringkasan ?? "",
    jadwal: k.mulai ? formatJadwal(k.mulai) : k.rutin,
    mulai: k.mulai,
    rutin: Boolean(k.rutin),
    lokasi: k.lokasi,
    bidang: k.bidang?.slug ?? null,
    tahap: k.tahap,
  };
}

function kueriKegiatan(bidang?: string) {
  return supabase
    .from("kegiatan")
    .select(`id, slug, judul, ringkasan, mulai, rutin, lokasi, tahap, ${relasiBidang(bidang)}`)
    .eq("status", "terbit");
}

export async function ambilKegiatan(filter: FilterKegiatan = {}) {
  const rentang = rentangHalaman(filter.halaman);
  if (!rentang) return hasilHalaman<Kegiatan>([]);
  const q = kueriKegiatan(filter.bidang);
  if (filter.bidang === "umum") q.is("bidang_id", null);
  else if (filter.bidang) q.eq("bidang.slug", filter.bidang);
  if (filter.status) q.eq("tahap", filter.status);
  if (filter.q) q.ilike("judul", polaIlike(filter.q));
  const { data, error } = await q
    .order("mulai", { ascending: false, nullsFirst: false })
    .order("id")
    .range(...rentang);
  if (error || !data) gagal("kegiatan", error);
  return hasilHalaman(data.map(dariKegiatan));
}

export async function ambilKegiatanBidang(slug: string) {
  const kegiatan: Kegiatan[] = [];
  for (let awal = 0; ; awal += UKURAN_BACA_BANYAK) {
    const { data, error } = await kueriKegiatan(slug)
      .eq("bidang.slug", slug)
      .order("mulai", { ascending: false, nullsFirst: false })
      .order("id")
      .range(awal, awal + UKURAN_BACA_BANYAK - 1);
    if (error || !data) gagal("kegiatan bidang", error);
    kegiatan.push(...data.map(dariKegiatan));
    if (data.length < UKURAN_BACA_BANYAK) return kegiatan;
  }
}

async function ambilKegiatanRutin(jumlah: number, aktifSaja: boolean) {
  const rutin: Kegiatan[] = [];
  const ukuran = Math.min(jumlah, UKURAN_BACA_BANYAK);
  for (let awal = 0; ; awal += ukuran) {
    const q = kueriKegiatan().neq("rutin", "");
    if (aktifSaja) q.not("tahap", "in", "(selesai,batal)");
    const { data, error } = await q
      .order("mulai", { ascending: false, nullsFirst: false })
      .order("id")
      .range(awal, awal + ukuran - 1);
    if (error || !data) gagal("kegiatan rutin", error);
    rutin.push(...data.map(dariKegiatan));
    if (data.length < ukuran || rutin.length >= jumlah) return rutin;
  }
}

export async function ambilAgendaRingkas(untukAdmin = false) {
  const jumlah = untukAdmin ? 4 : 3;
  const sekarang = new Date();
  const qMendatang = kueriKegiatan().gte("mulai", sekarang.toISOString()).neq("tahap", "batal");
  if (untukAdmin) qMendatang.neq("tahap", "selesai");
  const [{ data, error }, rutin] = await Promise.all([
    qMendatang.order("mulai").order("id").limit(jumlah),
    ambilKegiatanRutin(untukAdmin ? jumlah : Infinity, untukAdmin),
  ]);
  if (error || !data) gagal("agenda mendatang", error);
  const pilihan = pilihKegiatanTerdekat([...data.map(dariKegiatan), ...rutin], jumlah, sekarang);
  if (pilihan.items.length > 0 && pilihan.judul === "akan-datang") return { pilihan, rutin };

  const qTerakhir = kueriKegiatan().not("mulai", "is", null);
  if (untukAdmin) qTerakhir.not("tahap", "in", "(selesai,batal)");
  const cadangan = await qTerakhir.order("mulai", { ascending: false }).order("id").limit(jumlah);
  if (cadangan.error || !cadangan.data) gagal("agenda terakhir", cadangan.error);
  return { pilihan: { judul: "terakhir" as const, items: cadangan.data.map(dariKegiatan) }, rutin };
}

export async function hitungKegiatanPublik() {
  const { count, error } = await supabase
    .from("kegiatan")
    .select("id", { count: "exact", head: true })
    .eq("status", "terbit");
  if (error || count === null) gagal("jumlah kegiatan", error);
  return count;
}

// ------------------------------------------------------------------ berita

function sampulFoto(
  cover: { jenis: string; storage_path: string | null; caption: string | null } | null,
): SampulKonten | null {
  if (cover?.jenis !== "foto" || !cover.storage_path) return null;
  const url = urlPublik("media", cover.storage_path);
  // B2 disajikan melalui gateway origin yang sama; path harus cocok dengan pola gateway.
  const gateway = /^\/media\/galeri\/(?!staging\/)[a-z0-9-]+\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.webp$/;
  return url && (/^https?:\/\//i.test(url) || gateway.test(url))
    ? { url, caption: cover.caption }
    : null;
}

/** Filter terbit tetap eksplisit walaupun yang membuka sedang login sebagai admin. */
export async function ambilKegiatanSlug(slug: string): Promise<KegiatanDetail | null> {
  if (slug.length > 120 || !/^[a-z0-9-]+$/.test(slug)) return null;
  const { data: k, error } = await supabase
    .from("kegiatan")
    .select(
      "id, slug, judul, is_dummy, ringkasan, isi, mulai, selesai, rutin, lokasi, tahap, bidang(slug, nama_singkat), cover:media!kegiatan_cover_id_fkey(jenis, storage_path, caption)",
    )
    .eq("slug", slug)
    .eq("status", "terbit")
    .maybeSingle();
  if (error) gagal("detail kegiatan", error);
  if (!k) return null;
  return {
    id: k.id,
    slug: k.slug,
    judul: k.judul,
    ringkasan: k.ringkasan ?? "",
    isi: k.isi,
    mulai: k.mulai,
    selesai: k.selesai,
    jadwal: k.mulai ? formatJadwal(k.mulai) : k.rutin,
    rutin: Boolean(k.rutin),
    lokasi: k.lokasi,
    tahap: k.tahap,
    bidang: k.bidang?.slug ?? null,
    namaBidang: k.bidang?.nama_singkat ?? null,
    sampul: sampulFoto(k.cover),
    isDummy: Boolean(k.is_dummy),
  };
}

export async function ambilBeritaSlug(slug: string): Promise<BeritaDetail | null> {
  if (slug.length > 120 || !/^[a-z0-9-]+$/.test(slug)) return null;
  const { data: b, error } = await supabase
    .from("berita")
    .select(
      "id, slug, judul, is_dummy, ringkasan, isi, pinned, terbit_at, bidang(slug, nama_singkat), cover:media!berita_cover_id_fkey(jenis, storage_path, caption)",
    )
    .eq("slug", slug)
    .eq("status", "terbit")
    .maybeSingle();
  if (error) gagal("detail berita", error);
  if (!b) return null;
  return {
    id: b.id,
    slug: b.slug,
    judul: b.judul,
    ringkasan: b.ringkasan ?? "",
    isi: b.isi,
    bidang: b.bidang?.slug ?? null,
    namaBidang: b.bidang?.nama_singkat ?? null,
    tanggal: formatTanggal(b.terbit_at),
    terbitAt: b.terbit_at,
    pinned: b.pinned,
    sampul: sampulFoto(b.cover),
    isDummy: Boolean(b.is_dummy),
  };
}

/**
 * Berita terbit untuk publik. `semuaStatus` dipakai halaman admin: draft & review ikut,
 * sebatas yang diizinkan RLS untuk akun yang login (bidangnya sendiri / semua untuk BPH).
 */
function kueriBerita(bidang?: string, semuaStatus = false) {
  const q = supabase
    .from("berita")
    .select(
      `id, slug, judul, ringkasan, pinned, status, terbit_at, created_at, ${relasiBidang(bidang)}, cover:media!berita_cover_id_fkey(jenis, storage_path, caption)`,
    );
  if (!semuaStatus) q.eq("status", "terbit");
  if (bidang === "umum") q.is("bidang_id", null);
  else if (bidang) q.eq("bidang.slug", bidang);
  return q
    .order("pinned", { ascending: false })
    .order("terbit_at", { ascending: false, nullsFirst: true })
    .order("created_at", { ascending: false })
    .order("id");
}

async function bacaBerita(kueri: ReturnType<typeof kueriBerita>): Promise<Berita[]> {
  const { data, error } = await kueri;
  if (error || !data) gagal("berita", error);
  return data.map((b) => ({
    id: b.id,
    slug: b.slug,
    judul: b.judul,
    ringkasan: b.ringkasan ?? "",
    bidang: b.bidang?.slug ?? null,
    tanggal: formatTanggal(b.terbit_at),
    terbitAt: b.terbit_at,
    pinned: b.pinned,
    sampul: sampulFoto(b.cover),
    status: b.status,
  }));
}

export async function ambilBerita(filter: FilterBerita & { semuaStatus?: boolean } = {}) {
  const rentang = rentangHalaman(filter.halaman);
  if (!rentang) return hasilHalaman<Berita>([]);
  return hasilHalaman(
    await bacaBerita(kueriBerita(filter.bidang, filter.semuaStatus).range(...rentang)),
  );
}

export function ambilBeritaBeranda() {
  return bacaBerita(kueriBerita().limit(5));
}

// ------------------------------------------------------------------ album

function kueriAlbum(bidang?: string, khususBeranda = false) {
  const cover = khususBeranda ? "media!album_cover_id_fkey!inner" : "media!album_cover_id_fkey";
  const q = supabase
    .from("album")
    .select(
      `id, slug, judul, tanggal, ${relasiBidang(bidang)}, media!media_album_id_fkey(count), cover:${cover}(jenis, storage_path, caption)`,
    )
    .eq("status", "terbit")
    .order("tanggal", { ascending: false, nullsFirst: false })
    .order("id");
  if (bidang === "umum") q.is("bidang_id", null);
  else if (bidang) q.eq("bidang.slug", bidang);
  return q;
}

async function bacaAlbum(kueri: ReturnType<typeof kueriAlbum>): Promise<Album[]> {
  const { data, error } = await kueri;
  if (error || !data) gagal("album", error);
  return data.map((a) => ({
    id: a.id,
    slug: a.slug,
    judul: a.judul,
    bidang: a.bidang?.slug ?? null,
    tanggal: formatTanggal(a.tanggal),
    tahun: a.tanggal ? Number(a.tanggal.slice(0, 4)) : null,
    jumlahMedia: a.media[0]?.count ?? 0,
    sampul: sampulFoto(a.cover),
  }));
}

export async function ambilAlbum(filter: FilterGaleri = {}) {
  const rentang = rentangHalaman(filter.halaman);
  if (!rentang) return hasilHalaman<Album>([]);
  const q = kueriAlbum(filter.bidang);
  if (filter.tahun) {
    q.gte("tanggal", filter.tahun + "-01-01").lt("tanggal", filter.tahun + 1 + "-01-01");
  }
  return hasilHalaman(await bacaAlbum(q.range(...rentang)));
}

export async function ambilAlbumBeranda() {
  const tersedia: Album[] = [];
  const jumlah = 6;
  for (let awal = 0; ; awal += jumlah) {
    const album = await bacaAlbum(
      kueriAlbum(undefined, true)
        .eq("cover.jenis", "foto")
        .not("cover.storage_path", "is", null)
        .range(awal, awal + jumlah - 1),
    );
    tersedia.push(...album.filter((a) => a.sampul && a.jumlahMedia > 0));
    if (tersedia.length >= jumlah || album.length < jumlah) return tersedia.slice(0, jumlah);
  }
}

/** Tetap hanya terbit walaupun pengunjung sedang login sebagai admin. */
export async function ambilAlbumSlug(slug: string): Promise<AlbumDetail | null> {
  if (slug.length > 120 || !/^[a-z0-9-]+$/.test(slug)) return null;
  const { data: a, error } = await supabase
    .from("album")
    .select(
      "id, slug, judul, is_dummy, deskripsi, tanggal, gdrive_url, bidang(slug, nama_singkat), cover:media!album_cover_id_fkey(jenis, storage_path, caption), media:media!media_album_id_fkey(id, jenis, storage_path, embed_url, caption, lebar, tinggi, mime, urutan)",
    )
    .eq("slug", slug)
    .eq("status", "terbit")
    .order("urutan", { referencedTable: "media", ascending: true })
    .order("id", { referencedTable: "media", ascending: true })
    .maybeSingle();
  if (error) gagal("isi album", error);
  if (!a) return null;
  return {
    id: a.id,
    slug: a.slug,
    judul: a.judul,
    deskripsi: a.deskripsi,
    bidang: a.bidang?.slug ?? null,
    namaBidang: a.bidang?.nama_singkat ?? null,
    tanggal: formatTanggal(a.tanggal),
    tahun: a.tanggal ? Number(a.tanggal.slice(0, 4)) : null,
    jumlahMedia: a.media.length,
    gdriveUrl: a.gdrive_url ?? null,
    isDummy: Boolean(a.is_dummy),
    sampul: sampulFoto(a.cover),
    media: a.media.map((m) => ({
      id: m.id,
      jenis: m.jenis,
      url: m.jenis === "embed" ? m.embed_url : urlPublik("media", m.storage_path),
      caption: m.caption,
      lebar: m.lebar,
      tinggi: m.tinggi,
      mime: m.mime,
    })),
  };
}

// ------------------------------------------------------------------ dokumen

async function bacaHalamanDokumen(filter: FilterArsip, hanyaPublik: boolean) {
  const rentang = rentangHalaman(filter.halaman);
  if (!rentang) return hasilHalaman<Dokumen>([]);
  const q = supabase
    .from("dokumen")
    .select(
      `id, judul, kategori, tahun, tanggal, akses, storage_path, ukuran_bytes, ${relasiBidang(filter.bidang)}`,
    )
    .eq("status", "terbit");
  if (hanyaPublik) q.eq("akses", "publik");
  if (filter.bidang === "umum") q.is("bidang_id", null);
  else if (filter.bidang) q.eq("bidang.slug", filter.bidang);
  if (filter.tahun) q.eq("tahun", filter.tahun);
  if (filter.kategori) q.eq("kategori", filter.kategori);
  if (filter.q) q.ilike("judul", polaIlike(filter.q));
  const { data, error } = await q
    .order("tahun", { ascending: false })
    .order("tanggal", { ascending: false, nullsFirst: false })
    .order("id")
    .range(...rentang);
  if (error || !data) gagal("arsip", error);
  return hasilHalaman(
    data.map(
      (d): Dokumen => ({
        id: d.id,
        judul: d.judul,
        kategori: d.kategori as DokumenKategori,
        tahun: d.tahun,
        tanggal: formatTanggal(d.tanggal),
        akses: d.akses,
        ukuran: formatUkuran(d.ukuran_bytes),
        bidang: d.bidang?.slug ?? null,
        storagePath: d.storage_path,
        // Dokumen internal harus menggunakan aksi unduh bersesi.
        url:
          d.akses === "publik"
            ? d.storage_path?.startsWith("privat:")
              ? `/berkas/dokumen/${d.id}`
              : urlPublik("dokumen-publik", d.storage_path)
            : null,
      }),
    ),
  );
}

export function ambilDokumenPublik(filter: FilterArsip = {}) {
  return bacaHalamanDokumen(filter, true);
}

/** Hanya dipanggil di browser bersesi; JWT pemanggil dan RLS membatasi baris sebelum diterima UI. */
export function ambilDokumenArsip(filter: FilterArsip = {}) {
  return bacaHalamanDokumen(filter, false);
}

// ------------------------------------------------------------------ pengaturan

const teks = (v: unknown) => (typeof v === "string" && v.trim() !== "" ? v.trim() : null);

export async function ambilPengaturan(): Promise<Pengaturan> {
  const { data, error } = await supabase.from("pengaturan").select("key, value").eq("publik", true);
  if (error || !data) gagal("pengaturan", error);
  const v = Object.fromEntries(data.map((r) => [r.key, r.value]));
  const tampilan = tampilanForm.safeParse(v["situs.tampilan"]);
  const wa = teks(v["kontak.whatsapp"])?.replace(/[^0-9]/g, "") || null;
  return {
    tagline: tampilan.success ? tampilan.data.tagline : "",
    logoPath: tampilan.success ? tampilan.data.logo : "",
    fotoBeranda: tampilan.success ? tampilan.data.foto : [],
    namaOrganisasi: teks(v["organisasi.nama"]) ?? "Karang Taruna RW 03 Cipedak",
    wilayah: teks(v["organisasi.wilayah"]),
    jumlahRt: typeof v["organisasi.jumlah_rt"] === "number" ? v["organisasi.jumlah_rt"] : null,
    whatsapp: wa,
    email: teks(v["kontak.email"]),
    alamat: teks(v["kontak.alamat"]),
    mapsUrl: urlAman(teks(v["kontak.maps_url"]) ?? "") ? teks(v["kontak.maps_url"]) : null,
    instagram: urlAman(teks(v["sosmed.instagram"]) ?? "") ? teks(v["sosmed.instagram"]) : null,
    tiktok: urlAman(teks(v["sosmed.tiktok"]) ?? "") ? teks(v["sosmed.tiktok"]) : null,
    youtube: urlAman(teks(v["sosmed.youtube"]) ?? "") ? teks(v["sosmed.youtube"]) : null,
    pengumuman: bacaPengumuman(v["pengumuman"]),
  };
}

/** Tanggal hari ini di WIB, format YYYY-MM-DD (sama untuk server & browser). */
export const hariIniWib = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());

function bacaPengumuman(v: unknown): Pengumuman | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const isi = teks(o.teks);
  if (!isi) return null;
  const sampai =
    typeof o.sampai === "string" && /^\d{4}-\d{2}-\d{2}$/.test(o.sampai) ? o.sampai : null;
  if (sampai && sampai < hariIniWib()) return null;
  const tautan = teks(o.tautan);
  const aman = tautan && (/^\/(?!\/)[^\\\s]*$/.test(tautan) || urlAman(tautan));
  return { teks: isi, tautan: aman ? tautan : null, sampai };
}
