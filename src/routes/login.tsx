import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Eye, EyeOff, Loader2 } from "lucide-react";
import { masuk, tujuanAman } from "@/services/auth";
import { Logo } from "@/components/shared/Logo";
import { useTurnstile } from "@/hooks/use-turnstile";

type Cari = { ke?: string; keluarLokal?: true };

export const Route = createFileRoute("/login")({
  // Dirender di browser saja: status login tersimpan di browser.
  ssr: false,
  head: () => ({
    meta: [
      { title: "Masuk Pengurus — Karang Taruna RW 03 Cipedak" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  validateSearch: (s: Record<string, unknown>): Cari => ({
    ke: typeof s.ke === "string" ? s.ke : undefined,
    keluarLokal: s.keluarLokal === true ? true : undefined,
  }),
  // Sudah login → langsung ke tujuan.
  beforeLoad: async ({ search }) => {
    const auth = await import("@/services/auth");
    const akun = await auth.ambilAkunSaya();
    if (akun?.harusGantiPassword)
      throw redirect({ to: "/ganti-password", search: { ke: search.ke }, reloadDocument: true });
    if (akun) throw redirect({ href: auth.tujuanAman(search.ke), reloadDocument: true });
  },
  errorComponent: () => (
    <main className="mx-auto max-w-md p-6">
      <h1 className="text-xl font-semibold">Koneksi akun belum tersedia</h1>
      <p role="alert" className="my-4">
        Periksa koneksi lalu coba lagi. Sesi loginmu tetap disimpan.
      </p>
      <button className="min-h-11 rounded-lg border p-3" onClick={() => window.location.reload()}>
        Coba lagi
      </button>
    </main>
  ),
  component: Page,
});

// Pembatas di sisi browser: 5× gagal → form dikunci 60 detik.
// (Supabase Auth juga punya pembatas sendiri di server.)
const KUNCI_KEY = "katar.masuk.gagal";
const MAKS_GAGAL = 5;
const LAMA_KUNCI_MS = 60_000;

type Gagal = { jumlah: number; sampai: number };
function bacaGagal(): Gagal {
  try {
    return JSON.parse(localStorage.getItem(KUNCI_KEY) ?? "") as Gagal;
  } catch {
    return { jumlah: 0, sampai: 0 };
  }
}
function simpanGagal(g: Gagal) {
  try {
    localStorage.setItem(KUNCI_KEY, JSON.stringify(g));
  } catch {
    /* penyimpanan browser tidak tersedia — abaikan */
  }
}

function Page() {
  const { ke, keluarLokal } = Route.useSearch();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [lihat, setLihat] = useState(false);
  const [proses, setProses] = useState(false);
  const [pesan, setPesan] = useState<string | null>(null);
  const [sisaKunci, setSisaKunci] = useState(0);
  const sedangKirim = useRef(false);
  const siteKey = import.meta.env.VITE_TURNSTILE_SITE_KEY?.trim();
  const captcha = useTurnstile(siteKey);

  // Hitung mundur kunci
  useEffect(() => {
    const tick = () =>
      setSisaKunci(Math.max(0, Math.ceil((bacaGagal().sampai - Date.now()) / 1000)));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  async function kirim(e: FormEvent) {
    e.preventDefault();
    if (sisaKunci > 0 || sedangKirim.current || !email || !password) return;
    sedangKirim.current = true;
    setProses(true);
    setPesan(null);
    let berhasil = false;
    try {
      const hasil = await masuk(email, password, captcha.ambilToken());

      if (hasil.ok) {
        simpanGagal({ jumlah: 0, sampai: 0 });
        if (hasil.akun.harusGantiPassword) {
          await navigate({ to: "/ganti-password", search: { ke }, replace: true });
        } else {
          await navigate({ href: tujuanAman(ke), replace: true });
        }
        berhasil = true;
        return;
      }
      if (hasil.sementara) {
        setPesan(hasil.pesan);
        return;
      }
      const g = bacaGagal();
      const jumlah = (g.jumlah ?? 0) + 1;
      if (jumlah >= MAKS_GAGAL) {
        simpanGagal({ jumlah: 0, sampai: Date.now() + LAMA_KUNCI_MS });
        setSisaKunci(Math.ceil(LAMA_KUNCI_MS / 1000));
        setPesan(`${hasil.pesan} Form dikunci 1 menit karena terlalu banyak percobaan.`);
      } else {
        simpanGagal({ jumlah, sampai: 0 });
        setPesan(hasil.pesan);
      }
      setPassword("");
    } catch {
      setPesan("Gagal memeriksa akun. Periksa koneksi lalu coba masuk lagi.");
    } finally {
      if (!berhasil) captcha.reset();
      sedangKirim.current = false;
      setProses(false);
    }
  }

  const terkunci = sisaKunci > 0;

  return (
    <main
      id="konten-utama"
      tabIndex={-1}
      className="relative grid min-h-dvh place-items-center bg-muted-surface px-4 py-10"
    >
      <div className="pointer-events-none absolute inset-0 batik-kawung batik-op-2" aria-hidden />
      <div className="relative w-full max-w-sm">
        <Link
          to="/"
          className="mb-6 inline-flex min-h-11 items-center gap-1.5 text-sm text-ink-muted hover:text-primary"
        >
          <ArrowLeft className="size-4" /> Kembali ke website
        </Link>

        <div className="rounded-2xl border border-border bg-surface p-6 shadow-elevated sm:p-8">
          <div className="flex items-center gap-3">
            <Logo className="size-12" />
            <div>
              <h1 className="font-heading text-lg font-bold text-ink">Masuk Pengurus</h1>
              <p className="text-xs text-ink-muted">Karang Taruna RW 03 Cipedak</p>
            </div>
          </div>

          {keluarLokal && (
            <p role="status" className="mt-4 text-sm text-ink-muted">
              Kamu sudah keluar di perangkat ini. Sesi di perangkat lain belum tentu berakhir.
            </p>
          )}

          <form onSubmit={kirim} className="mt-6 space-y-4" noValidate>
            <div>
              <label htmlFor="email" className="text-sm font-medium text-ink">
                Username
              </label>
              <input
                id="email"
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                placeholder="mis. nama.belakang"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink outline-none transition focus:border-primary focus:ring-2 focus:ring-ring"
              />
            </div>
            <div>
              <label htmlFor="password" className="text-sm font-medium text-ink">
                Password
              </label>
              <div className="relative mt-1.5">
                <input
                  id="password"
                  type={lihat ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="h-11 w-full rounded-lg border border-border bg-surface pl-3 pr-11 text-sm text-ink outline-none transition focus:border-primary focus:ring-2 focus:ring-ring"
                />
                <button
                  type="button"
                  onClick={() => setLihat((v) => !v)}
                  aria-label={lihat ? "Sembunyikan password" : "Tampilkan password"}
                  aria-pressed={lihat}
                  className="absolute inset-y-0 right-0 grid w-11 place-items-center text-ink-muted hover:text-ink"
                >
                  {lihat ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </div>

            {siteKey && (
              <div>
                <div ref={captcha.wadah} />
                {captcha.gagal && (
                  <p role="status" className="text-sm text-ink-muted">
                    Widget verifikasi tidak tersedia. Form masih bisa dikirim.
                  </p>
                )}
              </div>
            )}

            {pesan && (
              <p
                role="alert"
                className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive"
              >
                {pesan}
              </p>
            )}

            <button
              type="submit"
              disabled={proses || terkunci || !email || !password}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary text-sm font-semibold text-primary-foreground shadow-tile transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {proses && <Loader2 className="size-4 animate-spin" />}
              {terkunci ? `Coba lagi dalam ${sisaKunci} detik` : proses ? "Memeriksa…" : "Masuk"}
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}
