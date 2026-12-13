# Pembaruan: guru kelola siswa, ganti sandi guru, jadwal tanpa bentrok, data dummy

Ekstrak zip ini ke folder `web-sd22` Anda (timpa file yang sama). Hanya file yang berubah/baru yang disertakan.

## Urutan pemakaian
1. Timpa file, lalu jalankan ulang API: `cd BackEndGo` → `go run .`
   (saat start, tabel `permintaan_sandi` otomatis disesuaikan agar bisa menampung permintaan guru).
2. Jalankan ulang frontend: `cd FrontEndNext` → `npm run dev`.
3. Data dummy: buka Supabase → **SQL Editor** → tempel isi `seed_dummy.sql` → Run.
   Cek hasil di akhir skrip: `9 | 32 | 120 | 256 | 0` (guru | siswa | jadwal | nilai | guru bentrok).
   Menghapus dummy: `hapus_dummy.sql`.

## Yang berubah
**Guru menambah siswa**
- Guru kini punya tombol *Tambah Siswa* dan *Edit* di menu Data Siswa. Siswa yang ditambah guru masuk ke tabel yang
  sama, jadi langsung tampil di Data Siswa admin. Hapus siswa tetap hanya admin.
- "Kelas yang dia ajar" = kelas yang ia wali **atau** punya jadwal mengajar di kelas itu. Dropdown kelas di form
  hanya menampilkan kelas tersebut, dan server menolak kelas lain (tidak bisa ditembus lewat API).
- Nilai tetap khusus wali kelas (tidak diubah).

**Ganti sandi guru (sama seperti orang tua)**
- Halaman login guru punya tautan *Ganti sandi* → `/gantisandiguru`: guru memasukkan NUPTK → permintaan masuk ke
  menu **Notifikasi** admin (ada badge angka) → admin *Izinkan/Tolak* → guru membuat sandi baru (izin berlaku 24 jam).
- Notifikasi menampilkan permintaan guru dan orang tua dalam satu daftar.

**Jadwal pelajaran**
- Pilih mapel dulu → daftar guru hanya guru yang mengajar mapel itu (mis. Bahasa Inggris → dua guru tampil di dropdown).
  Bila hanya ada satu guru yang cocok & tersedia, otomatis terpilih.
- Guru yang sudah mengajar di kelas lain pada hari & jam yang sama tampil **abu-abu/nonaktif** dengan keterangan
  "sudah mengajar di kelas X (jam…)". Contoh: guru ada di kelas A jam 10.00 → tidak bisa dipilih di kelas B jam 10.00.
- Server juga menolak bentrok (kelas/guru) dalam satu transaksi dengan kunci penasihat, jadi dua admin yang menyimpan
  bersamaan pun tidak bisa menghasilkan jadwal ganda. Pesan error menyebut kelas, mapel, hari, dan jamnya.
- Jam yang dulu "hilang" (09.30–10.00 sebelum istirahat) kini menjadi pelajaran singkat; sel jadwal juga mendeteksi
  jadwal lama yang jamnya tidak pas dengan slot, sehingga tidak ada lagi jadwal "tak terlihat" yang memblokir.

**Data dummy** (`seed_dummy.sql`): 9 guru (2 guru Bahasa Inggris), kelas 1B–4B, 8 mapel, 32 siswa, 120 jam pelajaran
tanpa bentrok, dan 256 nilai.
- Login guru dummy: username = NUPTK `9900000000000001` (…09) atau namanya, sandi = NUPTK yang sama.
- Login orang tua dummy: NISN `9000000001` (…32), sandi = tanggal lahir anak format DDMMYYYY
  (lihat tanggal lahir di Data Siswa).
- Wali kelas: 1B Siti, 2B Budi, 3B Maya, 4B Rudi.

## Catatan jujur
- Kode ini **belum dikompilasi/dijalankan** oleh saya (tidak ada Go & Next di lingkungan saya). Bila ada error
  saat `go run .` atau `npm run build`, kirim pesannya ke saya.
- Filter guru per mapel memakai kecocokan teks kolom *Mengajar* guru dengan nama mapel (tanpa beda huruf besar/kecil).
  Bila tidak ada guru yang cocok, dropdown menampilkan semua guru dengan petunjuk. Untuk SD dengan guru kelas yang
  mengajar banyak mapel, isi kolom *Mengajar* guru sesuai mapel yang diajar.
- `seed_dummy.sql` memakai nama kelas 1B–4B; bila sudah terpakai data asli, skrip berhenti dengan pesan jelas.
