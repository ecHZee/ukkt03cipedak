/** Posisi akhir tidak ikut dibaca. Pembaca harus memberikan tepat jumlah byte yang diminta. */
type Baca = (awal: number, akhir: number) => Promise<Uint8Array>;
const latin = (b: Uint8Array) => new TextDecoder("latin1").decode(b);
const view = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.byteLength);
const rusak = () =>
  new Error("Struktur berkas tidak bisa diperiksa. Unggah ulang atau pakai tautan.");
export const PESAN_LOKASI =
  "Video ini menyimpan data lokasi. Unggah ke YouTube, Instagram, atau TikTok, lalu tempel tautannya.";
const MAKS_KOTAK = 32;
const MAKS_ISI = 16 * 1024 * 1024;
const WADAH = ["moov", "trak", "mdia", "minf", "stbl", "stsd", "udta", "meta", "ilst"];
const METADATA = ["udta", "meta", "uuid", "\xa9xyz", "loci"];

async function bacaTepat(baca: Baca, awal: number, akhir: number) {
  const b = await baca(awal, akhir);
  if (b.byteLength !== akhir - awal) throw rusak();
  return b;
}

function kepala(b: Uint8Array, i: number, sisa: number) {
  if (i + 8 > b.length) throw rusak();
  const v = view(b);
  const tipe = latin(b.subarray(i + 4, i + 8));
  let ukuran = v.getUint32(i);
  let awal = 8;
  if (ukuran === 1) {
    if (i + 16 > b.length) throw rusak();
    ukuran = Number(v.getBigUint64(i + 8));
    awal = 16;
  } else if (ukuran === 0) {
    ukuran = sisa;
  }
  if (!Number.isSafeInteger(ukuran) || ukuran < awal || ukuran > sisa) throw rusak();
  return { tipe, ukuran, awal };
}

function tipeDiDalam(b: Uint8Array, teks: string, pola: RegExp) {
  // Kata dalam teks bebas tidak otomatis berarti tipe kotak.
  for (const m of teks.matchAll(pola)) {
    if (m.index < 4) continue;
    const i = m.index - 4;
    try {
      kepala(b, i, b.length - i);
      return true;
    } catch {
      // Kecocokan ini tidak punya kepala kotak yang sah.
    }
  }
  return false;
}

function memuatLokasi(b: Uint8Array, teks = latin(b)) {
  return (
    /com\.apple\.quicktime\.location|GPSLatitude|GPSLongitude/.test(teks) ||
    tipeDiDalam(b, teks, /\xa9xyz|loci/g)
  );
}

function telusuri(b: Uint8Array, i: number, akhir: number, tingkat: number, kosongkan: boolean) {
  if (tingkat >= MAKS_KOTAK) throw rusak();
  while (i < akhir) {
    const k = kepala(b, i, akhir - i);
    const akhirKotak = i + k.ukuran;
    let awalIsi = i + k.awal;
    if (k.tipe === "cmov" || (k.tipe === "uuid" && akhirKotak - awalIsi < 16)) throw rusak();
    if (WADAH.includes(k.tipe)) {
      if (k.tipe === "stsd") {
        awalIsi += 8; // versi, flags, dan jumlah deskripsi sampel
      } else if (
        k.tipe === "meta" &&
        akhirKotak - awalIsi >= 4 &&
        view(b).getUint32(awalIsi) === 0
      ) {
        awalIsi += 4; // MP4 FullBox; beberapa MOV lama tidak punya awalan ini
      }
      if (awalIsi > akhirKotak || (k.tipe === "moov" && awalIsi === akhirKotak)) throw rusak();
      telusuri(b, awalIsi, akhirKotak, tingkat + 1, kosongkan);
    }
    if (kosongkan && METADATA.includes(k.tipe) && memuatLokasi(b.subarray(i, akhirKotak))) {
      b.set([0x66, 0x72, 0x65, 0x65], i + 4);
      b.fill(0, i + k.awal, akhirKotak);
    }
    i = akhirKotak;
  }
}

async function* kotakMetadataVideo(baca: Baca, total: number) {
  if (!Number.isSafeInteger(total) || total < 8) throw rusak();
  let adaMoov = false;
  for (let posisi = 0, n = 0; posisi < total; n++) {
    if (n === MAKS_KOTAK) throw rusak();
    const header = await bacaTepat(baca, posisi, Math.min(posisi + 16, total));
    const k = kepala(header, 0, total - posisi);
    if (k.tipe === "moov") {
      if (adaMoov) throw rusak();
      adaMoov = true;
    }
    if (k.tipe === "moov" || METADATA.includes(k.tipe)) {
      if (k.ukuran > MAKS_ISI) throw rusak();
      const akhir = posisi + k.ukuran;
      const isi = await bacaTepat(baca, posisi, akhir);
      telusuri(isi, 0, isi.length, 0, false);
      yield { posisi, akhir, isi };
    }
    posisi += k.ukuran;
  }
  if (!adaMoov) throw rusak();
}

/** Struktur yang gagal diperiksa dianggap tidak layak unggah. */
export async function lokasiDiVideo(baca: Baca, total: number): Promise<boolean> {
  let lokasi = false;
  for await (const { isi } of kotakMetadataVideo(baca, total)) {
    const teks = latin(isi);
    if (tipeDiDalam(isi, teks, /cmov/g)) throw rusak();
    lokasi ||= memuatLokasi(isi, teks) || tipeDiDalam(isi, teks, /mebx/g);
  }
  return lokasi;
}

/** Ganti kotak metadata lokasi dengan free sepanjang kotak asli agar stco/co64 tetap benar. */
export function kosongkanLokasi(asal: Uint8Array) {
  const teks = latin(asal);
  if (tipeDiDalam(asal, teks, /mebx/g)) throw new Error(PESAN_LOKASI);
  if (tipeDiDalam(asal, teks, /cmov/g)) throw rusak();
  const b = new Uint8Array(asal);
  telusuri(b, 0, b.length, 0, true);
  if (memuatLokasi(b)) throw new Error(PESAN_LOKASI);
  return b;
}

export async function bersihkanVideoLokasi(file: File) {
  const potongan: BlobPart[] = [];
  let awal = 0;
  const baca: Baca = async (a, z) => new Uint8Array(await file.slice(a, z).arrayBuffer());
  for await (const { posisi, akhir, isi } of kotakMetadataVideo(baca, file.size)) {
    const teks = latin(isi);
    if (tipeDiDalam(isi, teks, /mebx/g)) throw new Error(PESAN_LOKASI);
    if (tipeDiDalam(isi, teks, /cmov/g)) throw rusak();
    if (!memuatLokasi(isi, teks)) continue;
    potongan.push(file.slice(awal, posisi), kosongkanLokasi(isi));
    awal = akhir;
  }
  if (!potongan.length) return file;
  return new File([...potongan, file.slice(awal)], file.name, {
    type: file.type,
    lastModified: file.lastModified,
  });
}

export function headerWebpSah(header: Uint8Array) {
  return latin(header.subarray(0, 4)) === "RIFF" && latin(header.subarray(8, 12)) === "WEBP";
}

/** WebP: periksa ukuran RIFF dan kepala chunk. Isi EXIF/XMP tidak perlu dibaca. */
export async function metadataDiWebp(baca: Baca, total: number): Promise<boolean> {
  const awal = await bacaTepat(baca, 0, Math.min(12, total));
  if (!headerWebpSah(awal) || view(awal).getUint32(4, true) + 8 !== total) throw rusak();
  let gambar = false;
  for (let posisi = 12, n = 0; posisi < total; n++) {
    if (n === MAKS_KOTAK || total - posisi < 8) throw rusak();
    const b = await bacaTepat(baca, posisi, posisi + 8);
    const tipe = latin(b.subarray(0, 4));
    const ukuran = view(b).getUint32(4, true);
    posisi += 8 + ukuran + (ukuran % 2);
    if (posisi > total) throw rusak();
    if (tipe === "EXIF" || tipe === "XMP ") return true;
    gambar ||= ["VP8 ", "VP8L", "ANMF"].includes(tipe) && ukuran > 0;
  }
  if (!gambar) throw rusak();
  return false;
}
