import { createServerFn } from "@tanstack/react-start";

// Loader publik tetap segar/anonim; SDK dan validasi pengaturan hanya dibutuhkan di server.
export const ambilSitusPublikFn = createServerFn({ method: "GET" }).handler(async () => {
  const [{ ambilPengaturan }, { ambilPeriode }] = await Promise.all([
    import("./konten"),
    import("./organisasi"),
  ]);
  const [{ getRequest }, { fotoUntukHtml }, { simpanDataAnonim }] = await Promise.all([
    import("@tanstack/react-start/server"),
    import("./foto-html.server"),
    import("./daftar-publik.server"),
  ]);
  const request = getRequest();
  const ambil = (signal: AbortSignal) =>
    Promise.all([ambilPengaturan(signal), ambilPeriode(signal)]);
  // Pemeriksaan foto inline di beranda tetap memakai pengaturan segar.
  const [pengaturan, periode] =
    new URL(request.url).pathname === "/"
      ? await ambil(request.signal)
      : await simpanDataAnonim(request, "situs", ambil);
  const fotoBerandaHtml = await fotoUntukHtml(request, pengaturan.fotoBeranda?.[0]?.path);
  return {
    pengaturan,
    periodeAktif: periode.find((p) => p.aktif) ?? periode[0] ?? null,
    fotoBerandaHtml,
  };
});

export const ambilBerandaPublikFn = createServerFn({ method: "GET" }).handler(async () => {
  const [
    { ambilAgendaRingkas, ambilBeritaBeranda, ambilAlbumBeranda, hitungKegiatanPublik },
    { ambilBidang, hitungPengurusAktif },
  ] = await Promise.all([import("./konten"), import("./organisasi")]);
  const { dataPublik } = await import("./daftar-publik");
  return dataPublik("beranda", {}, async () => {
    const [agenda, berita, album, bidang, pengurusAktif, kegiatanTercatat] = await Promise.all([
      ambilAgendaRingkas(),
      ambilBeritaBeranda(),
      ambilAlbumBeranda(),
      ambilBidang(),
      hitungPengurusAktif(),
      hitungKegiatanPublik(),
    ]);
    return { agenda, berita, album, bidang, pengurusAktif, kegiatanTercatat };
  });
});
