import { Button } from "@/components/ui/button";

export function PaginasiPublik({
  halaman = 1,
  adaBerikut,
  pindah,
}: {
  halaman?: number;
  adaBerikut: boolean;
  pindah: (halaman: number | undefined) => void;
}) {
  if (halaman === 1 && !adaBerikut) return null;
  return (
    <nav
      aria-label="Halaman daftar"
      className="mt-8 flex flex-wrap items-center justify-center gap-3"
    >
      <Button
        type="button"
        variant="outline"
        disabled={halaman === 1}
        onClick={() => pindah(halaman > 2 ? halaman - 1 : undefined)}
      >
        Sebelumnya
      </Button>
      <span aria-live="polite" className="text-sm tabular-nums">
        Halaman {halaman}
      </span>
      <Button
        type="button"
        variant="outline"
        disabled={!adaBerikut}
        onClick={() => pindah(halaman + 1)}
      >
        Berikutnya
      </Button>
    </nav>
  );
}
