import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const skemaGantiPasswordAwal = z
  .object({ password: z.string().max(72), password_lama: z.string().min(1).max(72) })
  .strict();

export const gantiPasswordAwalFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: z.input<typeof skemaGantiPasswordAwal>) => {
    const hasil = skemaGantiPasswordAwal.safeParse(input);
    if (!hasil.success)
      throw new Error("Muat ulang halaman, lalu isi password sementara dan password baru.");
    return hasil.data;
  })
  .handler(async ({ context, data }) => {
    const sesi = z.string().uuid().safeParse(context.claims.session_id);
    const token = getRequest().headers.get("authorization");
    if (!sesi.success || !token) throw new Error("Sesi sudah berakhir. Silakan masuk lagi.");
    const marker = context.claims.app_metadata?.katar_reset;
    return (await import("./password.server")).gantiPasswordAwal({
      db: context.supabase,
      id: context.userId,
      sesi: sesi.data,
      reset: typeof marker === "string" ? marker : null,
      token,
      password: data.password,
      passwordLama: data.password_lama,
    });
  });
