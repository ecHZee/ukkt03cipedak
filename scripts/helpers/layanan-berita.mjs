import { muatTypescript } from "./muat-typescript.mjs";

export async function muatLayananBerita() {
  const [lib, server, foto] = await Promise.all([
    muatTypescript("src/lib/berita-admin.ts"),
    muatTypescript("src/services/berita-admin.server.ts"),
    muatTypescript("src/services/foto-profil.server.ts"),
  ]);
  return { lib, server, foto };
}
