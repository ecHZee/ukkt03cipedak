// scripts/test-metadata-lokasi.mjs. Semua berkas dibuat di memori, koordinatnya nol.
import assert from "node:assert/strict";
import test from "node:test";
import { muatTypescript } from "./helpers/muat-typescript.mjs";

const { bersihkanVideoLokasi, kosongkanLokasi, lokasiDiVideo, metadataDiWebp, PESAN_LOKASI } =
  await muatTypescript("src/lib/metadata-lokasi.ts");

const huruf = (s) => Buffer.from(s, "latin1");
const u32 = (n) => {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n);
  return b;
};
const kotak = (tipe, ...isi) => {
  const b = Buffer.concat(isi);
  return Buffer.concat([u32(8 + b.length), huruf(tipe), b]);
};
const pembaca = (berkas) => {
  const baca = async (a, z) => {
    baca.byte += z - a;
    return new Uint8Array(berkas.subarray(a, z));
  };
  baca.byte = 0;
  return baca;
};
const periksa = (berkas) => lokasiDiVideo(pembaca(berkas), berkas.length);

const KOORDINAT = "+00.0000+000.0000/";
const ftyp = kotak("ftyp", huruf("isom"), u32(0), huruf("isom"));
const mvhd = kotak("mvhd", Buffer.alloc(100));
const mdat = kotak("mdat", Buffer.alloc(5000, 7));
const trak = (...isi) => kotak("trak", kotak("tkhd", Buffer.alloc(84)), ...isi);
const bersih = kotak("moov", mvhd, trak());
const berlokasi = {
  "udta ©xyz": kotak("moov", mvhd, trak(), kotak("udta", kotak("\xa9xyz", huruf(KOORDINAT)))),
  "udta loci": kotak("moov", mvhd, kotak("udta", kotak("loci", Buffer.alloc(24)))),
  "meta Apple": kotak(
    "moov",
    mvhd,
    kotak("meta", kotak("keys", huruf("mdtacom.apple.quicktime.location.ISO6709"))),
  ),
  "udta di dalam trak": kotak(
    "moov",
    mvhd,
    trak(kotak("udta", kotak("\xa9xyz", huruf(KOORDINAT)))),
  ),
};

test("Lokasi ditemukan, baik moov di awal maupun di akhir", async () => {
  for (const [nama, moov] of Object.entries(berlokasi)) {
    assert.equal(await periksa(Buffer.concat([ftyp, moov, mdat])), true, `${nama}, di awal`);
    assert.equal(await periksa(Buffer.concat([ftyp, mdat, moov])), true, `${nama}, di akhir`);
  }
  const xmp = kotak("uuid", Buffer.alloc(16), huruf("exif:GPSLatitude"));
  assert.equal(await periksa(Buffer.concat([ftyp, bersih, mdat, xmp])), true, "XMP di luar moov");
  const mebx = kotak(
    "moov",
    mvhd,
    trak(kotak("mdia", kotak("stsd", u32(0), u32(1), kotak("mebx", Buffer.alloc(8))))),
  );
  assert.equal(await periksa(Buffer.concat([ftyp, mebx, mdat])), true, "track mebx");
  await assert.rejects(
    () =>
      bersihkanVideoLokasi(new File([ftyp, mebx, mdat], "uji.mov", { type: "video/quicktime" })),
    { message: PESAN_LOKASI },
  );
});
test("Video bersih diterima tanpa membaca isi videonya", async () => {
  const besar = kotak("mdat", Buffer.alloc(20 * 1024 * 1024, 7));
  const berkas = Buffer.concat([ftyp, besar, bersih]);
  const baca = pembaca(berkas);
  assert.equal(await lokasiDiVideo(baca, berkas.length), false);
  assert.ok(baca.byte < 1024, `membaca ${baca.byte} byte`);
  // Kata "loci" di dalam teks biasa bukan kotak lokasi.
  const judul = kotak("moov", mvhd, kotak("udta", kotak("name", huruf("genius loci"))));
  assert.equal(await periksa(Buffer.concat([ftyp, judul, mdat])), false);
});
test("Ukuran 64-bit dan ukuran sampai akhir berkas ditangani", async () => {
  const isi = Buffer.alloc(3000, 7);
  const panjang = Buffer.alloc(8);
  panjang.writeBigUInt64BE(BigInt(16 + isi.length));
  const mdat64 = Buffer.concat([u32(1), huruf("mdat"), panjang, isi]);
  assert.equal(await periksa(Buffer.concat([ftyp, mdat64, berlokasi["udta ©xyz"]])), true);
  assert.equal(await periksa(Buffer.concat([ftyp, bersih, u32(0), huruf("mdat"), isi])), false);
});
test("Struktur rusak atau tidak wajar ditolak, bukan diloloskan", async () => {
  const banyak = Array.from({ length: 40 }, () => kotak("free"));
  for (const [nama, berkas] of Object.entries({
    "tanpa moov": Buffer.concat([ftyp, mdat]),
    "ukuran terlalu kecil": Buffer.concat([ftyp, u32(4), huruf("moov")]),
    "ukuran melewati akhir": Buffer.concat([ftyp, u32(9999), huruf("moov")]),
    "anak moov rusak": Buffer.concat([ftyp, kotak("moov", u32(9999), huruf("trak")), mdat]),
    "sisa terpotong": Buffer.concat([ftyp, bersih, Buffer.alloc(3)]),
    "kotak terlalu banyak": Buffer.concat([ftyp, ...banyak, bersih]),
  }))
    await assert.rejects(() => periksa(berkas), /tidak bisa diperiksa/, nama);
  const raksasa = Buffer.concat([u32(17 * 1024 * 1024), huruf("moov"), Buffer.alloc(8)]);
  await assert.rejects(
    () => lokasiDiVideo(async (a, z) => new Uint8Array(raksasa.subarray(a, z)), 20 * 1024 * 1024),
    /tidak bisa diperiksa/,
  );
});
test("Pembersihan di browser menghapus lokasi tanpa menggeser isi video", async () => {
  for (const [nama, moov] of Object.entries(berlokasi)) {
    const hasil = Buffer.from(kosongkanLokasi(new Uint8Array(moov)));
    assert.equal(hasil.length, moov.length, nama);
    assert.ok(!hasil.includes(huruf(KOORDINAT)), nama);
    assert.equal(await periksa(Buffer.concat([ftyp, hasil, mdat])), false, nama);
    assert.ok(hasil.includes(mvhd), `${nama}: mvhd ikut rusak`);
  }
  for (const susunan of [
    [ftyp, berlokasi["udta ©xyz"], mdat],
    [ftyp, mdat, berlokasi["udta ©xyz"]],
  ]) {
    const awal = Buffer.concat(susunan);
    const bersih = await bersihkanVideoLokasi(new File([awal], "uji.mp4", { type: "video/mp4" }));
    const hasil = Buffer.from(await bersih.arrayBuffer());
    assert.equal(hasil.length, awal.length);
    assert.equal(await periksa(hasil), false);
    assert.equal(hasil.includes(huruf(KOORDINAT)), false);
    assert.equal(hasil.indexOf(mdat), awal.indexOf(mdat));
  }
});
test("WebP dengan EXIF atau XMP ditolak, WebP biasa diterima", async () => {
  const potong = (tipe, isi) => {
    const n = Buffer.alloc(4);
    n.writeUInt32LE(isi.length);
    return Buffer.concat([huruf(tipe), n, isi, Buffer.alloc(isi.length % 2)]);
  };
  const webp = (...p) => {
    const isi = Buffer.concat(p);
    const n = Buffer.alloc(4);
    n.writeUInt32LE(4 + isi.length);
    return Buffer.concat([huruf("RIFF"), n, huruf("WEBP"), isi]);
  };
  const cek = (b) => metadataDiWebp(pembaca(b), b.length);
  const gambar = potong("VP8 ", Buffer.alloc(301, 7));
  assert.equal(await cek(webp(gambar)), false);
  assert.equal(
    await cek(webp(potong("VP8X", Buffer.alloc(10)), gambar, potong("EXIF", huruf("x")))),
    true,
  );
  assert.equal(await cek(webp(gambar, potong("XMP ", huruf("xy")))), true);
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.alloc(60)]);
  await assert.rejects(() => cek(png), /tidak bisa diperiksa/);
});

test("B2 tiruan memverifikasi MP4 dan MOV lewat Range sebelum CopyObject", async () => {
  let berkas;
  let mime;
  let salinan = 0;
  const etag = '"etag-fixture"';
  class B2Palsu {
    async fetch(_url, { method, headers }) {
      if (method === "HEAD") {
        return new Response(null, {
          headers: { "content-type": mime, "content-length": String(berkas.length), etag },
        });
      }
      if (method === "PUT") {
        assert.equal(headers["x-amz-copy-source-if-match"], etag);
        salinan++;
        return new Response("<CopyObjectResult/>");
      }
      assert.equal(method, "GET");
      assert.equal(headers["If-Match"], etag);
      const [, awal, akhir] = /^bytes=(\d+)-(\d+)$/.exec(headers.Range);
      const isi = berkas.subarray(Number(awal), Number(akhir) + 1);
      return new Response(isi, {
        status: 206,
        headers: {
          "content-range": `bytes ${awal}-${akhir}/${berkas.length}`,
          "content-length": String(isi.length),
        },
      });
    }
  }
  const env = {
    B2_KEY_ID: "fixture",
    B2_APPLICATION_KEY: "fixture",
    B2_BUCKET: "katar-rw03-media",
    B2_ENDPOINT: "https://s3.us-west-004.backblazeb2.com",
  };
  const sebelum = Object.fromEntries(Object.keys(env).map((kunci) => [kunci, process.env[kunci]]));
  try {
    Object.assign(process.env, env);
    const { finalkanObjekB2 } = await muatTypescript("src/services/b2.server.ts", {
      aws4fetch: { AwsClient: B2Palsu },
    });
    for (const [tipe, ext] of [
      ["video/mp4", "mp4"],
      ["video/quicktime", "mov"],
    ]) {
      mime = tipe;
      const finalkan = () =>
        finalkanObjekB2({
          staging_path: `galeri/staging/uji.${ext}`,
          final_path: `galeri/umum/uji.${ext}`,
          mime,
          ukuran_bytes: berkas.length,
          thumb_bytes: null,
        });
      const moov = berlokasi["udta ©xyz"];
      for (const isi of [
        [ftyp, moov, mdat],
        [ftyp, mdat, moov],
      ]) {
        berkas = Buffer.concat(isi);
        const jumlahSebelum = salinan;
        await assert.rejects(finalkan, { message: PESAN_LOKASI });
        assert.equal(salinan, jumlahSebelum);
      }
      berkas = Buffer.concat([ftyp, mdat, bersih]);
      await finalkan();
    }
    assert.equal(salinan, 2);
  } finally {
    for (const [kunci, nilai] of Object.entries(sebelum)) {
      if (nilai === undefined) delete process.env[kunci];
      else process.env[kunci] = nilai;
    }
  }
});
