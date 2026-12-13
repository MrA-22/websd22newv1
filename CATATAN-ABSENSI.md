# Pembaruan: Absensi siswa (harian, rekap bulanan, portal orang tua)

Timpa file yang sama ke folder `web-sd22` Anda (hanya file yang berubah/baru yang disertakan).

## Urutan pemakaian
1. `cd BackEndGo` → `go run .`
   Saat start, tabel baru **`absensi_harian`** dibuat otomatis (`CREATE TABLE IF NOT EXISTS`). Tabel `absensi` lama
   tidak disentuh. Tidak perlu menjalankan SQL manual.
2. `cd FrontEndNext` → `npm run dev` (tidak ada paket baru).

## Fitur
- **Menu Absensi** (admin & guru). Admin memilih kelas mana pun; guru hanya kelas yang ia wali (dibatasi di server).
  - *Isi Absensi*: pilih kelas + tanggal, tandai Hadir/Izin/Sakit/Alfa per siswa (keterangan opsional untuk selain hadir),
    tombol "Tandai semua hadir", lalu Simpan. Simpan ulang pada tanggal yang sama memperbarui data (tidak dobel).
  - *Rekap Bulanan*: jumlah hadir/izin/sakit/alfa dan persentase kehadiran per siswa untuk bulan terpilih.
- **Portal orang tua**: kartu *Kehadiran* berisi ringkasan bulan terpilih, persentase keseluruhan, dan daftar hari
  izin/sakit/alfa. Orang tua hanya melihat data anaknya sendiri.
- Tanggal masa depan ditolak server. Menghapus siswa juga menghapus absensinya.

## Tambahan: ekspor & WhatsApp
- **Rekap Bulanan** punya tombol **PDF** dan **Excel (CSV)**. CSV memakai pemisah titik koma + BOM UTF-8 agar langsung
  rapi di Excel (pengaturan Indonesia) maupun Google Sheets. Tidak ada paket npm baru (memakai jspdf & file-saver yang sudah ada).
- Siswa berstatus **Alfa** mendapat tombol **WhatsApp ortu** (membuka chat wa.me dengan pesan siap kirim; Anda tetap menekan
  kirim sendiri). Di rekap bulanan, tombol **Hubungi ortu** muncul untuk siswa yang punya alfa. Bila nomor HP orang tua
  belum diisi, tampil keterangan "No. HP ortu belum diisi".

## File
Baru: `BackEndGo/handlers_absensi.go`, `FrontEndNext/src/views/PanelAbsensi.jsx`, `FrontEndNext/src/lib/exportAbsensi.js`, `FrontEndNext/src/app/(staff)/absensi/page.jsx`
Diubah: `BackEndGo/main.go` (tabel + 4 rute), `BackEndGo/handlers_siswa.go` (hapus absensi saat siswa dihapus),
`FrontEndNext/src/lib/api.js`, `components/layout/AdminLayout.jsx` (menu), `views/OrangTua.jsx` (kartu kehadiran)

## Catatan jujur
- Kode Go **belum dikompilasi** (tidak ada Go di lingkungan saya). File JSX sudah lolos pengecekan sintaks, tetapi belum
  di-build penuh. Bila ada error di `go run .` atau `npm run build`, kirim pesannya ke saya.
- Tabel baru dipakai karena struktur tabel `absensi` lama tidak ada di proyek, jadi tidak bisa saya pastikan kolomnya.
  Data absensi lama tidak ikut terbawa.
