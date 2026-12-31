import { getRequest } from "@tanstack/react-start/server";
import { gabungSementara, signalTenggat, tungguSampaiAbort } from "@/lib/promise-bersama.server";

const MASA_SIMPAN_MS = 45_000;
const KAPASITAS = 200;
const halamanPublik = new Set(["/", "/kegiatan", "/berita", "/galeri", "/arsip"]);
const dataPublik = new Map<string, { habis: number; hasil: unknown }>();
const proses = new Map<string, Promise<unknown>>();

export function simpanDataPublik<T>(kunci: string, ambil: () => Promise<T>) {
  const request = getRequest();
  const path = new URL(request.url).pathname.replace(/\/$/, "") || "/";
  return request.method === "GET" && halamanPublik.has(path)
    ? simpanDataAnonim(request, kunci, ambil)
    : ambil();
}

export async function simpanDataAnonim<T>(
  request: Request,
  kunci: string,
  ambil: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  if (
    (request.method !== "GET" && request.method !== "HEAD") ||
    request.headers.has("Authorization") ||
    request.headers.has("Cookie")
  ) {
    return ambil(request.signal);
  }

  request.signal.throwIfAborted();
  const lama = dataPublik.get(kunci);
  if (lama && lama.habis > Date.now()) return lama.hasil as T;
  dataPublik.delete(kunci);
  // Batasi jumlah pekerjaan aktif juga, termasuk variasi filter yang belum punya hasil.
  if (proses.size >= KAPASITAS && !proses.has(kunci)) {
    const signal = signalTenggat(request.signal);
    return tungguSampaiAbort(ambil(signal), signal);
  }
  return (await gabungSementara(proses, kunci, request.signal, ambil, {
    simpan(hasil) {
      if (dataPublik.size >= KAPASITAS) {
        const pertama = dataPublik.keys().next().value;
        if (pertama !== undefined) dataPublik.delete(pertama);
      }
      dataPublik.set(kunci, { habis: Date.now() + MASA_SIMPAN_MS, hasil });
    },
  })) as T;
}
