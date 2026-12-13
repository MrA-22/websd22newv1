# Pembaruan: Rapor PDF + catatan wali kelas

Paket ini **kumulatif**: sudah memuat absensi (lihat `CATATAN-ABSENSI.md`) + rapor. Timpa file yang sama ke folder `web-sd22`.

## Urutan pemakaian
1. `cd BackEndGo` → `go run .` — tabel baru **`catatan_rapor`** dibuat otomatis (selain `absensi_harian`). Tidak perlu SQL manual.
2. `cd FrontEndNext` → `npm run dev` (tidak ada paket npm baru; memakai jspdf & jspdf-autotable yang sudah ada).
3. Pastikan **Tahun Ajaran** dan **Semester** terisi di menu *Profil Sekolah*; keduanya tampil di rapor dan menjadi
   kunci catatan wali kelas (catatan semester lalu tidak tertimpa saat semester berganti).

## Fitur
- **Menu Rapor** (admin & guru): pilih kelas → tabel siswa dengan rata-rata, peringkat, persentase kehadiran, status catatan.
  Tombol **Catatan** (maks. 500 karakter), **PDF** per siswa, dan **Unduh semua kelas** (satu PDF, satu halaman per siswa).
  Guru hanya bisa kelas yang ia wali (dibatasi di server).
- **Portal orang tua**: tombol **Unduh Rapor** untuk anaknya sendiri.
- **Isi rapor (A4)**: kop sekolah, identitas siswa, tabel nilai + rata-rata + peringkat, rekap kehadiran, catatan wali kelas,
  kolom tanda tangan orang tua / wali kelas / kepala sekolah (nama dan NUPTK dari Profil Sekolah).

## Yang perlu diketahui
- Rekap kehadiran di rapor = **seluruh absensi yang tercatat** untuk siswa itu, belum dipisah per semester (belum ada
  rentang tanggal semester di data). Bila ingin per semester, tinggal ditambah tanggal mulai/akhir semester.
- Rapor belum memuat predikat huruf (A/B/C) atau deskripsi capaian, karena skala penilaian sekolah belum ditentukan.
- Peringkat memakai aturan yang sama dengan portal orang tua (rata-rata tertinggi; seri diurutkan id siswa).
- Menghapus siswa juga menghapus absensi dan catatan rapornya.

## File
Baru: `BackEndGo/handlers_rapor.go`, `FrontEndNext/src/views/PanelRapor.jsx`, `FrontEndNext/src/lib/exportRapor.js`,
`FrontEndNext/src/app/(staff)/rapor/page.jsx`
Diubah: `BackEndGo/main.go` (tabel + 3 rute), `BackEndGo/handlers_absensi.go`, `FrontEndNext/src/lib/api.js`,
`components/layout/AdminLayout.jsx` (menu), `views/OrangTua.jsx` (tombol Unduh Rapor)

## Catatan jujur
- Kode Go **belum dikompilasi** dan PDF **belum saya render** (tidak ada Go maupun jsPDF di lingkungan saya). Setelah
  mencoba, periksa tata letak PDF (terutama tabel nilai panjang dan catatan panjang) dan kirim tangkapan layarnya bila ada yang kurang rapi.
