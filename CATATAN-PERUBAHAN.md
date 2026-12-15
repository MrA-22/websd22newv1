# Pembaruan tahap 4 (kumulatif — sudah termasuk tahap 1–3 dan pembaruan guru/jadwal)

Ekstrak ke folder `web-sd22` dan timpa file yang sama. Hanya file yang berubah/baru yang disertakan.

## Menjalankan
1. `cd BackEndGo` → `go run .` (tabel baru `catatan_siswa` dibuat otomatis).
2. `cd FrontEndNext` → `npm run dev` (tidak ada dependensi baru).
3. Data dummy (Supabase SQL Editor), urut: `seed_dummy.sql` → `_tahap1` → `_tahap2` → `_tahap3` → `seed_dummy_tahap4.sql`.
4. Tes otomatis:
   - Frontend: `cd FrontEndNext` → `npm test` (butuh Node 20.19+ / 22+). **Sudah saya jalankan: 7 tes lulus.**
   - Backend: `cd BackEndGo` → `go test ./...` (belum bisa saya jalankan — tidak ada Go di lingkungan saya).

## Yang baru
**Keamanan login** — setelah 5 kali gagal untuk kombinasi (username + alamat IP), login dikunci 15 menit dengan pesan
"coba lagi dalam N menit"; kunci dicatat di Log Aktivitas dan terbuka otomatis setelah login berhasil/waktu habis.
Melengkapi pembatas 10 percobaan/menit per IP yang sudah ada.

**Ekspor Data (CSV)** — menu *Ekspor Data* (admin): siswa, guru (tanpa sandi), nilai (+ Tugas/UTS/UAS), absensi per bulan,
pendaftar PPDB, dan log aktivitas. File berpenanda UTF-8 agar benar di Excel, dan sel yang diawali = + - @ diberi awalan `'`
supaya tidak dieksekusi sebagai rumus. Setiap unduhan tercatat di log.

**Jadwal mingguan** — guru: menu *Jadwal Mengajar* (jadwal seluruh kelas yang ia ajar, hari ini disorot);
orang tua: bagian *Jadwal Pelajaran Kelas* di portal (dapat dilipat).

**Catatan wali kelas** — tombol *Catatan* di Data Siswa (admin & guru, guru hanya untuk kelas yang ia ajar). Catatan tampil di
portal orang tua. Guru dapat menghapus catatannya sendiri; admin dapat menghapus semuanya.

**PWA** — situs dapat dipasang ke layar utama HP (manifest + ikon sekolah). Belum ada mode offline.

**Perbaikan bug (ditemukan oleh tes otomatis)** — pembagi jam pelajaran dengan 3 kali istirahat sebelumnya menyisakan celah 2 menit;
kini selalu berurutan tanpa celah.

## Catatan jujur
- Go & Next belum pernah dikompilasi/dijalankan oleh saya; hanya sintaks JSX, impor, ikon, dan 7 tes JS yang terverifikasi.
- Berkas PPDB (akta/KK) sengaja belum diunggah lewat formulir: dokumen sensitif butuh penyimpanan privat dengan akses terbatas;
  disk gratis di hosting biasanya terhapus saat restart dan folder uploads bersifat publik.
- Penguncian login berbasis memori server: terhapus saat server restart dan tidak dibagi antar-instance bila nanti memakai
  lebih dari satu server.
