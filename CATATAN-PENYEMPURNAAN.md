# Penyempurnaan tahap 3: Berkas PPDB + batas percobaan login per akun

Zip ini **kumulatif** (tahap 1, 2, 3 sudah termasuk). Ekstrak sekali dan timpa file yang sama.
Jalankan ulang `go run .`: tabel baru `ppdb_berkas`, `percobaan_login`, dan `notifikasi_wa` dibuat otomatis. Frontend tidak butuh dependensi baru.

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

## 1b. WhatsApp otomatis lewat Fonnte
**Menyalakan (sekali saja)**
1. Daftar di fonnte.com, tambahkan perangkat (nomor WhatsApp sekolah), lalu hubungkan dengan scan QR.
2. Salin *token* perangkat ke variabel lingkungan server: `FONNTE_TOKEN=...` (di `BackEndGo/.env` atau pengaturan Environment di Render). Jangan taruh di frontend.
3. Opsional: `FRONTEND_URL=https://alamat-situs-sekolah` agar pesan memuat tautan ke halaman PPDB. Tanpa ini pesan dikirim tanpa tautan.
4. Jalankan ulang API. Buka **PPDB Online**: panel *WhatsApp otomatis (Fonnte)* berubah menjadi **Aktif**. Coba **Kirim uji** ke nomor sendiri.

**Yang terkirim otomatis dari server (tanpa menekan kirim)**
- Pendaftar mengirim formulir PPDB → konfirmasi berisi nomor pendaftaran dan cara cek status/unggah berkas.
- Admin menekan **Simpan Status** (kotak centang *Kirim pemberitahuan WhatsApp otomatis*, aktif secara bawaan) → pesan sesuai status (menunggu / terverifikasi / diterima / ditolak) plus catatan admin.
- Admin **Jadikan siswa** (kotak centang *Kabari orang tua lewat WhatsApp*) → pesan bahwa ananda resmi terdaftar, berisi kelas dan NISN. Sandi awal tidak dikirim lewat WhatsApp.
- Hasil pengiriman muncul langsung sebagai pemberitahuan (terkirim atau alasan gagal), tercatat di panel *Pesan terakhir*, dan menu Log Aktivitas.
- Saklar *Kirim pesan otomatis ke orang tua* di panel yang sama mematikan semua pengiriman otomatis. Selama token belum diisi, tombol *WhatsApp orang tua* tetap membuka WhatsApp untuk dikirim manual.

**Perlindungan**
- Konfirmasi pendaftaran ke satu nomor dibatasi 3 pesan per 24 jam, supaya formulir publik tidak bisa dipakai membanjiri nomor orang lain atau menghabiskan kuota.
- Nomor dinormalisasi (081…, +62…, 62… → 62…) dan nomor yang tidak masuk akal dilewati (tercatat sebagai *dilewati*).
- Token hanya ada di server; nomor di riwayat disamarkan.

**Perlu diketahui**
- Status *terkirim* di sini berarti pesan **diterima Fonnte untuk diantrikan**. Pesan yang akhirnya gagal sampai di HP (nomor tidak punya WhatsApp, perangkat terputus) belum dilacak; cek riwayat di dashboard Fonnte.
- Fonnte memiliki kuota/batas per paket dan bukan layanan resmi WhatsApp; kirim hanya ke orang yang memang mendaftar dan pakai nomor khusus sekolah agar nomor tidak mudah diblokir WhatsApp.
- Bila perangkat Fonnte terputus atau kuota habis, status/data tetap tersimpan dan admin melihat alasan gagalnya.
- Belum diuji dengan akun Fonnte sungguhan (saya tidak punya token). Format permintaan mengikuti dokumentasi Fonnte dan diuji dengan server tiruan.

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
Baru: `BackEndGo/handlers_throttle.go`, `BackEndGo/handlers_ppdb_berkas.go`, `BackEndGo/wa.go`
Diubah: `BackEndGo/main.go`, `config.go`, `handlers_auth.go`, `handlers_ppdb.go`; `FrontEndNext/src/lib/api.js`, `lib/ppdb.js`, `views/PpdbHome.jsx`, `views/PpdbPanel.jsx`, `views/LogAktivitas.jsx`, `views/AdminHome.jsx`; `hapus_dummy_tahap3.sql`
