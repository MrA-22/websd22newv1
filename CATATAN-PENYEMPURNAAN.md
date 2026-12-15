# Penyempurnaan tahap 3: Berkas PPDB + batas percobaan login per akun

Zip ini **kumulatif** (tahap 1, 2, 3 sudah termasuk). Ekstrak sekali dan timpa file yang sama.
Jalankan ulang `go run .`: tabel baru `ppdb_berkas` dan `percobaan_login` dibuat otomatis. Frontend tidak butuh dependensi baru.

## 1. Unggah berkas PPDB
**Pendaftar** (halaman PPDB → tab *Cek Status*, setelah memasukkan nomor pendaftaran + tanggal lahir):
- Berkas: Akta Kelahiran, Kartu Keluarga, Pas Foto 3x4 (wajib) dan Ijazah/Surat Keterangan Lulus (opsional).
- Format: foto/scan JPG, PNG, WebP (maks. 6 MB) atau PDF (maks. 2 MB). Unggah ulang untuk mengganti.
- Bisa diunggah selama status belum *Ditolak* atau *Terdaftar*. Pendaftar langsung melihat berkas mana yang masih kurang.

**Admin** (PPDB Online → Detail pendaftar): daftar berkas, tombol *Lihat* (gambar dibuka di tab baru) atau *Unduh* (PDF).
Kolom *Berkas* di tabel menunjukkan jumlah file yang sudah masuk.

**Keamanan berkas** (berisi data pribadi):
- Disimpan di database (tabel `ppdb_berkas`), **bukan** di folder `/uploads` yang bisa dibuka siapa saja. Hanya admin yang bisa membacanya, lewat API dengan token.
- Isi file diperiksa, bukan hanya ekstensinya. Foto dikecilkan dan dikodekan ulang menjadi JPEG (metadata/EXIF dan muatan tersembunyi terbuang); PDF diperiksa tanda `%PDF-` dan ukurannya.
- Setiap berkas yang dilihat admin dan setiap unggahan tercatat di Log Aktivitas.
- Mengunggah memerlukan nomor + tanggal lahir yang cocok. Salah menebak berulang pada satu nomor mengunci nomor itu sementara (lihat bagian 2). Pemrosesan gambar dibatasi 3 sekaligus agar server tidak kehabisan memori.
- Menghapus pendaftar ikut menghapus berkasnya.

**Perlu diketahui**
- Ukuran database: foto terkompresi sekitar 150–400 KB per berkas, jadi ±1 MB per pendaftar. Pantau kuota database Supabase bila pendaftarnya ratusan.
- Berkas tidak dihapus otomatis setelah pendaftar dijadikan siswa. Hapus data pendaftar bila berkas tidak diperlukan lagi.

## 2. Batas percobaan login per akun
- **8 kali gagal berturut-turut dalam 15 menit → akun dikunci 15 menit.** Berlaku terpisah untuk portal staf/guru dan portal orang tua (per nama/NISN yang diketik). Login berhasil mereset hitungan.
- Sejak gagal ke-5, pesan menampilkan *"Sisa percobaan: N"*. Saat terkunci, pengguna menerima pesan 429 berisi sisa menit. Percobaan selama terkunci tidak dihitung dan tidak memperpanjang kunci.
- Dihitung berdasarkan nama yang diketik, tanpa melihat akun itu ada atau tidak, sehingga tidak bisa dipakai menebak akun yang terdaftar.
- **Peringatan untuk admin**: banner di dashboard bila ada akun terkunci, dan kartu *Peringatan keamanan login* di Log Aktivitas (akun terkunci atau sudah 3+ kali gagal) dengan tombol **Buka kunci**. Penguncian dan pembukaan kunci tercatat di log.
- PPDB memakai mekanisme yang sama per nomor pendaftaran (cek status dan unggah berkas), supaya tanggal lahir tidak bisa ditebak berulang.
- Pembatas per IP (10 percobaan/menit) tetap berjalan.

**Catatan**
- Siapa pun bisa sengaja mengunci akun orang lain dengan sengaja salah login 8 kali (kunci hanya 15 menit, dan admin bisa membukanya). Bila **akun admin** yang terkunci, tunggu 15 menit atau minta admin lain membukanya.
- Guru bisa login dengan nama atau NUPTK; keduanya dihitung terpisah.
- Alur ganti sandi lewat token (ortu/guru) belum memakai pembatas per akun; tetap dibatasi per IP.

## Yang sudah diperiksa
Backend dikompilasi (Go 1.27, modul pihak ketiga diganti stub), lolos `go vet`; 71 query SQL pada file yang berubah lolos parser PostgreSQL; rute terdaftar tanpa konflik dan endpoint admin menolak tanpa token; uji unit untuk validasi berkas (PDF, file palsu, kosong, terlalu besar, PNG→JPEG), normalisasi kunci akun, dan validator tahap 3.
Frontend: sintaks dan semua import/ikon diperiksa otomatis. Belum diuji dengan database dan browser sungguhan, dan `next build` belum dijalankan.

## File
Baru: `BackEndGo/handlers_throttle.go`, `BackEndGo/handlers_ppdb_berkas.go`
Diubah: `BackEndGo/main.go`, `handlers_auth.go`, `handlers_ppdb.go`; `FrontEndNext/src/lib/api.js`, `lib/ppdb.js`, `views/PpdbHome.jsx`, `views/PpdbPanel.jsx`, `views/LogAktivitas.jsx`, `views/AdminHome.jsx`; `hapus_dummy_tahap3.sql`
