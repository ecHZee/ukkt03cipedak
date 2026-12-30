import { alamatSupabaseRuntime, kunciPublikSupabaseRuntime } from "@/integrations/supabase/env";
import { createClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { pathArsip } from "@/lib/hari20-admin";
export async function layaniDokumen(request: Request) {
  const h = {
    "Cache-Control": "no-store",
    "CDN-Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
  };
  const id = new URL(request.url).pathname.slice("/berkas/dokumen/".length);
  if (!["GET", "HEAD"].includes(request.method))
    return new Response(null, { status: 405, headers: h });
  if (!/^[0-9a-f-]{36}$/.test(id))
    return new Response("Dokumen tidak tersedia.", { status: 404, headers: h });
  try {
    const db = createClient(alamatSupabaseRuntime()!, kunciPublikSupabaseRuntime()!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const r = await db
      .from("dokumen")
      .select("storage_path,judul,ukuran_bytes")
      .eq("id", id)
      .eq("status", "terbit")
      .eq("akses", "publik")
      .maybeSingle();
    if (r.error) throw new Error("Gangguan izin");
    if (!r.data?.storage_path || !pathArsip(r.data.storage_path))
      return new Response("Dokumen tidak tersedia.", { status: 404, headers: h });
    const headers = new Headers({
      ...h,
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(r.data.judul)}.pdf`,
    });
    if (r.data.ukuran_bytes != null) headers.set("Content-Length", String(r.data.ukuran_bytes));
    if (request.method === "HEAD") return new Response(null, { headers });

    const file = await supabaseAdmin.storage
      .from("dokumen-internal")
      .download(r.data.storage_path.slice(7))
      .asStream();
    if (file.error) throw new Error("Gangguan berkas");
    return new Response(file.data, { headers });
  } catch {
    return new Response("Dokumen belum dapat dibuka. Coba lagi.", { status: 503, headers: h });
  }
}
