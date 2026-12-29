import { useState, type ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import {
  LayoutDashboard,
  Users2,
  Newspaper,
  CalendarRange,
  Images,
  FileText,
  Settings,
  ShieldCheck,
  History,
  LogOut,
  UserRound,
  Menu,
  X,
  BookOpen,
} from "lucide-react";
import { ADMIN_ROUTES } from "@/constants/routes";
import { keluar, type Akun } from "@/services/auth";
import { useAkun } from "@/hooks/use-akun";
import { izinkanKeluarDariForm } from "@/hooks/use-isian-belum-disimpan";
import { Logo } from "@/components/shared/Logo";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

// `boleh`: siapa yang melihat menu ini. Hak akses sebenarnya tetap ditegakkan RLS di database.
const NAV: Array<{
  to: string;
  label: string;
  icon: typeof LayoutDashboard;
  boleh?: (a: Akun) => boolean;
}> = [
  { to: ADMIN_ROUTES.dashboard, label: "Ringkasan", icon: LayoutDashboard },
  { to: "/admin/profil", label: "Profil Saya", icon: UserRound },
  { to: ADMIN_ROUTES.anggota, label: "Pengurus", icon: Users2, boleh: (a) => a.admin },
  { to: ADMIN_ROUTES.berita, label: "Berita", icon: Newspaper, boleh: (a) => a.bolehKontribusi },
  {
    to: ADMIN_ROUTES.kegiatan,
    label: "Kegiatan",
    icon: CalendarRange,
    boleh: (a) => a.bolehKontribusi,
  },
  { to: ADMIN_ROUTES.galeri, label: "Galeri", icon: Images, boleh: (a) => a.bolehKontribusi },
  { to: ADMIN_ROUTES.dokumen, label: "Dokumen", icon: FileText, boleh: (a) => a.bolehKontribusi },
  { to: ADMIN_ROUTES.settings, label: "Pengaturan", icon: Settings, boleh: (a) => a.lintasBidang },
  {
    to: ADMIN_ROUTES.users,
    label: "Akun",
    icon: ShieldCheck,
    boleh: (a) => a.role === "super_admin",
  },
  {
    to: ADMIN_ROUTES.auditLog,
    label: "Log aktivitas",
    icon: History,
    boleh: (a) => a.lintasBidang,
  },
  { to: ADMIN_ROUTES.bantuan, label: "Bantuan", icon: BookOpen },
];

export function AdminShell({
  title,
  description,
  actions,
  children,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const akun = useAkun();
  const nav = NAV.filter((n) => !n.boleh || n.boleh(akun));

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <div className="admin-shell flex min-h-dvh bg-muted-surface">
        {/* Sidebar — desktop */}
        <aside className="hidden lg:flex w-[252px] shrink-0 flex-col border-r border-border bg-sidebar">
          <SidebarHeader />
          <SidebarNav pathname={pathname} nav={nav} />
          <SidebarFooter akun={akun} />
        </aside>

        {/* Sidebar — mobile drawer */}
        <SheetContent
          side="left"
          className="flex w-[min(280px,calc(100%-2rem))] flex-col gap-0 bg-sidebar p-0 [&>button]:hidden"
        >
          <SheetTitle className="sr-only">Menu pengurus</SheetTitle>
          <SheetDescription className="sr-only">
            Navigasi halaman pengelolaan Karang Taruna RW 03.
          </SheetDescription>
          <div className="flex items-center justify-between px-5 h-[64px] border-b border-border">
            <SidebarBrand />
            <SheetClose asChild>
              <button
                type="button"
                aria-label="Tutup menu pengurus"
                className="grid size-11 shrink-0 place-items-center rounded-md"
              >
                <X className="size-5" />
              </button>
            </SheetClose>
          </div>
          <SidebarNav pathname={pathname} nav={nav} onNavigate={() => setOpen(false)} />
          <SidebarFooter akun={akun} />
        </SheetContent>

        <div className="flex min-w-0 flex-1 flex-col">
          {/* Topbar */}
          <header className="sticky top-0 z-30 flex h-[64px] items-center gap-3 border-b border-border bg-surface/90 px-4 backdrop-blur md:px-6">
            <SheetTrigger asChild>
              <button
                type="button"
                aria-label="Buka menu"
                className="grid size-11 place-items-center rounded-md border border-border bg-surface lg:hidden"
              >
                <Menu className="size-4" />
              </button>
            </SheetTrigger>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
                Ruang pengurus · KT RW 03
              </p>
              <h1 className="truncate font-heading text-base font-semibold text-ink sm:text-lg">
                {title}
              </h1>
            </div>
            {actions && <div className="hidden sm:flex shrink-0 gap-2">{actions}</div>}
            <div className="hidden md:block shrink-0 text-right leading-tight">
              <p className="text-sm font-semibold text-ink">{akun.nama}</p>
              <p className="text-[11px] text-ink-muted">{akun.label}</p>
            </div>
          </header>

          <main
            id="konten-utama"
            tabIndex={-1}
            className="flex-1 px-4 py-6 md:px-6 lg:px-8 animate-fade-in"
          >
            {description && <p className="mb-5 max-w-2xl text-sm text-ink-muted">{description}</p>}
            {actions && <div className="mb-5 flex flex-wrap gap-2 sm:hidden">{actions}</div>}
            {children}
          </main>
        </div>
      </div>
    </Sheet>
  );
}

function SidebarBrand() {
  return (
    <div className="flex items-center gap-2.5">
      <Logo />
      <div className="leading-tight">
        <p className="font-heading text-sm font-semibold text-ink">Karang Taruna</p>
        <p className="text-[11px] text-ink-muted">Admin · RW 03</p>
      </div>
    </div>
  );
}
function SidebarHeader() {
  return (
    <div className="flex items-center px-5 h-[64px] border-b border-border">
      <SidebarBrand />
    </div>
  );
}
function SidebarNav({
  pathname,
  nav,
  onNavigate,
}: {
  pathname: string;
  nav: typeof NAV;
  onNavigate?: () => void;
}) {
  return (
    <nav aria-label="Menu pengurus" className="flex-1 overflow-y-auto px-3 py-4">
      <p className="px-2 pb-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-muted">
        Menu
      </p>
      <ul className="space-y-1">
        {nav.map(({ to, label, icon: Icon }) => {
          const active = pathname === to || pathname.startsWith(to + "/");
          return (
            <li key={to}>
              <Link
                to={to}
                onClick={onNavigate}
                className={`group flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  active
                    ? "bg-primary/10 text-primary"
                    : "text-ink hover:bg-muted-surface hover:text-primary"
                }`}
              >
                <Icon className="size-4 shrink-0" />
                <span className="truncate">{label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
function SidebarFooter({ akun }: { akun: Akun }) {
  const [proses, setProses] = useState(false);
  const [pesanKeluar, setPesanKeluar] = useState<string | null>(null);
  return (
    <div className="border-t border-border p-3">
      <div className="px-3 pb-2 leading-tight">
        <p className="truncate text-sm font-semibold text-ink">{akun.nama}</p>
        <p className="truncate text-[11px] text-ink-muted">{akun.label}</p>
      </div>
      <button
        type="button"
        disabled={proses}
        onClick={async () => {
          if (!izinkanKeluarDariForm()) return;
          setProses(true);
          setPesanKeluar(null);
          const hasil = await keluar();
          if (hasil.ok) {
            window.location.replace(hasil.semuaPerangkat ? "/login" : "/login?keluarLokal=true");
            return;
          }
          setPesanKeluar("Sesi belum dapat dihapus. Coba keluar lagi.");
          setProses(false);
        }}
        className="flex min-h-11 w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-ink-muted hover:bg-muted-surface hover:text-ink disabled:opacity-60"
      >
        <LogOut className="size-4" />
        {proses ? "Keluar…" : "Keluar"}
      </button>
      {pesanKeluar && (
        <p role="alert" className="px-3 text-sm text-destructive">
          {pesanKeluar}
        </p>
      )}
    </div>
  );
}
