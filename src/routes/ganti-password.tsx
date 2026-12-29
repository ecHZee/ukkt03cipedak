import { createFileRoute, redirect } from "@tanstack/react-router";
import { GantiPasswordWajib } from "@/components/admin/GantiPasswordWajib";
import { tujuanAman } from "@/lib/tujuan-masuk";

export const Route = createFileRoute("/ganti-password")({
  ssr: false,
  head: () => ({ meta: [{ name: "robots", content: "noindex, nofollow" }] }),
  validateSearch: (s: Record<string, unknown>) => ({
    ke: typeof s.ke === "string" ? s.ke : undefined,
  }),
  beforeLoad: async ({ search }) => {
    const { ambilAkunSaya } = await import("@/services/auth");
    const akun = await ambilAkunSaya();
    const ke = tujuanAman(search.ke);
    if (!akun) throw redirect({ to: "/login", search: { ke }, reloadDocument: true });
    if (!akun.harusGantiPassword) throw redirect({ href: ke, reloadDocument: true });
    return { akun };
  },
  component: Halaman,
});

function Halaman() {
  const { akun } = Route.useRouteContext();
  return (
    <main id="konten-utama" className="min-h-dvh bg-muted-surface">
      <GantiPasswordWajib nama={akun.nama} username={akun.username} />
    </main>
  );
}
