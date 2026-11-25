import { Outlet, createFileRoute, redirect } from "@tanstack/react-router";
import { Loader2 } from "lucide-react";

/**
 * Penjaga semua halaman /admin/*.
 * - Dirender di browser saja (ssr: false) karena sesi login tersimpan di browser.
 * - Belum login / profil tidak aktif → dialihkan ke /login (kembali ke halaman tujuan setelah login).
 * - Ini hanya pintu depan; data tetap dijaga RLS di database.
 */
export const Route = createFileRoute("/admin")({
  ssr: false,
  // Layar pending dipakai saat SSR pertama; chunk lazy di sini bisa memutus stream React.
  codeSplitGroupings: [["component"]],
  head: () => ({ meta: [{ name: "robots", content: "noindex, nofollow" }] }),
  beforeLoad: async ({ location }) => {
    const { ambilAkunSaya } = await import("@/services/auth");
    const akun = await ambilAkunSaya();
    if (!akun) {
      // Sebelum hidrasi, mengganti pohon pending admin menjadi form login memicu React #418.
      throw redirect({ to: "/login", search: { ke: location.href }, reloadDocument: true });
    }
    if (akun.harusGantiPassword)
      throw redirect({
        to: "/ganti-password",
        search: { ke: location.href },
        reloadDocument: true,
      });
    return { akun };
  },
  pendingComponent: () => (
    <div className="grid min-h-dvh place-items-center bg-muted-surface">
      <p className="inline-flex items-center gap-2 text-sm text-ink-muted">
        <Loader2 className="size-4 animate-spin" /> Memeriksa akses…
      </p>
    </div>
  ),
  component: () => <Outlet />,
});
