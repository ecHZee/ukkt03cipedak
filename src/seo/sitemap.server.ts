import { alamatSupabaseRuntime, kunciPublikSupabaseRuntime } from "@/integrations/supabase/env";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { SITE } from "@/constants/site";
import { buildSitemapXml, entriKonten, robotsTxt } from "./sitemap";
import { simpanDataAnonim } from "@/services/daftar-publik.server";

export async function ambilEntriSitemap(db: SupabaseClient<Database>, signal?: AbortSignal) {
  const ukuran = 500;
  async function ambilSemua(tabel: "bidang" | "berita" | "kegiatan" | "album") {
    const hasil: { slug: string; updated_at?: string }[] = [];
    for (let awal = 0; ; awal += ukuran) {
      const q =
        tabel === "bidang"
          ? db.from(tabel).select("slug")
          : db.from(tabel).select("slug,updated_at").eq("status", "terbit").eq("is_dummy", false);
      if (signal) q.abortSignal(signal);
      const { data, error } = await q.order("id").range(awal, awal + ukuran - 1);
      if (error || !data) throw new Error("Sitemap belum dapat dimuat.");
      hasil.push(...data);
      if (data.length < ukuran) return hasil;
    }
  }

  const hasil = await Promise.all(
    (["bidang", "berita", "kegiatan", "album"] as const).map(ambilSemua),
  );
  return hasil.flatMap((data, i) =>
    entriKonten((["program", "berita", "kegiatan", "galeri"] as const)[i], data),
  );
}
export async function layaniSeo(request: Request) {
  const path = new URL(request.url).pathname;
  if (path !== "/sitemap.xml" && path !== "/robots.txt") return null;
  const headers = new Headers({
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  });
  if (!["GET", "HEAD"].includes(request.method))
    return new Response(null, {
      status: 405,
      headers: { ...Object.fromEntries(headers), Allow: "GET, HEAD" },
    });
  let body: string;
  if (path === "/robots.txt") {
    headers.set("Content-Type", "text/plain; charset=utf-8");
    body = robotsTxt(SITE.url);
  } else {
    headers.set("Content-Type", "application/xml; charset=utf-8");
    try {
      body = await simpanDataAnonim(request, "sitemap", async (signal) => {
        // Selalu anonim: Authorization/cookie pemanggil tidak dapat memperluas isi sitemap.
        const db = createClient<Database>(alamatSupabaseRuntime()!, kunciPublikSupabaseRuntime()!, {
          auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
        });
        return buildSitemapXml(SITE.url, await ambilEntriSitemap(db, signal));
      });
    } catch {
      return new Response(request.method === "HEAD" ? null : "Sitemap sementara tidak tersedia.", {
        status: 503,
        headers: { ...Object.fromEntries(headers), "Content-Type": "text/plain; charset=utf-8" },
      });
    }
  }
  return new Response(request.method === "HEAD" ? null : body, { headers });
}
