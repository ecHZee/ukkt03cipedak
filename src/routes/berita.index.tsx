import { generateMetadata } from "@/seo/generateMetadata";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Newspaper, Pin } from "lucide-react";
import { PageShell } from "@/components/public/PageShell";
import { PageHero } from "@/components/public/PageHero";
import { Placeholder } from "@/components/public/Placeholder";
import { FotoGaleri } from "@/components/public/FotoGaleri";
import type { Berita } from "@/domains/konten/types";
import { ambilBerita } from "@/services/konten";
import { ambilBidang } from "@/services/organisasi";
import { FilterBidang } from "@/components/public/FilterBidang";
import { PaginasiPublik } from "@/components/public/PaginasiPublik";
import { bacaFilterBerita } from "@/lib/filter-publik";

export const Route = createFileRoute("/berita/")({
  validateSearch: bacaFilterBerita,
  head: () =>
    generateMetadata({
      title: "Berita",
      description:
        "Berita resmi Karang Taruna RW 03 Cipedak — pengumuman, liputan kegiatan, dan arsip lintas bidang.",
      path: "/berita",
    }),
  loaderDeps: ({ search }) => search,
  loader: async ({ deps }) => {
    const [berita, bidang] = await Promise.all([ambilBerita(deps), ambilBidang()]);
    return { berita, bidang };
  },
  component: BeritaPage,
});

function BeritaPage() {
  const { berita, bidang } = Route.useLoaderData();
  const namaBidang = Object.fromEntries(bidang.map((b) => [b.slug, b.singkat]));
  const catLabel = (b: Berita) => (b.bidang ? (namaBidang[b.bidang] ?? "Umum") : "Umum");
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  // Berita utama ikut filter: kategori terpilih tidak boleh masih menampilkan berita bidang lain.
  const tersaring = berita.items;
  const featured = tersaring[0];
  const secondary = tersaring.slice(1);

  return (
    <PageShell>
      <PageHero
        eyebrow="Arsip Resmi"
        title="Berita Karang Taruna RW 03"
        description="Pengumuman, liputan, dan arsip kegiatan lintas bidang."
      />

      <section className="border-b border-border bg-surface">
        <div className="mx-auto max-w-[1280px] px-6 py-6 md:px-10 lg:px-16">
          <FilterBidang
            bidang={bidang}
            nilai={search.bidang}
            onChange={(nilai) => void navigate({ search: { bidang: nilai }, resetScroll: false })}
          />
          <p aria-live="polite" className="mt-2 text-sm text-ink-muted">
            {tersaring.length} berita
          </p>
        </div>
      </section>

      {/* Berita utama — disembunyikan bila belum ada berita terbit */}
      {featured && (
        <>
          <section className="bg-background">
            <div className="mx-auto max-w-[1280px] px-6 md:px-10 lg:px-16 py-16 md:py-20">
              <div className="flex items-center justify-between gap-3">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-primary">
                  01 · Berita Utama
                </p>
                {featured.pinned && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-accent/15 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-accent-foreground">
                    <Pin className="size-3" /> Disematkan
                  </span>
                )}
              </div>
              <article className="mt-4 grid gap-6 overflow-hidden rounded-2xl border border-border bg-surface shadow-tile lg:grid-cols-2">
                <div className="aspect-[16/10] lg:aspect-auto">
                  {featured.sampul ? (
                    <FotoGaleri
                      url={featured.sampul.url}
                      alt={featured.sampul.caption || featured.judul}
                      className="h-full w-full object-contain bg-muted-surface"
                    />
                  ) : (
                    <Placeholder
                      label="Sampul berita utama"
                      caption="Foto resmi menyusul"
                      icon={Newspaper}
                      tone="ink"
                      rounded="rounded-none"
                    />
                  )}
                </div>
                <div className="flex flex-col justify-center p-6 sm:p-8">
                  <span className="inline-flex w-fit rounded-full bg-accent/15 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-accent-foreground">
                    {catLabel(featured)}
                  </span>
                  <h2 className="mt-3 font-heading text-2xl sm:text-3xl font-bold text-ink leading-tight">
                    <Link
                      to="/berita/$slug"
                      params={{ slug: featured.slug }}
                      className="inline-flex min-h-11 items-center hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                    >
                      {featured.judul}
                    </Link>
                  </h2>
                  {featured.ringkasan && (
                    <p className="mt-3 text-[15px] text-ink-muted leading-relaxed">
                      {featured.ringkasan}
                    </p>
                  )}
                  <span className="mt-5 text-xs text-ink-muted tabular-nums">
                    {featured.tanggal}
                  </span>
                  <Link
                    to="/berita/$slug"
                    params={{ slug: featured.slug }}
                    className="mt-4 inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4"
                  >
                    Baca selengkapnya
                  </Link>
                </div>
              </article>
            </div>
          </section>
        </>
      )}

      {/* Kategori filter + Secondary */}
      <section className="bg-surface">
        <div className="mx-auto max-w-[1280px] px-6 md:px-10 lg:px-16 py-16 md:py-20">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-primary">
                02 · Berita Lainnya
              </p>
              <h2 className="mt-2 font-heading text-2xl font-bold text-ink">Pilih kategori</h2>
            </div>
          </div>

          {secondary.length === 0 ? (
            <div className="mt-8 rounded-xl border border-dashed border-border bg-muted-surface/40 p-10 text-center text-sm text-ink-muted">
              {featured
                ? "Tidak ada berita lainnya untuk bidang ini."
                : "Belum ada berita untuk bidang ini."}
            </div>
          ) : (
            <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {secondary.map((b) => (
                <article
                  key={b.id}
                  className="group flex flex-col gap-3 rounded-xl border border-border bg-surface p-4 shadow-tile transition hover:shadow-tile-hover hover:-translate-y-0.5"
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="rounded-full bg-muted-surface px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-primary">
                      {catLabel(b)}
                    </span>
                    <span className="text-[11px] text-ink-muted tabular-nums">{b.tanggal}</span>
                  </div>
                  <h3 className="font-heading text-base font-semibold text-ink leading-snug line-clamp-3 group-hover:text-primary transition">
                    <Link
                      to="/berita/$slug"
                      params={{ slug: b.slug }}
                      className="inline-flex min-h-11 items-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                    >
                      {b.judul}
                    </Link>
                  </h3>
                  <p className="text-sm text-ink-muted leading-relaxed line-clamp-3">
                    {b.ringkasan}
                  </p>
                  <Link
                    to="/berita/$slug"
                    params={{ slug: b.slug }}
                    className="mt-auto inline-flex min-h-11 items-center text-sm font-semibold text-primary underline underline-offset-4"
                  >
                    Baca selengkapnya
                  </Link>
                </article>
              ))}
            </div>
          )}
          <PaginasiPublik
            halaman={search.halaman}
            adaBerikut={berita.adaBerikut}
            pindah={(halaman) => void navigate({ search: (lama) => ({ ...lama, halaman }) })}
          />
        </div>
      </section>
    </PageShell>
  );
}
