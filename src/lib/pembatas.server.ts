type Kelompok = "media" | "berkas";
type Pembatas = { limit(input: { key: string }): Promise<{ success: boolean }> };
type Env = { BATAS_MEDIA?: Pembatas; BATAS_BERKAS?: Pembatas };

export async function cekPembatas(request: Request, kelompok: Kelompok) {
  // Nitro menerima binding Worker di sini. Dev server biasa tidak punya binding.
  const { __env__: env } = globalThis as typeof globalThis & { __env__?: Env };
  const binding = kelompok === "media" ? env?.BATAS_MEDIA : env?.BATAS_BERKAS;
  const ip = request.headers.get("CF-Connecting-IP");
  if (!binding || !ip) return null;
  const { success } = await binding.limit({ key: `${kelompok}:${ip}` });
  if (success) return null;
  return new Response(null, { status: 429, headers: { "Cache-Control": "no-store" } });
}
