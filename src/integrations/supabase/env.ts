// Variabel publik Vite dipakai di browser. Worker dapat mengambilnya dari runtime.
export function alamatSupabaseRuntime() {
  return process.env.SUPABASE_URL;
}

export function kunciPublikSupabaseRuntime() {
  return process.env.SUPABASE_PUBLISHABLE_KEY;
}

export function alamatSupabase() {
  return import.meta.env?.VITE_SUPABASE_URL || alamatSupabaseRuntime();
}

export function kunciPublikSupabase() {
  return import.meta.env?.VITE_SUPABASE_PUBLISHABLE_KEY || kunciPublikSupabaseRuntime();
}
