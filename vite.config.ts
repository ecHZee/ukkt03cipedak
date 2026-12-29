// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - tanstackStart, viteReact, tailwindcss, tsConfigPaths, nitro (build-only using cloudflare as a default target),
//     componentTagger (dev-only), VITE_* env injection, @ path alias, React/TanStack dedupe,
//     error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { SERVER_FN_BASE } from "./src/constants/routes";

export default defineConfig({
  plugins: [
    {
      name: "katar:validasi-url-situs",
      apply: "build",
      configResolved({ mode, env }) {
        if (mode !== "production") return;
        const alamat = env.VITE_SITE_URL?.trim() ?? "";
        if (
          !URL.canParse(alamat) ||
          new URL(alamat).protocol !== "https:" ||
          alamat.toLowerCase().includes("localhost")
        ) {
          throw new Error("Build produksi membutuhkan VITE_SITE_URL HTTPS tanpa localhost.");
        }
      },
    },
  ],
  vite: { server: { host: "127.0.0.1" } },
  tanstackStart: {
    importProtection: { client: { files: ["**/*.server.*"] } },
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server", build: { inlineCss: true } },
    serverFns: { base: SERVER_FN_BASE },
    router: {
      codeSplittingOptions: {
        // Loader halaman lain dimuat saat navigasi; beranda tidak perlu seluruh akses datanya.
        defaultBehavior: [
          ["loader"],
          ["component"],
          ["pendingComponent"],
          ["errorComponent"],
          ["notFoundComponent"],
        ],
      },
    },
  },
});
