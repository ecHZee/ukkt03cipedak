import { alamatSupabaseRuntime, kunciPublikSupabaseRuntime } from "@/integrations/supabase/env";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { gabungSementara, tungguSampaiAbort } from "@/lib/promise-bersama.server";
import { bacaB2 } from "./b2.server";

const pola =
  /^galeri\/(?!staging\/)[a-z0-9-]+\/[0-9a-f-]{36}\/[0-9a-f-]{36}(?:_thumb)?\.(webp|mp4|webm|mov)$/;
type Tugas = { waitUntil?: (p: Promise<unknown>) => void };
type InfoMedia = { mime: string | null; ukuran: number | null };
type ObjekKecil = { isi: Uint8Array<ArrayBuffer>; status: number; headers: Headers };
const batasGabung = 5 * 1024 * 1024;
const unduhanKecil = new Map<string, Promise<ObjekKecil | null>>();
const mimeMedia = {
  webp: "image/webp",
  mp4: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
} as const;
const noStore = {
  "Cache-Control": "no-store",
  "CDN-Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};
/** Cache internal menyimpan objek immutable, tetapi izin album dicek lagi pada SETIAP request. */
export async function layaniMedia(
  request: Request,
  ctx: Tugas = {},
  opsi?: {
    publik?: (path: string) => Promise<InfoMedia | null>;
    baca?: typeof bacaB2;
    cache?: Cache;
  },
): Promise<Response> {
  const url = new URL(request.url),
    path = url.pathname.slice("/media/".length);
  const tolak = (status = 404) =>
    new Response(status === 404 ? "Media tidak tersedia." : "Metode tidak diizinkan.", {
      status,
      headers: noStore,
    });
  if (!["GET", "HEAD"].includes(request.method)) return tolak(405);
  if (!pola.test(path) || (path.includes("_thumb") && !path.endsWith("_thumb.webp")))
    return tolak();
  try {
    const utama = path.replace(/_thumb\.webp$/, ".webp");
    const publik =
      opsi?.publik ??
      (async (p: string) => {
        // Client anonim baru, tanpa cookie/JWT pemanggil dan tanpa service role.
        const db = createClient<Database>(alamatSupabaseRuntime()!, kunciPublikSupabaseRuntime()!, {
          auth: { persistSession: false, autoRefreshToken: false },
        });
        const r = await db
          .from("media")
          .select("mime,ukuran_bytes,album:album!media_album_id_fkey!inner(status)")
          .eq("storage_path", `b2:${p}`)
          .eq("album.status", "terbit")
          .limit(1);
        if (r.error) throw new Error("Pemeriksaan media belum tersedia");
        const media = r.data[0];
        return media ? { mime: media.mime, ukuran: media.ukuran_bytes } : null;
      });
    const info = await publik(utama);
    if (!info) return tolak();
    const range = request.headers.get("range");
    if (range && !/^bytes=\d*-\d*$/.test(range))
      return new Response(null, { status: 416, headers: noStore });
    const thumb = path !== utama;
    if (request.method === "HEAD") {
      const ekstensi = path.split(".").pop() as keyof typeof mimeMedia;
      const headers = new Headers({
        ...noStore,
        "Content-Type": thumb ? mimeMedia.webp : (info.mime ?? mimeMedia[ekstensi]),
        "Accept-Ranges": "bytes",
      });
      if (!thumb && info.ukuran != null) headers.set("Content-Length", String(info.ukuran));
      return new Response(null, { headers });
    }
    const cache = request.headers.has("Authorization")
      ? undefined
      : (opsi?.cache ??
        (globalThis.caches as (CacheStorage & { default?: Cache }) | undefined)?.default);
    const key = new Request(`https://katar-rw03.ukktrw03cipedak.workers.dev/media/${path}`, {
      headers: range ? { Range: range } : {},
    });
    const hit = range ? undefined : await cache?.match(key);
    const kirim = (r: Response, status: string) => {
      const headers = new Headers(r.headers);
      Object.entries(noStore).forEach(([k, v]) => headers.set(k, v));
      headers.set("X-Katar-Media-Cache", status);
      headers.set("Accept-Ranges", "bytes");
      headers.delete("set-cookie");
      return new Response(r.body, { status: r.status, headers });
    };
    if (hit) return kirim(hit, "HIT");
    const baca = opsi?.baca ?? bacaB2;
    const ambil = async (signal: AbortSignal) => {
      const asal = await baca(path, "GET", range ?? undefined, undefined, signal);
      if (!asal.ok) {
        await asal.body?.cancel();
        return tolak(asal.status === 416 ? 416 : 404);
      }
      const mime = asal.headers.get("content-type")?.split(";")[0];
      if (!mime || !Object.values<string>(mimeMedia).includes(mime)) {
        await asal.body?.cancel();
        return tolak();
      }
      const headers = new Headers({
        "Content-Type": mime,
        "Cache-Control": "public, max-age=31536000, immutable",
        "Accept-Ranges": "bytes",
        "X-Content-Type-Options": "nosniff",
      });
      for (const k of ["content-length", "content-range", "etag", "last-modified"]) {
        const v = asal.headers.get(k);
        if (v) headers.set(k, v);
      }
      return new Response(asal.body, { status: asal.status, headers });
    };
    const kandidatKecil = thumb || (info.ukuran != null && info.ukuran <= batasGabung);
    if (!range && kandidatKecil && !request.headers.has("Authorization")) {
      const hasil = await gabungSementara(
        unduhanKecil,
        path,
        request.signal,
        async (signal) => {
          const objek = await ambil(signal);
          const panjang = objek.headers.get("content-length") ?? "";
          // Thumbnail punya ukuran sendiri. Ukuran DB juga bisa berbeda dari panjang objek B2.
          if (objek.ok && (!/^\d+$/.test(panjang) || Number(panjang) > batasGabung)) {
            void objek.body?.cancel().catch(() => {});
            return null;
          }
          const isi = await bacaIsiKecil(objek, signal);
          if (objek.ok && isi.byteLength !== Number(panjang))
            throw new Error("Ukuran media berbeda dari Content-Length");
          return { isi, status: objek.status, headers: objek.headers };
        },
        {
          simpan(hasil) {
            if (hasil?.status === 200 && cache && ctx.waitUntil)
              ctx.waitUntil(cache.put(key, new Response(hasil.isi, hasil)));
          },
        },
      );
      if (hasil) {
        return kirim(new Response(hasil.isi, hasil), cache ? "MISS" : "BYPASS");
      }
    }
    // Aliran besar, Range, dan ukuran tak diketahui tetap dimiliki request pemanggil.
    return kirim(await ambil(request.signal), "BYPASS");
  } catch {
    return new Response("Media belum dapat dihubungi. Coba lagi.", {
      status: 503,
      headers: noStore,
    });
  }
}

/** Hanya byte yang dibagikan antarpemanggil dalam satu isolate, bukan stream milik request. */
async function bacaIsiKecil(
  objek: Response,
  signal: AbortSignal,
): Promise<Uint8Array<ArrayBuffer>> {
  const reader = objek.body?.getReader();
  const potongan: Uint8Array[] = [];
  let ukuran = 0;
  if (reader) {
    try {
      for (;;) {
        const { done, value } = await tungguSampaiAbort(reader.read(), signal);
        if (done) break;
        ukuran += value.byteLength;
        if (ukuran > batasGabung) throw new Error("Ukuran media melebihi batas penggabungan");
        potongan.push(value);
      }
    } catch (error) {
      void reader.cancel().catch(() => {});
      throw error;
    } finally {
      reader.releaseLock();
    }
  }
  const isi = new Uint8Array(ukuran);
  let posisi = 0;
  for (const blok of potongan) {
    isi.set(blok, posisi);
    posisi += blok.byteLength;
  }
  return isi;
}
