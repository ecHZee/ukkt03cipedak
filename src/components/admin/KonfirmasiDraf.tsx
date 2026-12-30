import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export function KonfirmasiDraf({
  buka,
  terbit,
  fokus,
  tutup,
  simpan,
}: {
  buka: boolean;
  terbit: boolean;
  fokus: () => void;
  tutup: () => void;
  simpan: () => void;
}) {
  return (
    <AlertDialog open={buka} onOpenChange={(open) => !open && tutup()}>
      <AlertDialogContent
        data-admin-dialog
        className="max-w-[calc(100%-2rem)] sm:max-w-lg"
        onCloseAutoFocus={(e) => {
          e.preventDefault();
          fokus();
        }}
      >
        <AlertDialogHeader>
          <AlertDialogTitle>{terbit ? "Tarik ke draf?" : "Kembalikan ke draf?"}</AlertDialogTitle>
          <AlertDialogDescription>
            {terbit
              ? "Setelah disimpan sebagai draf, konten ini tidak lagi tampil untuk umum."
              : "Setelah disimpan sebagai draf, konten ini keluar dari antrean persetujuan."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Batal</AlertDialogCancel>
          <AlertDialogAction onClick={simpan}>Simpan sebagai draf</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
