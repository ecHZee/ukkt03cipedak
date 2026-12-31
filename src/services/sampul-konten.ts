import type { SampulKonten } from "@/domains/konten/types";
import { urlPublik } from "@/services/media-publik";

export function sampulFoto(
  cover: { jenis: string; storage_path: string | null; caption: string | null } | null,
): SampulKonten | null {
  if (cover?.jenis !== "foto" || !cover.storage_path) return null;
  const url = urlPublik("media", cover.storage_path);
  const gateway = /^\/media\/galeri\/(?!staging\/)[a-z0-9-]+\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.webp$/;
  return url && (/^https?:\/\//i.test(url) || gateway.test(url))
    ? { url, caption: cover.caption }
    : null;
}
