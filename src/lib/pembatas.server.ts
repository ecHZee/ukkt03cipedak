const bindingPembatas = {
  media: "BATAS_MEDIA",
  berkas: "BATAS_BERKAS",
  publik: "BATAS_PUBLIK",
  serverFn: "BATAS_SERVER_FN",
} as const;

type Kelompok = keyof typeof bindingPembatas;
type Pembatas = { limit(input: { key: string }): Promise<{ success: boolean }> };
type Env = Partial<Record<(typeof bindingPembatas)[Kelompok], Pembatas>>;

export async function cekPembatas(request: Request, kelompok: Kelompok, rute?: string) {
  // Nitro menerima binding Worker di sini. Dev server biasa tidak punya binding.
  const { __env__: env } = globalThis as typeof globalThis & { __env__?: Env };
  const binding = env?.[bindingPembatas[kelompok]];
  const ip = request.headers.get("CF-Connecting-IP");
  if (!binding || !ip) return null;
  const { success } = await binding.limit({
    key: rute ? `${kelompok}:${rute}:${ip}` : `${kelompok}:${ip}`,
  });
  if (success) return null;
  return new Response("Terlalu banyak permintaan. Silakan coba lagi sebentar lagi.", {
    status: 429,
    headers: {
      "Cache-Control": "no-store",
      "Content-Type": "text/plain; charset=utf-8",
      "Retry-After": "60",
    },
  });
}
