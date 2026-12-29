import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/** Inventaris deklarasi server function dan middleware yang dipasang langsung. */
export function inventarisServerFn(akar) {
  const hasil = [];
  const folder = join(akar, "src/services");
  for (const namaBerkas of readdirSync(folder).sort()) {
    if (!namaBerkas.endsWith(".functions.ts")) continue;
    const file = "src/services/" + namaBerkas;
    const sumber = readFileSync(join(akar, file), "utf8");
    const deklarasi = sumber.split(/(?=export const \w+ = createServerFn\()/).slice(1);
    for (const bagian of deklarasi) {
      const kepala = bagian.slice(0, bagian.indexOf(".handler("));
      const nama = bagian.match(/^export const (\w+)/)[1];
      const metode = kepala.match(/method:\s*"(GET|POST)"/)?.[1];
      if (!metode) throw new Error("Metode server function tidak terbaca: " + nama);
      const penjaga = kepala.match(/\.middleware\(\[(\w+)\]\)/)?.[1] ?? null;
      hasil.push({ file, nama, metode, penjaga });
    }
  }
  return hasil;
}
