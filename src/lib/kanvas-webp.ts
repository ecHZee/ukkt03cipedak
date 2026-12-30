/** Browser tanpa encoder WebP bawaan dapat mengembalikan PNG dari toBlob. */
export async function kanvasWebp(ctx: CanvasRenderingContext2D, kualitas: number) {
  const { canvas } = ctx;
  const asli = await new Promise<Blob | null>((selesai) =>
    canvas.toBlob(selesai, "image/webp", kualitas),
  );
  if (asli?.type === "image/webp" && asli.size) return asli;

  try {
    const { default: enkode } = await import("@jsquash/webp/encode.js");
    const piksel = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const hasil = await enkode(piksel, { quality: kualitas * 100 });
    return new Blob([hasil], { type: "image/webp" });
  } catch {
    throw new Error("Foto gagal diubah ke WebP. Coba muat ulang atau gunakan browser lain.");
  }
}
