import { urlPratinjauMedia } from "@/lib/pratinjau-media";
import { FilterBidang } from "@/components/public/FilterBidang";
import { PaginasiPublik } from "@/components/public/PaginasiPublik";
import { bacaFilterGaleri } from "@/lib/filter-publik";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Image as ImageIcon } from "lucide-react";
import { PageShell } from "@/components/public/PageShell";
import { PageHero } from "@/components/public/PageHero";
import { Placeholder } from "@/components/public/Placeholder";
import { FotoGaleri } from "@/components/public/FotoGaleri";
import { EmptyState } from "@/components/shared/EmptyState";
import { gayaBidang } from "@/domains/program/style";
import { ambilAlbum } from "@/services/konten";
import { ambilBidang } from "@/services/organisasi";
import { generateMetadata } from "@/seo/generateMetadata";

export const Route = createFileRoute("/galeri/")({
  validateSearch: bacaFilterGaleri,
  head: () =>
    generateMetadata({
      title: "Galeri",
      description: "Pilih album untuk melihat foto dan video kegiatan Karang Taruna RW 03 Cipedak.",
      path: "/galeri",
    }),
  loaderDeps: ({ search }) => search,
  loader: async ({ deps }) => {
    const [album, bidang] = await Promise.all([ambilAlbum(deps), ambilBidang()]);
    return { album, bidang };
  },
  component: DaftarAlbum,
});

function DaftarAlbum() {
  const { album, bidang } = Route.useLoaderData();
  const namaBidang = Object.fromEntries(bidang.map((b) => [b.slug, b.singkat]));
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const filtered = album.items;
  const ubah = (nilai: Partial<typeof search>) =>
    navigate({ search: (lama) => ({ ...lama, halaman: undefined, ...nilai }), resetScroll: false });

  return (
    <PageShell>
      <PageHero
        eyebrow="Galeri Dokumentasi"
        title="Setiap kegiatan kami dokumentasikan."
        description="Pilih album untuk melihat foto dan video kegiatan Karang Taruna RW 03 Cipedak."
      >
        {filtered.length > 0 && (
          <p className="text-sm text-white/85">
            {filtered.length} album · {filtered.reduce((n, a) => n + a.jumlahMedia, 0)} dokumentasi
          </p>
        )}
      </PageHero>
      <section className="mx-auto w-full max-w-[1280px] px-6 py-10 md:px-10 lg:px-16">
        <div className="mb-8 flex flex-col gap-4">
          <form
            className="flex flex-wrap items-end gap-2"
            key={search.tahun ?? ""}
            onSubmit={(e) => {
              e.preventDefault();
              const nilai = new FormData(e.currentTarget).get("tahun");
              void ubah({ tahun: nilai ? Number(nilai) : undefined });
            }}
          >
            <label className="flex flex-col gap-1 text-sm font-medium">
              Tahun
              <input
                name="tahun"
                type="number"
                min={1900}
                max={2100}
                defaultValue={search.tahun}
                placeholder="Semua tahun"
                className="min-h-11 rounded-lg border border-border bg-background px-3"
              />
            </label>
            <button className="min-h-11 rounded-lg border border-border px-3 text-sm font-semibold">
              Terapkan
            </button>
          </form>
          <FilterBidang
            bidang={bidang}
            nilai={search.bidang}
            onChange={(bidang) => void ubah({ bidang })}
          />
          <p role="status" className="text-sm text-ink-muted">
            {filtered.length} album ditampilkan
          </p>
        </div>
        {filtered.length === 0 ? (
          <EmptyState
            icon={ImageIcon}
            title={
              !search.bidang && !search.tahun && !search.halaman
                ? "Album dokumentasi segera hadir"
                : "Belum ada album pada filter ini"
            }
            description={
              !search.bidang && !search.tahun && !search.halaman
                ? "Dokumentasi kegiatan akan dipublikasikan oleh Bidang Media."
                : "Coba ganti filter tahun atau bidang."
            }
          />
        ) : (
          <div className="columns-1 gap-5 sm:columns-2 lg:columns-3 [&>article]:mb-5 [&>article]:break-inside-avoid">
            {filtered.map((a, i) => {
              const gaya = gayaBidang(a.bidang ?? "");
              const Icon = gaya.icon;
              const label = a.bidang ? (namaBidang[a.bidang] ?? "Umum") : "Umum";
              return (
                <article
                  key={a.id}
                  className="overflow-hidden rounded-xl border border-border bg-surface shadow-tile transition hover:shadow-tile-hover"
                >
                  <Link
                    to="/galeri/$album"
                    params={{ album: a.slug }}
                    className="block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
                  >
                    <div className="aspect-[4/3] overflow-hidden">
                      {a.sampul ? (
                        <FotoGaleri
                          url={urlPratinjauMedia(a.sampul.url)}
                          fallbackUrl={a.sampul.url}
                          alt={a.sampul.caption || a.judul}
                          loading={i === 0 ? "eager" : "lazy"}
                          fetchPriority={i === 0 ? "high" : "low"}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <Placeholder
                          label={a.judul}
                          caption="Sampul belum tersedia"
                          icon={Icon}
                          rounded="rounded-none"
                        />
                      )}
                    </div>
                    <div className="p-4">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-xs font-semibold ${gaya.iconBg}`}
                      >
                        <Icon className="size-3" aria-hidden="true" />
                        {label}
                      </span>
                      <h2 className="mt-2 break-words font-heading text-base font-semibold leading-snug text-ink">
                        {a.judul}
                      </h2>
                      <p className="mt-2 text-xs text-ink-muted">
                        {[a.tanggal, `${a.jumlahMedia} dokumentasi`].filter(Boolean).join(" · ")}
                      </p>
                      <p className="mt-3 text-sm font-semibold text-primary">Lihat album →</p>
                    </div>
                  </Link>
                </article>
              );
            })}
          </div>
        )}
        <PaginasiPublik
          halaman={search.halaman}
          adaBerikut={album.adaBerikut}
          pindah={(halaman) => void navigate({ search: (lama) => ({ ...lama, halaman }) })}
        />
      </section>
    </PageShell>
  );
}
