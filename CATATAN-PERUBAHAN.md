# Pembaruan tahap 1 (sudah termasuk pembaruan "guru kelola siswa / ganti sandi guru / jadwal / dummy")

Ekstrak ke folder `web-sd22` Anda dan timpa file yang sama. Hanya file yang berubah/baru yang disertakan.

## Menjalankan
1. `cd BackEndGo` → `go run .` (tabel `absensi_harian` & `pengumuman` dibuat otomatis).
2. `cd FrontEndNext` → `npm run dev`.
3. Data dummy (Supabase → SQL Editor), urut: `seed_dummy.sql` → `seed_dummy_tahap1.sql`. Hapus: `hapus_dummy.sql`.

## Fitur baru
**Absensi** (menu *Absensi*, admin & guru)
- Input harian per kelas & tanggal: tombol Hadir/Izin/Sakit/Alfa per siswa, keterangan untuk selain hadir,
  tombol "Semua hadir", simpan sekali klik. Mengisi ulang tanggal yang sama = memperbarui (tidak dobel).
- Rekap bulanan per siswa (jumlah + persentase kehadiran).
- Guru hanya bisa kelas yang ia ajar (wali kelas atau punya jadwal di kelas itu) — dicek di server.
  Tanggal yang belum tiba ditolak.
- Orang tua melihat ringkasan kehadiran bulan ini di portalnya.

**Pengumuman** (menu *Pengumuman*, admin)
- Buat/ubah/hapus; target: semua, guru saja, atau orang tua saja; tanda "penting"; tanggal berlaku (otomatis hilang
  setelah lewat). Tampil di beranda (target "semua"), dashboard guru, dan portal orang tua.

**Rapor PDF** (portal orang tua, tombol *Rapor PDF*)
- Dibuat langsung di browser: identitas sekolah, data siswa, nilai + predikat (A ≥90, B ≥80, C ≥70, D <70),
  rata-rata, peringkat, kehadiran bulan ini, kolom tanda tangan wali kelas & orang tua.

## Catatan jujur
- Belum dikompilasi/dijalankan oleh saya (tidak ada Go & Next di lingkungan saya). Kirim pesan error bila ada.
- Absensi memakai tabel baru `absensi_harian`; tabel `absensi` lama dari Laravel tidak dipakai/diubah.
- Pengiriman WhatsApp otomatis, OTP, dan email butuh layanan pihak ketiga — belum termasuk.
