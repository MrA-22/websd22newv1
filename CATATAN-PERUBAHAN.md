# Pembaruan tahap 3 (kumulatif — sudah termasuk tahap 1, tahap 2, dan pembaruan guru/jadwal)

Ekstrak ke folder `web-sd22` dan timpa file yang sama. Hanya file yang berubah/baru yang disertakan.

## Menjalankan
1. `cd BackEndGo` → `go run .` (tabel baru dibuat otomatis: `kegiatan`, `album`, `album_foto`, `prestasi`, `fasilitas`, `ppdb_pendaftar`).
2. `cd FrontEndNext` → `npm run dev` (tidak ada dependensi baru).
3. Data dummy (Supabase SQL Editor), urut: `seed_dummy.sql` → `_tahap1` → `_tahap2` → `seed_dummy_tahap3.sql`.
   `hapus_dummy.sql` membersihkan semuanya (termasuk tahap 3).

## Halaman publik baru
- **/profil** — visi, misi (daftar bernomor otomatis dari satu baris per poin), sejarah, prestasi, fasilitas. Dirender di server (cepat & SEO).
- **/kalender** — kalender bulanan (Senin–Minggu), titik berwarna per kategori (kegiatan, libur, ujian, rapat), klik tanggal
  untuk melihat agenda, serta daftar "agenda bulan ini". Nyaman di HP.
- **/galery** kini menampilkan **album kegiatan** di atas; **/album/[id]** menampilkan foto dengan lightbox.
- **/ppdb** — informasi + formulir pendaftaran + tab *Cek Status* (nomor pendaftaran + tanggal lahir).
  Pendaftaran otomatis ditutup bila saklar admin mati atau di luar periode. Pembatasan 8 permintaan/jam per IP,
  deteksi pendaftar ganda (nama + tanggal lahir), validasi usia 4–15 tahun.
- Beranda: spanduk "PPDB dibuka" (hanya saat dibuka) dan **Agenda Terdekat**. Navbar & footer memuat tautan baru
  (menu burger kini aktif sampai lebar layar laptop kecil agar muat).

## Menu admin baru
- **Kalender Kegiatan** — tambah/ubah/hapus agenda (rentang tanggal, kategori, lokasi).
- **Album Galeri** — buat album, unggah hingga 12 foto sekaligus (otomatis diperkecil), jadikan sampul, hapus foto.
- **PPDB Online** — saklar buka/tutup + periode + informasi; daftar pendaftar dengan Terima/Tolak (+ catatan yang terlihat
  oleh orang tua), tautan WhatsApp ke orang tua, dan **Jadikan siswa** (isi NISN & kelas → otomatis masuk Data Siswa).
- **Profil & Fasilitas** — visi/misi/sejarah, prestasi, dan fasilitas (dengan foto).
- Semua tindakan di atas tercatat di Log Aktivitas.

## Catatan jujur
- Belum dikompilasi/dijalankan oleh saya (tidak ada Go & Next di lingkungan saya). Kirim pesan error bila ada.
- Pemberitahuan ke pendaftar lewat WhatsApp/email otomatis TIDAK ada (butuh layanan pihak ketiga); admin menghubungi manual
  lewat tautan WhatsApp di daftar pendaftar.
- Album dummy tidak dibuat karena butuh file foto; buat lewat menu Album Galeri.
- Pendaftar PPDB belum memiliki NISN; NISN diisi admin saat menekan "Jadikan siswa".
- Foto unggahan disimpan sebagai JPEG yang diperkecil (Go standar tidak punya encoder WebP).
