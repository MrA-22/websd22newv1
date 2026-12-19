# HostMonitor — Panel Pengawasan Langganan (Khusus Host / Developer)

Folder ini terpisah sepenuhnya dari website sekolah (`FrontEndNext` & `BackEndGo`) agar hanya Host/Developer yang memegang kendali masa aktif langganan, penguncian akses, dan pemantauan seluruh sekolah klien.

## Fitur Utama
- **Multi-Sekolah**: Pantau semua sekolah klien dari 1 dashboard (`Aktif`, `Segera Berakhir`, `Masa Tenggang`, `Terkunci`, `Offline`).
- **Sinkronisasi Langsung**: Tarik status database, jumlah siswa/guru, galat server 24 jam, dan tanggal kadaluarsa langsung dari backend sekolah (`/api/host/ringkasan`).
- **Perpanjang & Catat Pembayaran**: Tambah durasi (+1 tahun / +6 bulan / +3 bulan / +1 bulan) sekaligus catat nominal pembayaran tahunan dan otomatis membuka kunci sekolah.
- **Kunci / Buka Kunci Jarak Jauh**: Nonaktifkan atau aktifkan akses panel admin & guru sekolah sewaktu-waktu.
- **Pengingat WhatsApp & Ekspor CSV**: Kirim pesan pengingat perpanjangan ke PIC sekolah dan unduh laporan CSV seluruh sekolah.

## Cara Menjalankan (Lokal / VPS)
1. Salin `.env.example` menjadi `.env` dan isi sandi developer yang kuat:
   - `HOST_ADMIN_USER=developer`
   - `HOST_ADMIN_PASSWORD=sandi-kuat-anda`
   - `HOST_SESSION_SECRET=string-acak-minimal-32-karakter`
2. Jalankan server:
   ```bash
   cd HostMonitor
   npm start
   ```
3. Buka `http://localhost:4100`.

## Menghubungkan ke Backend Sekolah (`BackEndGo`)
1. Pada layanan `BackEndGo` (mis. di Render), tambahkan environment variable:
   - `HOST_MONITOR_KEY=<kunci-rahasia-unik-sekolah>`
2. Di **HostMonitor**, klik **+ Tambah Sekolah**, lalu masukkan:
   - **URL API Backend**: misalnya `https://datasisdemo.mrapro.site/api`
   - **HOST_MONITOR_KEY**: harus sama persis dengan env `HOST_MONITOR_KEY` di backend sekolah tersebut.
3. Admin sekolah **tidak bisa** memperpanjang atau membuka kunci langganan sendiri dari panel admin sekolah—mereka hanya melihat tanggal berakhir, menerima banner pengingat H-30/H-7, dan mengatur kapan notifikasi pengingat muncul.
