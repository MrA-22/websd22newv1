# Pembaruan tahap 3: Kalender, Album Galeri, Profil Sekolah, PPDB Online

Zip ini **kumulatif**: sudah memuat tahap 1, tahap 2, dan pembaruan guru/jadwal sebelumnya.
Ekstrak satu kali dan timpa file yang sama. File `…-tahap2.zip` lama tidak perlu dipakai lagi.

## Cara menjalankan
1. `cd BackEndGo` → `go run .` — tabel baru dibuat otomatis: `kegiatan`, `album`, `album_foto`, `prestasi`, `fasilitas`, `ppdb_pendaftar`.
2. `cd FrontEndNext` → `npm run dev` (tidak ada dependensi baru).
3. (Opsional) Data contoh: jalankan `seed_dummy_tahap3.sql` di Supabase SQL Editor **setelah API menyala sekali**.
   `hapus_dummy_tahap3.sql` membersihkan kegiatan/prestasi/fasilitas/pendaftar dummy.

## Untuk pengunjung (menu di navbar: Profil, Kalender, PPDB; Galeri diperluas)
- **Kalender** `/kalender`: tampilan bulan dengan titik warna (kegiatan, ujian, libur, rapat), klik tanggal untuk menyaring, daftar agenda di bawahnya.
- **Profil Sekolah** `/profil`: visi, misi (bernomor otomatis), sejarah, prestasi (terbaru di atas), dan fasilitas dengan foto.
- **Galeri** `/galery`: bagian *Album Kegiatan* di atas (klik album → `/galery/{id}` dengan penampil foto berikut/sebelumnya); foto dari artikel tetap ada di bawahnya.
- **PPDB** `/ppdb`: formulir pendaftaran, lalu nomor pendaftaran (mis. `PPDB-2027-A1B2C3`). Tab *Cek Status* butuh nomor **dan** tanggal lahir.
  Saat pendaftaran ditutup, formulir diganti pesan; cek status tetap bisa dipakai.

## Untuk admin (grup *Konten & Pengaturan*)
- **Halaman Profil**: tab Visi/Misi/Sejarah, Prestasi, Fasilitas (dengan foto).
- **Kalender Kegiatan**: tambah/ubah/hapus per bulan; kegiatan bisa satu hari atau rentang tanggal.
- **Album Galeri**: buat album, kelola foto. Foto diunggah **bertahap, 3 foto per permintaan** (aman untuk koneksi lambat), maks. 10 MB per foto.
  Bila unggahan putus, tekan Simpan lagi: album yang sama dilanjutkan dan foto yang sudah masuk tidak diunggah ulang.
- **PPDB Online**: saklar buka/tutup, tahun/periode, dan teks informasi. Daftar pendaftar dengan filter status.
  Alur: Menunggu → Terverifikasi → Diterima / Ditolak. Pendaftar *Diterima* bisa **dijadikan siswa** (pilih kelas + isi NISN),
  statusnya otomatis menjadi *Terdaftar*. Catatan admin tampil ke pendaftar saat cek status. Ada tombol WhatsApp ke orang tua.
- Semua perubahan tercatat di **Log Aktivitas**.

## Keamanan & batasan
- Pendaftaran dan cek status PPDB dibatasi 6 permintaan/menit per IP. Cek status butuh nomor + tanggal lahir agar data tidak bisa ditebak.
- Mendaftarkan data yang sama (nama + tanggal lahir + HP) dua kali ditolak.
- Berkas (akta, KK) **belum** bisa diunggah lewat formulir; verifikasi berkas dilakukan di sekolah. Bisa ditambahkan nanti.
- Pendaftar tidak menerima notifikasi otomatis; admin menghubungi lewat tombol WhatsApp.
- NISN boleh kosong saat mendaftar (calon siswa baru sering belum punya) dan wajib diisi admin saat dijadikan siswa.
- Halaman publik di-cache hingga 60 detik, jadi perubahan admin bisa butuh sekitar semenit untuk terlihat pengunjung.

## Yang sudah diperiksa
Backend Go **sudah dikompilasi** (Go 1.27 dengan modul pihak ketiga diganti stub), lolos `go vet`, 79 query SQL lolos parser PostgreSQL,
seluruh rute terdaftar tanpa konflik (endpoint admin menolak tanpa token), dan fungsi validasi lolos uji unit.
Frontend: sintaks JSX dan seluruh import/ikon diperiksa otomatis, tetapi `next build` belum sempat dijalankan (unduhan paket npm di lingkungan saya macet).
Belum diuji dengan database dan browser sungguhan; jalankan `npm run build` dan kabari bila ada error.

## File baru
BackEndGo: `handlers_kegiatan.go`, `handlers_album.go`, `handlers_profil.go`, `handlers_ppdb.go`
FrontEndNext/src: `lib/kegiatan.js`, `lib/ppdb.js`, `views/{KalenderHome,ProfilHome,PpdbHome,AlbumDetail,KegiatanPanel,AlbumPanel,ProfilPanel,PpdbPanel}.jsx`,
`app/(public)/{kalender,profil,ppdb}/page.jsx`, `app/(public)/galery/[id]/page.jsx`, `app/(staff)/{kegiatanpanel,albumpanel,profilpanel,ppdbpanel}/page.jsx`
SQL: `seed_dummy_tahap3.sql`, `hapus_dummy_tahap3.sql`
## File diubah
`BackEndGo/main.go` (tabel, rute, pembatas PPDB), `lib/api.js`, `lib/http.js` (opsi timeout untuk unggah), `components/layout/Navbar.jsx`
(menu publik; nav desktop kini mulai dari lebar `lg` karena linknya bertambah), `components/layout/AdminLayout.jsx` (menu admin), `views/GaleryHome.jsx`.
