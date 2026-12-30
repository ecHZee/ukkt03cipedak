/**
 * Penyimpanan file (Supabase Storage). Semua upload lewat file ini supaya kelak mudah
 * dipindah ke penyedia lain (mis. Cloudflare R2) tanpa mengubah halaman.
 *
 * Bucket: media (publik) · dokumen-publik (publik) · dokumen-internal (privat, signed URL).
 * Path: <folder>/<id>.<ext>; folder = slug bidang, "umum", atau "bph" (internal BPH).
 * Hak tulis per folder ditegakkan kebijakan storage di database.
 */
import { supabase } from "@/integrations/supabase/client";
import { kanvasWebp } from "@/lib/kanvas-webp";
import { bersihkanVideoLokasi } from "@/lib/metadata-lokasi";

export const BATAS = {
  fotoSisiTerpanjang: 1920,
  thumbSisiTerpanjang: 480,
  kualitasWebp: 0.8,
  videoMaksByte: 50 * 1024 * 1024,
  dokumenMaksByte: 20 * 1024 * 1024,
} as const;

const idAcak = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36);

// ------------------------------------------------------------------ kompresi foto

export type FotoTerkompres = {
  utama: Blob;
  thumb: Blob;
  lebar: number;
  tinggi: number;
};

async function keWebp(bitmap: ImageBitmap, sisiMaks: number, kualitas: number) {
  const skala = Math.min(1, sisiMaks / Math.max(bitmap.width, bitmap.height));
  const lebar = Math.round(bitmap.width * skala);
  const tinggi = Math.round(bitmap.height * skala);
  const canvas = document.createElement("canvas");
  canvas.width = lebar;
  canvas.height = tinggi;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Browser tidak mendukung pemrosesan gambar");
  ctx.drawImage(bitmap, 0, 0, lebar, tinggi);
  const blob = await kanvasWebp(ctx, kualitas);
  return { blob, lebar, tinggi };
}

/** Foto dari HP (bisa 5–10 MB) → WebP 1920 px (±200–400 KB) + thumbnail 480 px. Berjalan di browser. */
export async function kompresFoto(file: Blob): Promise<FotoTerkompres> {
  // imageOrientation: foto HP yang diputar (EXIF) tetap tegak
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    const utama = await keWebp(bitmap, BATAS.fotoSisiTerpanjang, BATAS.kualitasWebp);
    const thumb = await keWebp(bitmap, BATAS.thumbSisiTerpanjang, 0.75);
    return { utama: utama.blob, thumb: thumb.blob, lebar: utama.lebar, tinggi: utama.tinggi };
  } finally {
    bitmap.close();
  }
}

// ------------------------------------------------------------------ unggah

async function unggah(
  bucket: string,
  path: string,
  isi: Blob,
  contentType: string,
  cacheControl = "31536000",
) {
  const { error } = await supabase.storage
    .from(bucket)
    .upload(path, isi, { contentType, cacheControl, upsert: false });
  if (error) {
    if (/row-level security|unauthorized|403/i.test(error.message)) {
      throw new Error(
        "Unggahan ditolak. Kamu tidak punya izin ke folder ini, atau jatah file-mu sudah penuh.",
      );
    }
    throw new Error(`Gagal mengunggah: ${error.message}`);
  }
  return path;
}

export type HasilFoto = {
  path: string;
  thumbPath: string;
  lebar: number;
  tinggi: number;
  ukuranByte: number;
};

export async function unggahFoto(file: File, folder: string): Promise<HasilFoto> {
  if (!file.type.startsWith("image/")) throw new Error("File bukan gambar.");
  const f = await kompresFoto(file);
  const id = idAcak();
  const path = `${folder}/${id}.webp`;
  const thumbPath = `${folder}/${id}_thumb.webp`;
  await unggah("media", path, f.utama, "image/webp");
  try {
    await unggah("media", thumbPath, f.thumb, "image/webp");
  } catch (err) {
    try {
      await hapusFile("media", [path]);
    } catch {
      throw new Error("Unggahan tidak lengkap dan foto sementara belum dibersihkan. Hubungi BPH.");
    }
    throw err;
  }
  return { path, thumbPath, lebar: f.lebar, tinggi: f.tinggi, ukuranByte: f.utama.size };
}

/** Foto profil sendiri → media/profil/<id-akun>/… (hanya akun aktif). */
export async function unggahFotoProfil(file: File, akunId: string) {
  if (!file.type.startsWith("image/")) throw new Error("File bukan gambar.");
  const f = await kompresFoto(file);
  const path = `profil/${akunId}/${idAcak()}.webp`;
  await unggah("media", path, f.utama, "image/webp", "0");
  return path;
}

export async function unggahVideo(file: File, folder: string) {
  if (!["video/mp4", "video/webm", "video/quicktime"].includes(file.type)) {
    throw new Error("Format video harus MP4, WebM, atau MOV.");
  }
  if (file.size > BATAS.videoMaksByte) {
    throw new Error(
      "Video lebih dari 50 MB. Unggah ke YouTube/Instagram/TikTok lalu tempel link-nya.",
    );
  }
  const ext = file.type === "video/webm" ? "webm" : file.type === "video/quicktime" ? "mov" : "mp4";
  const path = `${folder}/${idAcak()}.${ext}`;
  await unggah("media", path, file, file.type);
  return { path, ukuranByte: file.size };
}

export async function unggahDokumen(file: File, folder: string, internal: boolean) {
  if (file.type !== "application/pdf") throw new Error("Dokumen harus berformat PDF.");
  if (file.size > BATAS.dokumenMaksByte) throw new Error("Dokumen lebih dari 20 MB.");
  const bucket = internal ? "dokumen-internal" : "dokumen-publik";
  const path = `${folder}/${idAcak()}.pdf`;
  await unggah(bucket, path, file, "application/pdf");
  return { bucket, path, ukuranByte: file.size };
}

/** Arsip baru selalu privat, termasuk dokumen publik yang disajikan melalui gateway. */
export async function unggahArsip(file: File, akunId: string) {
  if (file.type !== "application/pdf" || file.size < 5 || file.size > BATAS.dokumenMaksByte)
    throw new Error("Pilih PDF berukuran maksimal 20 MB.");
  if ((await file.slice(0, 5).text()) !== "%PDF-") throw new Error("Isi file tidak sesuai PDF.");
  const path = `arsip/${akunId}/${idAcak()}.pdf`;
  await unggah("dokumen-internal", path, file, "application/pdf", "0");
  return { path: "privat:" + path, ukuranByte: file.size };
}
export async function unggahFotoPengurus(file: File, pengurusId: string) {
  const f = await kompresFoto(file);
  const path = `pengurus/${pengurusId}/${idAcak()}.webp`;
  await unggah("media", path, f.utama, "image/webp", "0");
  return path;
}

/** Aset beranda memakai nama unik dan dikompres sebelum diunggah. */
export async function unggahAsetSitus(file: File, akunId: string, logo = false) {
  if (
    !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    file.size > 10 * 1024 * 1024 ||
    !file.size
  )
    throw new Error("Pilih JPG, PNG, atau WebP berukuran maksimal 10 MB.");
  const f = await kompresFoto(file);
  if (logo && (f.lebar < 512 || f.tinggi < 512 || Math.abs(f.lebar / f.tinggi - 1) > 0.05))
    throw new Error("Logo harus persegi dan minimal 512 × 512 piksel. Potong gambar lebih dulu.");
  if (!logo && (f.lebar < 800 || f.tinggi < 600))
    throw new Error("Foto terlalu kecil. Gunakan foto mendatar minimal 800 × 600 piksel.");
  if (f.utama.size > 2 * 1024 * 1024)
    throw new Error("Gambar masih terlalu besar setelah diproses.");
  const { siapkanAsetSitusFn, buangUnggahanSitusFn } = await import("./pengaturan-admin.functions");
  const { path } = await siapkanAsetSitusFn();
  if (!path.startsWith(`pengaturan/${akunId}/`))
    throw new Error("Sesi unggahan berubah. Muat ulang.");
  try {
    await unggah("media", path, f.utama, "image/webp", "0");
  } catch (e) {
    try {
      await buangUnggahanSitusFn({ data: { path } });
    } catch {
      /* Antrean tetap tersimpan untuk pembersihan ulang. */
    }
    throw e;
  }
  return path;
}

export async function hapusFile(bucket: string, paths: string[]) {
  const daftar = [...new Set(paths)];
  if (daftar.length === 0) return;

  const storage = supabase.storage.from(bucket);
  const { data, error } = await storage.remove(daftar);
  if (error) throw new Error(`Gagal menghapus file: ${error.message}`);
  if (data.length >= daftar.length) return;

  const terhapus = new Set(data.map((file) => file.name));
  for (const path of daftar) {
    if (terhapus.has(path)) continue;
    const { data: masihAda } = await storage.exists(path);
    if (masihAda)
      throw new Error("Gagal menghapus file: kamu tidak punya izin menghapus berkas ini.");
  }
}

// ------------------------------------------------------------------ alamat file

/** Album B2: satu file diproses setiap giliran agar batch foto HP tidak memenuhi RAM. */
export async function unggahMediaAlbum(
  file: File,
  albumId: string,
  progres: (n: number, tahap: string) => void,
  signal: AbortSignal,
) {
  const { cekFileAlbum } = await import("@/lib/galeri-admin");
  const { reservasiGaleriFn, selesaikanGaleriFn } = await import("./galeri-admin.functions");
  cekFileAlbum(file);
  signal.throwIfAborted();
  progres(0, "Menyiapkan");
  const sumber =
    file.type === "video/mp4" || file.type === "video/quicktime"
      ? await bersihkanVideoLokasi(file)
      : file;
  signal.throwIfAborted();
  const hash = Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", await sumber.arrayBuffer())),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
  signal.throwIfAborted();
  const foto = file.type.startsWith("image/") ? await kompresFoto(file) : null;
  signal.throwIfAborted();
  const utama = foto?.utama ?? sumber;
  const metadata = {
    album_id: albumId,
    hash_sumber: hash,
    jenis: foto ? "foto" : "video",
    mime: foto ? "image/webp" : (file.type as "video/mp4" | "video/webm" | "video/quicktime"),
    ukuran_bytes: utama.size,
    thumb_bytes: foto?.thumb.size ?? null,
    lebar: foto?.lebar ?? null,
    tinggi: foto?.tinggi ?? null,
    caption: "",
  } satisfies import("@/lib/galeri-admin").ReservasiAlbum;
  const mulai = Date.now();
  const r = await reservasiGaleriFn({ data: metadata });
  if (r.selesai) {
    progres(100, "Sudah tersimpan");
    return r.id;
  }
  if (r.url)
    await putDenganProgres(r.url, utama, (p) => progres(Math.round(p * 0.8), "Mengunggah"), signal);
  if (r.thumbUrl && foto) {
    // Ambil tanda tangan baru bila unggahan utama berjalan lama di koneksi HP.
    const thumbUrl =
      Date.now() - mulai > 240_000
        ? (await reservasiGaleriFn({ data: metadata })).thumbUrl
        : r.thumbUrl;
    if (!thumbUrl) throw new Error("Thumbnail belum siap. Coba lagi.");
    await putDenganProgres(
      thumbUrl,
      foto.thumb,
      (p) => progres(80 + Math.round(p * 0.1), "Thumbnail"),
      signal,
    );
  }
  signal.throwIfAborted();
  progres(92, "Memverifikasi");
  await selesaikanGaleriFn({ data: { id: r.id } });
  progres(100, "Tersimpan");
  return r.id;
}
function putDenganProgres(
  url: string,
  isi: Blob,
  progres: (n: number) => void,
  signal: AbortSignal,
) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const batal = () => xhr.abort();
    const selesai = (e?: Error) => {
      signal.removeEventListener("abort", batal);
      if (e) reject(e);
      else resolve();
    };
    xhr.open("PUT", url);
    xhr.setRequestHeader("Content-Type", isi.type);
    xhr.timeout = 10 * 60_000;
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) progres((e.loaded / e.total) * 100);
    };
    xhr.onload = () =>
      selesai(
        xhr.status >= 200 && xhr.status < 300
          ? undefined
          : new Error("Unggahan ditolak atau URL kedaluwarsa. Coba lagi."),
      );
    xhr.onerror = () => selesai(new Error("Koneksi terputus. File ini bisa dicoba lagi."));
    xhr.ontimeout = () =>
      selesai(new Error("Unggahan terlalu lama. Periksa koneksi lalu coba lagi."));
    xhr.onabort = () => selesai(new DOMException("Unggahan dijeda", "AbortError"));
    signal.addEventListener("abort", batal, { once: true });
    if (signal.aborted) {
      selesai(new DOMException("Dijeda", "AbortError"));
      return;
    }
    xhr.send(isi);
  });
}

export { urlPublik, bacaLinkVideo, type Embed } from "./media-publik";

/** Link sementara (10 menit) untuk dokumen internal — hanya berhasil untuk pengurus yang berhak. */
export async function urlSementara(path: string, detik = 600) {
  const { data, error } = await supabase.storage
    .from("dokumen-internal")
    .createSignedUrl(path, detik);
  if (error || !data) throw new Error("Kamu tidak punya akses ke dokumen ini.");
  return data.signedUrl;
}

// ------------------------------------------------------------------ video dari link
