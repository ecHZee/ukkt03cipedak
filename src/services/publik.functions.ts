import { createServerFn } from "@tanstack/react-start";

// Loader publik tetap segar/anonim; SDK dan validasi pengaturan hanya dibutuhkan di server.
export const ambilSitusPublikFn = createServerFn({ method: "GET" }).handler(async () => {
  const [{ ambilPengaturan }, { ambilPeriode }] = await Promise.all([
    import("./konten"),
    import("./organisasi"),
  ]);
  const [pengaturan, periode] = await Promise.all([ambilPengaturan(), ambilPeriode()]);
  const [{ getRequest }, { fotoUntukHtml }] = await Promise.all([
    import("@tanstack/react-start/server"),
    import("./foto-html.server"),
  ]);
  const fotoBerandaHtml = await fotoUntukHtml(getRequest(), pengaturan.fotoBeranda?.[0]?.path);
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
