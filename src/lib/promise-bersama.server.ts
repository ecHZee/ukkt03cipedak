const BATAS_TUNGGU_MS = 10_000;

export function signalTenggat(klien: AbortSignal, batasMs = BATAS_TUNGGU_MS) {
  return AbortSignal.any([klien, AbortSignal.timeout(batasMs)]);
}

export function tungguSampaiAbort<T>(hasil: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const lepas = () => signal.removeEventListener("abort", batal);
    const batal = () => {
      lepas();
      reject(signal.reason);
    };
    signal.addEventListener("abort", batal, { once: true });
    void hasil.then(
      (nilai) => {
        lepas();
        resolve(nilai);
      },
      (galat) => {
        lepas();
        reject(galat);
      },
    );
    if (signal.aborted) batal();
  });
}

/** Pekerjaan memakai konteks pemilik. Penunggu yang masih aktif boleh mengambil ulang sekali. */
export async function gabungSementara<T>(
  proses: Map<string, Promise<T>>,
  kunci: string,
  klien: AbortSignal,
  ambil: (signal: AbortSignal) => Promise<T>,
  opsi: { simpan?: (hasil: T) => void; batasMs?: number } = {},
): Promise<T> {
  const tenggat = () => signalTenggat(klien, opsi.batasMs);
  const mulai = () => {
    const signal = tenggat();
    const hasil = tungguSampaiAbort(
      Promise.resolve().then(() => {
        signal.throwIfAborted();
        return ambil(signal);
      }),
      signal,
    )
      .then((nilai) => {
        signal.throwIfAborted();
        if (proses.get(kunci) === hasil) opsi.simpan?.(nilai);
        return nilai;
      })
      .finally(() => {
        if (proses.get(kunci) === hasil) proses.delete(kunci);
      });
    proses.set(kunci, hasil);
    return hasil;
  };
  klien.throwIfAborted();
  const sedang = proses.get(kunci);
  if (!sedang) return mulai();

  try {
    // Tenggat penunggu tetap berjalan bila runtime menghentikan konteks pemilik.
    return await tungguSampaiAbort(sedang, tenggat());
  } catch {
    klien.throwIfAborted();
    if (proses.get(kunci) === sedang) proses.delete(kunci);
    const pengganti = proses.get(kunci);
    return pengganti ? tungguSampaiAbort(pengganti, tenggat()) : mulai();
  }
}
