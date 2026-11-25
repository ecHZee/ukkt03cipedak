import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const gantiPasswordAwalFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ password: z.string().max(72) }))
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
    });
  });
