import { createMiddleware } from "@tanstack/react-start";
import { requireSupabaseAuth } from "./auth-middleware";

export const requireAkunSiap = createMiddleware({ type: "function" })
  .middleware([requireSupabaseAuth])
  .server(async ({ next, context }) => {
    const { data, error } = await context.supabase.rpc("status_akses_akun");
    if (error) throw new Error("Akses akun belum dapat diperiksa. Coba lagi.");
    if (data === "wajib_ganti") throw new Error("Ganti password sebelum menggunakan layanan ini.");
    if (data !== "aktif") throw new Error("Sesi sudah berakhir. Silakan masuk lagi.");
    return next();
  });
