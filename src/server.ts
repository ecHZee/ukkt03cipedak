import "./lib/error-capture";

import { SERVER_FN_BASE } from "./constants/routes";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";
import { responsDinamis } from "./lib/respons-dinamis";
import { aturPrioritasBeranda } from "./lib/prioritas-beranda";
import { cekPembatas } from "./lib/pembatas.server";
import {
  buatNonceKeamanan,
  denganNonceKeamanan,
  pasangHeaderKeamanan,
} from "./lib/header-keamanan";

type ServerEntry = {
  fetch: (request: Request, opsi: { inlineCss: boolean }) => Promise<Response> | Response;
};

const halamanDaftar = new Set(["/kegiatan", "/berita", "/galeri", "/arsip"]);

function slugDetailTerlaluPanjang(path: string) {
  const slug = /^\/(?:kegiatan|berita|galeri|program)\/([^/]+)\/?$/.exec(path)?.[1];
  if (!slug) return false;
  try {
    return decodeURIComponent(slug).length > 120;
  } catch {
    return false;
  }
}

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!body.includes('"unhandled":true') || !body.includes('"message":"HTTPError"')) {
    return response;
  }

  console.error(consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`));
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

export default {
  async fetch(request: Request, _env: unknown, ctx: unknown) {
    const nonce = buatNonceKeamanan();
    const amankan = (response: Response) =>
      pasangHeaderKeamanan(
        request.headers.has("Authorization") ? responsDinamis(response) : response,
        nonce,
      );
    try {
      const path = new URL(request.url).pathname;
      if (slugDetailTerlaluPanjang(path)) {
        return amankan(
          responsDinamis(
            new Response(request.method === "HEAD" ? null : "Halaman tidak ditemukan.", {
              status: 404,
              headers: {
                "Content-Type": "text/plain; charset=utf-8",
                "X-Robots-Tag": "noindex, nofollow",
              },
            }),
          ),
        );
      }
      if (path === "/sitemap.xml" || path === "/robots.txt") {
        if (path === "/sitemap.xml") {
          const ditolak = await cekPembatas(request, "publik", path);
          if (ditolak) return amankan(ditolak);
        }
        return amankan((await (await import("./seo/sitemap.server")).layaniSeo(request))!);
      }
      if (path.startsWith("/berkas/dokumen/")) {
        const ditolak = await cekPembatas(request, "berkas");
        if (ditolak) return amankan(ditolak);
        const { layaniDokumen } = await import("./services/dokumen-gateway.server");
        return amankan(await layaniDokumen(request));
      }
      if (path.startsWith("/media/")) {
        const ditolak = await cekPembatas(request, "media");
        if (ditolak) return amankan(ditolak);
      }
      if (path.startsWith("/media/situs/")) {
        const tugas = (ctx ?? request) as { waitUntil?: (p: Promise<unknown>) => void };
        const { layaniFotoBeranda } = await import("./services/foto-beranda.server");
        return amankan(
          await layaniFotoBeranda(request, {
            waitUntil: tugas.waitUntil?.bind(tugas),
          }),
        );
      }
      if (path.startsWith("/media/")) {
        const { layaniMedia } = await import("./services/media-gateway.server");
        // Nitro memanggil fetch(req) dan menempelkan waitUntil pada Request, tanpa argumen ctx.
        const tugas = (ctx ?? request) as { waitUntil?: (p: Promise<unknown>) => void };
        return amankan(await layaniMedia(request, { waitUntil: tugas.waitUntil?.bind(tugas) }));
      }
      const handler = await getServerEntry();
      const response = await denganNonceKeamanan(nonce, () =>
        // Daftar memakai CSS yang sama lewat aset supaya markup 24 kartu tetap ringkas.
        handler.fetch(request, { inlineCss: !halamanDaftar.has(path.replace(/\/$/, "")) }),
      );
      const hasil = responsDinamis(await normalizeCatastrophicSsrResponse(response));
      if (
        path === "/login" ||
        path === "/ganti-password" ||
        path === "/admin" ||
        path.startsWith("/admin/") ||
        path === SERVER_FN_BASE ||
        path.startsWith(`${SERVER_FN_BASE}/`) ||
        hasil.status >= 400
      )
        hasil.headers.set("X-Robots-Tag", "noindex, nofollow");
      return amankan(aturPrioritasBeranda(request, hasil));
    } catch (error) {
      console.error(error);
      return amankan(
        responsDinamis(
          new Response(renderErrorPage(), {
            status: 500,
            headers: {
              "content-type": "text/html; charset=utf-8",
              "X-Robots-Tag": "noindex, nofollow",
            },
          }),
        ),
      );
    }
  },
};
