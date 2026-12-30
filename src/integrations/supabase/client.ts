import { createClient } from "@supabase/supabase-js";
import type { Database } from "./types";
import { alamatSupabase, kunciPublikSupabase } from "./env";

function createSupabaseClient() {
  const SUPABASE_URL = alamatSupabase();
  const SUPABASE_PUBLISHABLE_KEY = kunciPublikSupabase();

  if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) {
    const missing = [
      ...(!SUPABASE_URL ? ["SUPABASE_URL"] : []),
      ...(!SUPABASE_PUBLISHABLE_KEY ? ["SUPABASE_PUBLISHABLE_KEY"] : []),
    ];
    const message = `Missing Supabase environment variable(s): ${missing.join(", ")}. Configure the Supabase URL and publishable key.`;
    console.error(`[Supabase] ${message}`);
    throw new Error(message);
  }

  // Gunakan kunci bawaan SDK agar sesi dari versi sebelumnya tetap terbaca.
  const storageKey = "sb-" + new URL(SUPABASE_URL).hostname.split(".")[0] + "-auth-token";
  const penyimpanan = typeof window === "undefined" ? undefined : window.localStorage;
  const penandaKeluar = storageKey + "-keluar-lokal";
  let dibersihkan = false;
  const storage = penyimpanan && {
    getItem(kunci: string) {
      if (dibersihkan || (kunci === storageKey && penyimpanan.getItem(penandaKeluar))) return null;
      return penyimpanan.getItem(kunci);
    },
    setItem(kunci: string, nilai: string) {
      if (dibersihkan) return;
      if (kunci === storageKey) penyimpanan.removeItem(penandaKeluar);
      penyimpanan.setItem(kunci, nilai);
    },
    removeItem: (kunci: string) => penyimpanan.removeItem(kunci),
  };

  const client = createClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: { storageKey, storage, persistSession: true, autoRefreshToken: true },
  });

  async function hapusSesiLokal() {
    if (!penyimpanan) return;
    // Cegah refresh yang masih berjalan menulis ulang sesi klien ini.
    dibersihkan = true;
    penyimpanan.setItem(penandaKeluar, "1");
    await client.auth.stopAutoRefresh();
    for (const kunci of [storageKey, storageKey + "-code-verifier", storageKey + "-user"]) {
      penyimpanan.removeItem(kunci);
    }
    // Dengan storage kosong, SDK menerbitkan SIGNED_OUT tanpa request logout lagi.
    await client.auth.signOut({ scope: "local" });
  }

  return { client, hapusSesiLokal };
}

type Supabase = ReturnType<typeof createSupabaseClient>["client"];
let _supabase: ReturnType<typeof createSupabaseClient> | undefined;

// Import the supabase client like this:
// import { supabase } from "@/integrations/supabase/client";
export const supabase = new Proxy({} as Supabase, {
  get(_, prop, receiver) {
    _supabase ??= createSupabaseClient();
    return Reflect.get(_supabase.client, prop, receiver);
  },
});

export async function hapusSesiSupabaseLokal() {
  _supabase ??= createSupabaseClient();
  await _supabase.hapusSesiLokal();
}
