import { createServerFn } from "@tanstack/react-start";
import { requireAkunSiap } from "@/integrations/supabase/akses-akun";
import { formulirKegiatan } from "@/lib/kegiatan-admin";

const layanan = () => import("./kegiatan-admin.server");

export const ruangKegiatanFn = createServerFn({ method: "GET" })
  .middleware([requireAkunSiap])
  .handler(async ({ context }) =>
    (await layanan()).ruangKegiatan(context.supabase, context.userId),
  );

export const simpanKegiatanFn = createServerFn({ method: "POST" })
  .middleware([requireAkunSiap])
  .inputValidator(formulirKegiatan)
  .handler(async ({ context, data }) =>
    (await layanan()).simpanKegiatan(context.supabase, context.userId, data),
  );

export const penyimpananAdminFn = createServerFn({ method: "GET" })
  .middleware([requireAkunSiap])
  .handler(async ({ context }) =>
    (await layanan()).pemakaianPenyimpanan(context.supabase, context.userId),
  );
