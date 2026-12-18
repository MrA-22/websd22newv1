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
- **PPDB**: konfirmasi saat pendaftar mengirim formulir; pesan status saat admin menekan **Simpan Status** (kotak centang, aktif bawaan); dan kabar resmi terdaftar saat **Jadikan siswa** (berisi kelas dan NISN; sandi awal tidak dikirim lewat WhatsApp).
- **Siswa alfa**: saat guru/wali kelas menyimpan absensi **hari ini** dan ada siswa yang baru berstatus *alfa*, orang tuanya dikabari. Pesan dikirim **±3 menit kemudian dan hanya bila status masih alfa**, jadi salah klik yang cepat dikoreksi tidak sampai ke orang tua. Menyimpan ulang tidak mengirim ulang, dan mengisi absensi tanggal lampau tidak memicu pesan. Maksimal 3 pesan per nomor per 24 jam.
- **Pengumuman**: di form pengumuman *baru* (target Semua atau Orang tua) ada kotak centang **Kirim juga lewat WhatsApp ke orang tua**, tidak aktif bawaan karena sifatnya siaran massal dan tidak bisa dibatalkan. Pesan disiarkan bertahap ke semua nomor orang tua yang valid (nomor kembar dari kakak-adik digabung; 20 nomor per permintaan dengan jeda 3 detik antarpesan dari Fonnte). Mengubah pengumuman yang sudah ada tidak mengirim ulang.
- Hasil pengiriman muncul sebagai pemberitahuan, tercatat di halaman **WhatsApp Otomatis** (menu baru, tempat saklar, uji kirim, dan riwayat 15 pesan terakhir), dan di Log Aktivitas.
- Saklar: *Kirim pesan otomatis ke orang tua* (utama) dan *Kabari orang tua saat siswa alfa*. Selama token belum diisi, tombol *WhatsApp orang tua* di PPDB tetap membuka WhatsApp untuk dikirim manual.

**Perlindungan**
- Konfirmasi pendaftaran dan pesan alfa ke satu nomor dibatasi 3 pesan per 24 jam, supaya formulir publik tidak bisa dipakai membanjiri nomor orang lain atau menghabiskan kuota.
- Nomor dinormalisasi (081…, +62…, 62… → 62…) dan nomor yang tidak masuk akal dilewati (tercatat sebagai *dilewati*).
- Token hanya ada di server; nomor di riwayat disamarkan.

**Perlu diketahui**
- Status *terkirim* di sini berarti pesan **diterima Fonnte untuk diantrikan**. Pesan yang akhirnya gagal sampai di HP (nomor tidak punya WhatsApp, perangkat terputus) belum dilacak; cek riwayat di dashboard Fonnte.
- Fonnte memiliki kuota/batas per paket dan bukan layanan resmi WhatsApp; kirim hanya ke orang yang memang mendaftar dan pakai nomor khusus sekolah agar nomor tidak mudah diblokir WhatsApp.
- Bila perangkat Fonnte terputus atau kuota habis, status/data tetap tersimpan dan admin melihat alasan gagalnya. Penyiaran pengumuman berhenti otomatis pada kegagalan permanen (token salah, perangkat terputus, kuota habis).
- Pesan alfa menunggu ±3 menit di memori server; bila server dimulai ulang (mis. deploy) pada jeda itu, pesan tersebut tidak terkirim.
- Pengumuman massal memakai kuota Fonnte sebanyak jumlah nomor orang tua; periksa kuota sebelum menyiarkan, dan pakai seperlunya agar nomor tidak dibatasi WhatsApp.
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
Baru: `BackEndGo/handlers_throttle.go`, `BackEndGo/handlers_ppdb_berkas.go`, `BackEndGo/wa.go`, `BackEndGo/wa_otomatis.go`, `FrontEndNext/src/views/WhatsAppPanel.jsx`, `FrontEndNext/src/app/(staff)/whatsappanel/page.jsx`
Diubah: `BackEndGo/main.go`, `config.go`, `handlers_auth.go`, `handlers_ppdb.go`, `handlers_absensi.go`, `handlers_pengumuman.go`; `FrontEndNext/src/views/Absensi.jsx`, `views/PengumumanPanel.jsx`, `components/layout/AdminLayout.jsx`; `FrontEndNext/src/lib/api.js`, `lib/ppdb.js`, `views/PpdbHome.jsx`, `views/PpdbPanel.jsx`, `views/LogAktivitas.jsx`, `views/AdminHome.jsx`; `hapus_dummy_tahap3.sql`


---

# Tambahan: cadangan data, rapor & absensi lengkap, PWA, jadwal orang tua, mode gelap, status sistem

Jalankan ulang `go run .`: tabel baru `catatan_wali` dan `catatan_error` dibuat otomatis. Tidak ada paket npm/Go baru.

## 4. Cadangan data (menu *Cadangan Data*)
- **Unduh Cadangan (ZIP)**: satu CSV per tabel (siswa, guru, kelas, jadwal, nilai, arsip nilai, absensi, catatan wali, pengumuman, kegiatan, prestasi, fasilitas, album, PPDB, artikel, identitas, pengaturan). CSV memakai titik koma + UTF-8, terbuka rapi di Excel/Google Sheets.
- **Tidak ikut**: sandi/hash/token (kolom dibuang berdasarkan nama), berkas PPDB (akta, KK, pas foto), dan isi foto (hanya nama berkasnya).
- **Pengingat**: pilih 3/7/14/30 hari atau mati. Bila terlambat, muncul peringatan di dashboard admin dan Status Sistem. Setiap unduhan tercatat di Log Aktivitas.
- File ini berisi data pribadi siswa (nama, alamat, nomor HP orang tua). Simpan di tempat yang aman.
- **Pemulihan belum otomatis**: mengembalikan data ke database dilakukan manual (impor CSV oleh pengembang). Database Supabase juga punya cadangan sendiri sesuai paket.

## 5. Rapor & absensi yang lebih lengkap
Buka **Profil Sekolah**; di bawah Bobot Nilai ada dua kartu baru:
- **Tanggal Semester** (mulai dan berakhir). Dipakai rekap absensi per semester dan ringkasan kehadiran semester.
- **Skala Predikat & Deskripsi Capaian**: batas nilai A/B/C (bawaan 90/80/70; di bawah C = D) dan teks deskripsi tiap predikat (bawaan sudah terisi, bisa diganti). *Saya belum tahu skala resmi sekolah, jadi bawaannya sama dengan rapor yang sudah ada; sesuaikan di sini.*
- **Rekap absensi per semester**: menu Absensi → Rekap → Periode "Per semester" (butuh tanggal semester terisi).
- **Catatan Wali Kelas** (menu baru, untuk admin dan guru yang menjadi wali kelas): satu catatan (maks. 500 karakter) per siswa, per tahun ajaran + semester di Profil Sekolah. Guru hanya bisa kelas yang ia wali.
- **Rapor PDF** (tombol di portal orang tua) kini memuat predikat dan deskripsi capaian per mata pelajaran, rata-rata beserta predikatnya, kehadiran satu semester (bila tanggal semester diisi), catatan wali kelas, serta nama kepala sekolah dan NUPTK.
- **Portal orang tua** menampilkan predikat + deskripsi di tiap nilai, ringkasan kehadiran semester, dan catatan wali kelas.
- Mengubah skala tidak mengubah nilai tersimpan; predikat selalu dihitung dari skala yang berlaku saat ini. Jika tahun ajaran/semester di Profil Sekolah diganti, catatan semester sebelumnya tetap tersimpan tetapi tidak tampil di semester baru.

## 6. Kenyamanan pengguna
- **Jadwal pelajaran** kelas anak di portal orang tua (tab per hari, menandai hari ini).
- **Pasang sebagai aplikasi (PWA)**: tombol *Pasang Aplikasi* muncul di footer situs dan portal orang tua (Android/Chrome). Di iPhone/iPad muncul petunjuk *Bagikan → Tambahkan ke Layar Utama*. Ikon dibuat dari logo Tut Wuri Handayani. Perlu **HTTPS** dan build produksi (`npm run build`); di `npm run dev` service worker sengaja tidak dipasang.
  Service worker hanya menyimpan aset statis dan halaman offline. **Data API dan halaman dashboard tidak pernah disimpan**.
- **Mode gelap**: tombol bulan/matahari di dock navigasi, sidebar admin, dan portal orang tua. Bawaannya mengikuti pengaturan perangkat; pilihan disimpan di peramban. Implementasi: `src/app/dark.css`, disusun dari kelas warna yang benar-benar dipakai (kontras teks diperiksa ≥ 4,5:1 kecuali tanda "-" penanda kosong). Bila menambah kelas warna baru, tambahkan padanannya di berkas itu.

## 7. Status Sistem (menu *Status Sistem*)
Diperbarui otomatis tiap 30 detik. Menampilkan: ringkasan (baik / perlu perhatian / bahaya) dengan daftar peringatan; database (terhubung, waktu respons, ukuran, tabel terbesar); WhatsApp/Fonnte (perangkat terhubung atau terputus, paket, **sisa kuota**, pesan terkirim/gagal 24 jam); keamanan login (gagal 24 jam, akun terkunci); server (uptime, memori); cadangan; dan **galat server terakhir** (HTTP 5xx dan panic dengan metode, alamat, pesan, waktu; disimpan 14 hari di tabel `catatan_error`).
- Banner di dashboard admin muncul bila ada hal yang perlu diperhatikan.
- Profil perangkat Fonnte dibatasi frekuensinya oleh Fonnte, jadi hasilnya disimpan 60 detik.
- Pesan galat dapat memuat potongan teks teknis; hanya admin yang bisa melihatnya. Alamat dicatat tanpa query string.

## Pengujian
`go test ./...` di `BackEndGo` menjalankan `fitur_test.go` (12 uji tanpa database/akun Fonnte): validasi, berkas PPDB, nomor WhatsApp, pengirim Fonnte (server tiruan), profil Fonnte, isi pesan, ekspor CSV + penyaringan kolom rahasia, pencatat galat (5xx dan panic), skala predikat.
Sudah diperiksa: kompilasi dan `go vet`; 122 query SQL lolos parser PostgreSQL; seluruh rute terdaftar tanpa konflik dan endpoint admin menolak tanpa token; sintaks, impor, ikon, dan deklarasi ganda di 48 file frontend; kelas warna semuanya punya padanan mode gelap.
**Belum diuji**: database dan akun Fonnte sungguhan, `next build`, serta tampilan di peramban (khususnya mode gelap, tata letak PDF rapor dengan kolom deskripsi, dan pemasangan PWA). Mohon dicoba dan kirim tangkapan layar atau pesan galat bila ada yang janggal.

## File (putaran ini)
Baru: `BackEndGo/{handlers_cadangan,handlers_status,handlers_pengaturan_akademik}.go`, `BackEndGo/fitur_test.go`; `FrontEndNext/src/{views/CadanganPanel,views/StatusPanel,views/CatatanWali}.jsx`, `components/{AkademikCards,JadwalSaya,ThemeToggle,PwaRegister,PasangAplikasi}.jsx`, `lib/{tema,pwa}.js`, `app/{manifest.js,dark.css}`, halaman `app/(staff)/{cadangan,statuspanel,catatanwali}/page.jsx`, `public/{sw.js,offline.html,icons/*}`
Diubah: `BackEndGo/{main,util,handlers_siswa,handlers_absensi}.go`; `FrontEndNext/{next.config.mjs, src/app/{layout,providers}.jsx, src/lib/{api,exportRapor}.js, src/views/{Absensi,OrangTua,LatarSekolah,AdminHome,LogAktivitas}.jsx, src/components/layout/{Navbar,AdminLayout}.jsx}`


---

# Tambahan: dock navigasi, visi & misi di footer, prestasi di beranda

**Navbar → dock melayang** (meniru navbar situs biografi): pil kaca di bawah layar dengan tombol ikon.
- Isi: Beranda (logo sekolah) · Artikel · Galeri · Kalender · PPDB · Kontak │ Cari · Tema · Masuk. Item aktif menyala biru dan menampilkan labelnya (di layar ≥ 480 px); semua tombol punya label aksesibel dan tooltip.
- **Cari** membuka kotak pencarian: mencocokkan halaman situs dan judul/penulis artikel langsung di perangkat (tanpa permintaan server per ketikan); Enter membuka hasil pertama.
- **Masuk**: bila belum login, membuka menu kecil *Masuk Orang Tua* / *Masuk Admin / Guru*; bila sudah login menjadi tombol dashboard.
- Di layar sangat sempit dock bisa digeser mendatar dan item aktif otomatis dibawa ke tengah. Dock tidak ikut tercetak.
- Bilah atas yang menempel sudah **dihapus**; identitas sekolah tampil lewat logo di dock dan di footer. Tautan *Profil* dihapus dari navigasi.
- Warna aksen memakai biru sekolah. Untuk aksen emas seperti situs biografi, ubah `--dock-aksen-1` dan `--dock-aksen-2` di bagian atas `src/app/dock.css`.

**Footer** terbagi tiga bagian (hanya footer yang diubah):
1. **Sejarah Sekolah** (teks dari menu *Halaman Profil* → Visi, Misi & Sejarah; ditampilkan hingga 6 baris, dengan tautan *Baca selengkapnya →* ke halaman Profil) dan tombol Pasang Aplikasi.
2. **Visi & Misi** (misi bernomor otomatis).
3. **Format footer awal, tidak diubah**: logo + nama sekolah + tagline, Tautan, dan Hubungi Kami (alamat, email, nomor ponsel, tombol Chat WhatsApp), disusun bertumpuk dalam satu kolom.
Bagian 1 atau 2 otomatis disembunyikan bila belum diisi; bila keduanya kosong, footer tampil persis seperti footer awal (tiga kolom).

**Beranda**: bagian **Prestasi Sekolah** (6 prestasi terbaru dengan tahun, tingkat, dan peraih) tepat di bawah pengumuman; tersembunyi bila belum ada prestasi. Tautan *Lihat semua* membuka bagian prestasi di halaman Profil.

Halaman `/profil` tetap ada (sejarah, seluruh prestasi, dan **fasilitas** hanya tampil di sana) dan dapat dibuka dari footer. Bila fasilitas/sejarah juga ingin ditaruh di beranda atau footer, tinggal dipindahkan.

File baru: `components/layout/CariModal.jsx`, `components/PrestasiBeranda.jsx`, `lib/profil.js`, `app/dock.css`.
Diubah: `components/layout/{Navbar,Footer}.jsx`, `components/ThemeToggle.jsx`, `views/{Home,ProfilHome}.jsx`, `app/(public)/{layout,page}.jsx`, `app/layout.jsx`.
Belum diuji di peramban: tampilan dock (terutama di layar < 360 px dan mode gelap) dan jarak bawah halaman agar tidak tertutup dock.
