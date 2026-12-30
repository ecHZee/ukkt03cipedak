/** Nilai URL dibatasi supaya tautan yang dibagikan selalu punya hasil yang dapat dipulihkan. */
const BIDANG = [
  "okk",
  "kerohanian",
  "lingkungan",
  "ekonomi",
  "pendidikan",
  "media",
  "inventaris",
  "umum",
];
const STATUS = ["rencana", "berjalan", "selesai", "batal"] as const;
const KATEGORI = [
  "lpj-kegiatan",
  "proposal",
  "surat-masuk",
  "surat-keluar",
  "sk-organisasi",
  "template-surat",
  "lainnya",
];
const pilih = <T extends string>(nilai: unknown, pilihan: readonly T[]): T | undefined =>
  pilihan.find((opsi) => opsi === nilai);

export type FilterBerita = { bidang?: string; halaman?: number };
export type FilterKegiatan = FilterBerita & { status?: (typeof STATUS)[number]; q?: string };
export type FilterGaleri = FilterBerita & { tahun?: number };
export type FilterArsip = FilterGaleri & { kategori?: string; q?: string };

export function bacaFilterBerita(s: Record<string, unknown>): FilterBerita {
  const halaman =
    typeof s.halaman === "string" || typeof s.halaman === "number" ? Number(s.halaman) : NaN;
  return {
    bidang: pilih(s.bidang, BIDANG),
    ...(Number.isSafeInteger(halaman) && halaman > 1 ? { halaman } : {}),
  };
}

export function bacaFilterKegiatan(s: Record<string, unknown>): FilterKegiatan {
  const q = bacaPencarian(s.q);
  return { ...bacaFilterBerita(s), status: pilih(s.status, STATUS), ...(q ? { q } : {}) };
}

function bacaPencarian(nilai: unknown) {
  return typeof nilai === "string" ? nilai.trim().slice(0, 120) || undefined : undefined;
}

export function bacaFilterGaleri(s: Record<string, unknown>): FilterGaleri {
  const tahun = typeof s.tahun === "number" || typeof s.tahun === "string" ? Number(s.tahun) : NaN;
  return {
    ...bacaFilterBerita(s),
    tahun: Number.isInteger(tahun) && tahun >= 1900 && tahun <= 2100 ? tahun : undefined,
  };
}

export function bacaFilterArsip(s: Record<string, unknown>): FilterArsip {
  return { ...bacaFilterGaleri(s), kategori: pilih(s.kategori, KATEGORI), q: bacaPencarian(s.q) };
}

export function cocokBidang(nilai: string | null, pilihan?: string) {
  return !pilihan || (pilihan === "umum" ? nilai === null : nilai === pilihan);
}
