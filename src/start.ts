import { createStart, createMiddleware } from "@tanstack/react-start";

import { renderErrorPage } from "./lib/error-page";
import { lampirkanSesiRpc } from "@/lib/otentikasi-rpc";
import { SERVER_FN_BASE } from "./constants/routes";
import { cekPembatas } from "./lib/pembatas.server";

function jalurServerFn(path: string) {
  return path === SERVER_FN_BASE || path.startsWith(SERVER_FN_BASE + "/");
}

/**
 * SEC-01, lapis sementara: server function cuma menerima panggilan RPC resmi dari aplikasi.
 * `pathname` di sini sudah diterjemahkan framework, jadi alamat yang di-encode ikut tertangkap.
 * Header ini bisa dipasang skrip, jadi BUKAN autentikasi. Perbaikan akarnya upgrade TanStack Start.
 */
const tolakServerFnMentah = createMiddleware().server(async ({ request, pathname, next }) => {
  if (jalurServerFn(pathname)) {
    const ditolak = await cekPembatas(request, "serverFn");
    if (ditolak) return ditolak;
  }
  if (
    pathname.startsWith(SERVER_FN_BASE) &&
    (request.headers.get("x-tsr-serverFn") !== "true" ||
      request.headers.get("sec-fetch-mode") === "navigate")
  )
    return new Response("Permintaan ditolak.", {
      status: 403,
      headers: {
        "content-type": "text/plain; charset=utf-8",
        "x-content-type-options": "nosniff",
        "cache-control": "no-store",
      },
    });
  return next();
});

const errorMiddleware = createMiddleware().server(async ({ request, pathname, next }) => {
  try {
    const path = pathname.replace(/\/$/, "");
    if (!jalurServerFn(pathname)) {
      const rute =
        path === "/admin" || path.startsWith("/admin/")
          ? "/admin"
          : path === "/login" || path === "/ganti-password"
            ? path
            : undefined;
      const ditolak = await cekPembatas(request, "publik", rute);
      if (ditolak) return ditolak;
    }
    return await next();
  } catch (error) {
    if (error != null && typeof error === "object" && "statusCode" in error) {
      throw error;
    }
    console.error(error);
    return new Response(renderErrorPage(), {
      status: 500,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  }
});

export const startInstance = createStart(() => ({
  functionMiddleware: [lampirkanSesiRpc],
  requestMiddleware: [tolakServerFnMentah, errorMiddleware],
}));
