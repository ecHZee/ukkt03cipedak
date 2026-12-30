import { createIsomorphicFn } from "@tanstack/react-start";
import {
  bacaFilterArsip,
  bacaFilterBerita,
  bacaFilterGaleri,
  bacaFilterKegiatan,
} from "@/lib/filter-publik";
import { ambilAlbum, ambilBerita, ambilDokumenPublik, ambilKegiatan } from "./konten";
import { ambilBidang } from "./organisasi";

const ambilPenyimpan = createIsomorphicFn()
  .server(async () => {
    const { simpanDataPublik } = await import("./daftar-publik.server");
    return simpanDataPublik;
  })
  .client(() => undefined);

export async function dataPublik<T>(kelompok: string, filter: object, ambil: () => Promise<T>) {
  const simpan = await ambilPenyimpan();
  return simpan ? simpan(JSON.stringify([kelompok, filter]), ambil) : ambil();
}

export async function daftarKegiatan(search: Record<string, unknown>) {
  const filter = bacaFilterKegiatan(search);
  return dataPublik("kegiatan", filter, async () => {
    const [kegiatan, bidang] = await Promise.all([ambilKegiatan(filter), ambilBidang()]);
    return { kegiatan, bidang };
  });
}

export async function daftarBerita(search: Record<string, unknown>) {
  const filter = bacaFilterBerita(search);
  return dataPublik("berita", filter, async () => {
    const [berita, bidang] = await Promise.all([ambilBerita(filter), ambilBidang()]);
    return { berita, bidang };
  });
}

export async function daftarAlbum(search: Record<string, unknown>) {
  const filter = bacaFilterGaleri(search);
  return dataPublik("album", filter, async () => {
    const [album, bidang] = await Promise.all([ambilAlbum(filter), ambilBidang()]);
    return { album, bidang };
  });
}

export async function daftarDokumenPublik(search: Record<string, unknown>) {
  const filter = bacaFilterArsip(search);
  return dataPublik("arsip", filter, async () => {
    const [dokumen, bidang] = await Promise.all([ambilDokumenPublik(filter), ambilBidang()]);
    return { dokumen, bidang };
  });
}
