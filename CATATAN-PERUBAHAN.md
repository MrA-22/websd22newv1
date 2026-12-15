# Pembaruan tahap 2 (kumulatif — sudah termasuk tahap 1 dan pembaruan guru/jadwal)

Ekstrak ke folder `web-sd22` dan timpa file yang sama. Hanya file yang berubah/baru yang disertakan.

## Menjalankan
1. `cd BackEndGo` → `go run .` — kolom/tabel baru dibuat otomatis saat API start
   (`nilai_tugas/uts/uas`, `pengaturan`, `arsip_nilai`, `log_aktivitas`).
2. `cd FrontEndNext` → `npm run dev` (tidak ada dependensi baru).
3. Opsional, data dummy (Supabase SQL Editor), urut: `seed_dummy.sql` → `seed_dummy_tahap1.sql` → `seed_dummy_tahap2.sql`.
   `hapus_dummy.sql` membersihkan semuanya.

## Fitur tahap 2
**Import siswa dari CSV** — Data Siswa → *Import*
- Unduh template, isi, unggah (atau tempel data). Data diperiksa lebih dulu (NISN ganda/sudah ada, kelas tidak ditemukan,
  tanggal salah) dan hanya baris valid yang disimpan setelah Anda menekan tombol impor. Maks 500 baris/file.
- Tanggal diterima sebagai `2017-05-21` atau `21/05/2017`. Excel: simpan sebagai CSV (format kolom NISN = Teks).
  File .xlsx langsung belum didukung (butuh pustaka tambahan) — gunakan Simpan Sebagai → CSV.

**Kenaikan kelas massal** — menu *Kenaikan Kelas* (admin)
- Pilih kelas asal → kelas tujuan → centang siswa (default semua). Opsi "Arsipkan nilai lama": nilai disalin ke
  `arsip_nilai` (beserta tahun ajaran & semester dari Profil Sekolah) lalu dikosongkan untuk tahun ajaran baru.
  Tanpa opsi itu, nilai ikut pindah ke kelas baru. Semua dalam satu transaksi (gagal = tidak ada yang berubah).
- Siswa lulus: buat kelas "Lulus 2026" di Data Siswa lalu jadikan tujuan.
- Halaman hanya menampilkan ringkasan arsip; melihat detail nilai arsip per siswa belum ada.

**Bobot nilai Tugas / UTS / UAS**
- Admin mengatur bobot di Profil Sekolah (default 30/30/40, total harus 100%).
- Input nilai (Tambah Nilai) punya dua mode: *Nilai akhir* (seperti sebelumnya) atau *Tugas/UTS/UAS* — nilai akhir
  dihitung otomatis (komponen kosong diabaikan, bobot disesuaikan). Edit nilai juga mendukung komponen.
- Orang tua melihat rincian per mapel, dan rapor PDF otomatis menambah kolom Tugas/UTS/UAS bila datanya ada.
- Mengubah bobot TIDAK menghitung ulang nilai yang sudah tersimpan.

**Log aktivitas** — menu *Log Aktivitas* (admin)
- Mencatat login (berhasil & gagal), tambah/ubah/hapus siswa, guru, nilai, jadwal, absensi, kelas, mapel, artikel,
  pengumuman, akun admin, identitas, persetujuan ganti sandi, impor, dan kenaikan kelas — lengkap dengan pengguna, peran,
  waktu, dan alamat IP. Bisa dicari/difilter. Otomatis dihapus setelah 180 hari.

## Catatan jujur
- Belum dikompilasi/dijalankan oleh saya (tidak ada Go & Next di lingkungan saya). Bila ada error saat
  `go run .` / `npm run build`, kirim pesannya.
- Catatan log dibuat di latar belakang; kegagalan menulis log tidak menggagalkan aksi utamanya.
- Sandi (ganti sandi orang tua) belum dicatat di log karena handler-nya publik; persetujuan admin dicatat.
