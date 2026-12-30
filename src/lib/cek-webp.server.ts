import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { headerWebpSah, metadataDiWebp } from "./metadata-lokasi";

export const BATAS_WEBP_MEDIA = 10 * 1024 * 1024; // batas bucket media

export async function cekWebp(db: SupabaseClient<Database>, path: string, batas: number) {
  const r = await db.storage.from("media").download(path);
  if (r.error || !r.data || r.data.size > batas) {
    throw new Error("Gambar belum terunggah lengkap atau melebihi batas ukuran.");
  }
  const file = r.data;
  if (!headerWebpSah(new Uint8Array(await file.slice(0, 12).arrayBuffer()))) {
    throw new Error("Isi gambar bukan WebP yang benar.");
  }
  const baca = async (awal: number, akhir: number) =>
    new Uint8Array(await file.slice(awal, akhir).arrayBuffer());
  if (await metadataDiWebp(baca, file.size))
    throw new Error("Foto masih menyimpan metadata EXIF atau XMP.");
}
