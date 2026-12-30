import { getRequest } from "@tanstack/react-start/server";

const MASA_SIMPAN_MS = 45_000;
const KAPASITAS = 200;
const halamanPublik = new Set(["/", "/kegiatan", "/berita", "/galeri", "/arsip"]);
const dataPublik = new Map<string, { habis: number; hasil: Promise<unknown> }>();

export function simpanDataPublik<T>(kunci: string, ambil: () => Promise<T>) {
  const request = getRequest();
  const path = new URL(request.url).pathname.replace(/\/$/, "") || "/";
  if (
    MASA_SIMPAN_MS <= 0 ||
    request.method !== "GET" ||
    request.headers.has("Authorization") ||
    request.headers.has("Cookie") ||
    !halamanPublik.has(path)
  ) {
    return ambil();
  }

  const sekarang = Date.now();
  const lama = dataPublik.get(kunci);
  if (lama && lama.habis > sekarang) return lama.hasil as Promise<T>;
  dataPublik.delete(kunci);
  if (dataPublik.size >= KAPASITAS) {
    const pertama = dataPublik.keys().next().value;
    if (pertama !== undefined) dataPublik.delete(pertama);
  }
  const hasil = Promise.resolve()
    .then(ambil)
    .catch((error) => {
      if (dataPublik.get(kunci)?.hasil === hasil) dataPublik.delete(kunci);
      throw error;
    });
  dataPublik.set(kunci, { habis: sekarang + MASA_SIMPAN_MS, hasil });
  return hasil;
}
