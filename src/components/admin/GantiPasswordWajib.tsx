import { useState, type FormEvent } from "react";
import { useRouter } from "@tanstack/react-router";
import { KeyRound, Loader2 } from "lucide-react";
import { akhiriSesiPerangkatLain, keluar, PESAN_PERANGKAT_LAIN } from "@/services/auth";
import { cekPasswordPribadi } from "@/lib/password-akun";
import { gantiPasswordAwalFn } from "@/services/password.functions";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

/**
 * Popup wajib ganti password saat login pertama (password awal dibuat acak oleh Super Admin).
 * Tidak bisa ditutup; satu-satunya jalan keluar selain mengganti password adalah tombol Keluar.
 */
export function GantiPasswordWajib({ nama, username }: { nama: string; username: string | null }) {
  const router = useRouter();
  const [lama, setLama] = useState("");
  const [peringatanSesi, setPeringatanSesi] = useState(false);
  const [pw, setPw] = useState("");
  const [ulang, setUlang] = useState("");
  const [proses, setProses] = useState(false);
  const [pesan, setPesan] = useState<string | null>(null);
  const [sedangKeluar, setSedangKeluar] = useState(false);

  async function simpan(e: FormEvent) {
    e.preventDefault();
    if (proses || sedangKeluar || peringatanSesi || !lama) return;
    setProses(true);
    setPesan(null);
    try {
      const masalah =
        (await cekPasswordPribadi(pw, username)) ??
        (pw !== ulang ? "Ulangi password tidak sama." : null);
      if (masalah) return setPesan(masalah);
      await gantiPasswordAwalFn({ data: { password: pw, password_lama: lama } });
      setLama("");
      setPw("");
      setUlang("");
      if (!(await akhiriSesiPerangkatLain())) {
        setPeringatanSesi(true);
        return;
      }
      await router.invalidate(); // muat ulang data akun → popup hilang
    } catch (err) {
      setPesan((err as Error).message);
    } finally {
      setProses(false);
    }
  }

  const kelasInput =
    "mt-1.5 h-11 w-full rounded-lg border border-border bg-surface px-3 text-sm text-ink outline-none transition focus:border-primary focus:ring-2 focus:ring-ring";

  return (
    <Dialog open>
      <DialogContent
        data-admin-dialog
        className="z-[100] max-h-[90dvh] w-[calc(100%-2rem)] max-w-sm overflow-y-auto rounded-2xl bg-surface p-6 [&>button]:hidden"
        onEscapeKeyDown={(e) => e.preventDefault()}
        onInteractOutside={(e) => e.preventDefault()}
      >
        <form onSubmit={simpan} className="w-full">
          <div className="grid size-11 place-items-center rounded-xl bg-accent/15 text-accent-foreground">
            <KeyRound className="size-5" />
          </div>
          <DialogTitle className="mt-4 font-heading text-lg font-bold text-ink">
            Halo {nama}, buat password barumu
          </DialogTitle>
          <DialogDescription className="mt-1 text-sm text-ink-muted">
            Password awal hanya untuk masuk pertama kali. Buat password pribadi minimal 10 karakter,
            gabungan huruf dan angka.
          </DialogDescription>

          {peringatanSesi ? (
            <div className="mt-5 space-y-3">
              <p role="status" className="text-sm text-ink">
                Password berhasil diganti. {PESAN_PERANGKAT_LAIN}
              </p>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="min-h-11 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground"
              >
                Lanjut
              </button>
            </div>
          ) : (
            <>
              <label htmlFor="pw-sementara" className="mt-5 block text-sm font-medium text-ink">
                Password sementara
              </label>
              <input
                id="pw-sementara"
                type="password"
                autoComplete="current-password"
                required
                maxLength={72}
                value={lama}
                onChange={(e) => setLama(e.target.value)}
                className={kelasInput}
              />
              <label htmlFor="pw-baru" className="mt-3 block text-sm font-medium text-ink">
                Password baru
              </label>
              <input
                id="pw-baru"
                type="password"
                autoComplete="new-password"
                value={pw}
                onChange={(e) => setPw(e.target.value)}
                className={kelasInput}
              />
              <label htmlFor="pw-ulang" className="mt-3 block text-sm font-medium text-ink">
                Ulangi password baru
              </label>
              <input
                id="pw-ulang"
                type="password"
                autoComplete="new-password"
                value={ulang}
                onChange={(e) => setUlang(e.target.value)}
                className={kelasInput}
              />

              {pesan && (
                <p
                  role="alert"
                  className="mt-3 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive"
                >
                  {pesan}
                </p>
              )}

              <button
                type="submit"
                disabled={proses || sedangKeluar || !lama || !pw || !ulang}
                className="mt-5 inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary text-sm font-semibold text-primary-foreground shadow-tile transition hover:bg-primary/90 disabled:opacity-60"
              >
                {proses && <Loader2 className="size-4 animate-spin" />}
                Simpan password
              </button>
              <button
                type="button"
                disabled={proses || sedangKeluar}
                onClick={async () => {
                  setSedangKeluar(true);
                  setPesan(null);
                  const hasil = await keluar();
                  if (hasil.ok) {
                    window.location.replace(
                      hasil.semuaPerangkat ? "/login" : "/login?keluarLokal=true",
                    );
                    return;
                  }
                  setPesan("Sesi belum dapat dihapus. Coba keluar lagi.");
                  setSedangKeluar(false);
                }}
                className="mt-2 w-full text-center text-xs text-ink-muted hover:text-ink"
              >
                Keluar dulu
              </button>
            </>
          )}
        </form>
      </DialogContent>
    </Dialog>
  );
}
