import { alamatSupabase } from "@/integrations/supabase/env";
import { AsyncLocalStorage } from "node:async_hooks";

const nonceRequest = new AsyncLocalStorage<string>();

export function buatNonceKeamanan() {
  return btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))));
}

export function denganNonceKeamanan<T>(nonce: string, jalankan: () => T) {
  return nonceRequest.run(nonce, jalankan);
}

export function nonceKeamanan() {
  return nonceRequest.getStore();
}

function kebijakanKonten(nonce: string) {
  const url = alamatSupabase();
  const asal = url && URL.canParse(url) ? new URL(url) : null;
  const supabase = asal && ["http:", "https:"].includes(asal.protocol) ? " " + asal.origin : "";
  const b2 = "https://s3.us-west-004.backblazeb2.com";
  const tantangan = "https://challenges.cloudflare.com";
  return [
    "default-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    `script-src 'self' 'nonce-${nonce}' 'wasm-unsafe-eval' ${tantangan} https://static.cloudflareinsights.com`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob:${supabase} https://katar-rw03.ukktrw03cipedak.workers.dev ${b2}`,
    `media-src 'self' blob: ${b2}`,
    `connect-src 'self'${supabase} ${b2} https://cloudflareinsights.com`,
    [
      "frame-src",
      "https://www.youtube-nocookie.com",
      "https://www.instagram.com",
      "https://www.tiktok.com",
      "https://www.google.com",
      "https://google.com",
      "https://maps.google.com",
      "https://www.google.co.id",
      "https://google.co.id",
      "https://maps.google.co.id",
      tantangan,
    ].join(" "),
  ].join("; ");
}

export function pasangHeaderKeamanan(response: Response, nonce: string) {
  const headers = new Headers(response.headers);
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "strict-origin");
  headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=()");
  headers.set("Strict-Transport-Security", "max-age=31536000");
  if (headers.get("Content-Type")?.split(";")[0].trim().toLowerCase() === "text/html") {
    headers.set("X-Frame-Options", "DENY");
    headers.set("Content-Security-Policy-Report-Only", kebijakanKonten(nonce));
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
