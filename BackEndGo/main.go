package main

import (
	"context"
	"database/sql"
	"errors"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	_ "github.com/jackc/pgx/v5/stdlib"
	_ "time/tzdata"
)

type App struct {
	db    *sql.DB
	cfg   Config
	cache *Cache
	loc   *time.Location
}

func main() {
	cfg := loadConfig()
	if len(cfg.Secret) < 16 {
		log.Fatal("API_TOKEN_SECRET (atau APP_KEY) wajib diisi, minimal 16 karakter")
	}

	db, err := sql.Open("pgx", cfg.DatabaseURL)
	if err != nil {
		log.Fatalf("buka database: %v", err)
	}
	db.SetMaxOpenConns(10)
	db.SetMaxIdleConns(5)
	db.SetConnMaxLifetime(30 * time.Minute)

	loc, err := time.LoadLocation(cfg.SchoolTZ)
	if err != nil {
		loc = time.UTC
	}

	app := &App{db: db, cfg: cfg, cache: newCache(), loc: loc}

	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	if err := db.PingContext(ctx); err != nil {
		log.Printf("PERINGATAN: database belum terhubung: %v", err)
	} else {
		app.ensureSchema(ctx)
		app.ensureIndexes(ctx)
	}
	cancel()

	srv := &http.Server{
		Addr:              ":" + cfg.Port,
		Handler:           app.routes(),
		ReadHeaderTimeout: 10 * time.Second,
		ReadTimeout:       40 * time.Second,
		WriteTimeout:      60 * time.Second,
		IdleTimeout:       120 * time.Second,
	}

	go func() {
		log.Printf("SD22 API berjalan di :%s", cfg.Port)
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Fatalf("server: %v", err)
		}
	}()

	stop := make(chan os.Signal, 1)
	signal.Notify(stop, syscall.SIGINT, syscall.SIGTERM)
	<-stop

	shutdownCtx, done := context.WithTimeout(context.Background(), 15*time.Second)
	defer done()
	_ = srv.Shutdown(shutdownCtx)
	_ = db.Close()
}

func (a *App) routes() http.Handler {
	mux := http.NewServeMux()
	login := newLimiter(10, time.Minute)
	sandi := newLimiter(20, time.Minute)
	ppdbLimit := newLimiter(6, time.Minute)
	berkasLimit := newLimiter(24, time.Minute)
	pub := func(h http.HandlerFunc) http.HandlerFunc { return publicCache(60, h) }
	adminGuru := a.auth("admin", "guru")
	admin := a.auth("admin")

	mux.HandleFunc("GET /up", func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, http.StatusOK, M{"status": "ok"})
	})
	mux.HandleFunc("GET /{$}", func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, http.StatusOK, M{"app": "SD22 API", "status": "ok"})
	})

	files := http.StripPrefix("/uploads/", http.FileServer(http.Dir(a.cfg.UploadDir)))
	mux.HandleFunc("GET /uploads/", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "public, max-age=2592000, immutable")
		files.ServeHTTP(w, r)
	})

	mux.HandleFunc("POST /api/login", login.wrap(a.login))
	mux.HandleFunc("POST /api/ortu/minta-sandi", sandi.wrap(a.sandiMinta))
	mux.HandleFunc("POST /api/ortu/status-sandi", sandi.wrap(a.sandiStatus))
	mux.HandleFunc("POST /api/ortu/ganti-sandi", sandi.wrap(a.sandiGanti))
	mux.HandleFunc("POST /api/guru-sandi/minta", sandi.wrap(a.sandiGuruMinta))
	mux.HandleFunc("POST /api/guru-sandi/status", sandi.wrap(a.sandiGuruStatus))
	mux.HandleFunc("POST /api/guru-sandi/ganti", sandi.wrap(a.sandiGuruGanti))
	mux.HandleFunc("GET /api/me", a.auth("admin", "guru", "siswa")(a.me))

	mux.HandleFunc("GET /api/beranda", pub(a.beranda))
	mux.HandleFunc("GET /api/identitas", pub(a.identitasGet))
	mux.HandleFunc("GET /api/latar", pub(a.latarGet))
	mux.HandleFunc("GET /api/artikel", pub(a.artikelList))
	mux.HandleFunc("GET /api/artikel/{id}", pub(a.artikelShow))
	mux.HandleFunc("GET /api/guru", pub(a.guruList))
	mux.HandleFunc("GET /api/pengumuman", pub(a.pengumumanList))
	mux.HandleFunc("GET /api/pengumuman/semua", admin(a.pengumumanSemua))
	mux.HandleFunc("POST /api/pengumuman", admin(a.pengumumanStore))
	mux.HandleFunc("PUT /api/pengumuman/{id}", admin(a.pengumumanUpdate))
	mux.HandleFunc("DELETE /api/pengumuman/{id}", admin(a.pengumumanDelete))

	mux.HandleFunc("GET /api/bobot-nilai", adminGuru(a.bobotGet))
	mux.HandleFunc("POST /api/bobot-nilai", admin(a.bobotSimpan))
	mux.HandleFunc("POST /api/siswa/import", admin(a.siswaImport))
	mux.HandleFunc("POST /api/guru/import", admin(a.guruImport))
	mux.HandleFunc("POST /api/nilai/import", admin(a.nilaiImport))
	mux.HandleFunc("POST /api/kenaikan-kelas", admin(a.kenaikanKelas))
	mux.HandleFunc("GET /api/kenaikan-kelas/riwayat", admin(a.kenaikanRiwayat))
	mux.HandleFunc("GET /api/log-aktivitas", admin(a.logList))

	mux.HandleFunc("GET /api/absensi", adminGuru(a.absensiGet))
	mux.HandleFunc("POST /api/absensi", adminGuru(a.absensiSimpan))
	mux.HandleFunc("GET /api/absensi/rekap", adminGuru(a.absensiRekap))
	mux.HandleFunc("GET /api/absensi-saya", a.auth("siswa")(a.absensiSaya))
	mux.HandleFunc("POST /api/izin-saya", a.auth("siswa")(a.izinSayaStore))
	mux.HandleFunc("GET /api/izin-saya", a.auth("siswa")(a.izinSayaList))
	mux.HandleFunc("GET /api/izin", adminGuru(a.izinList))
	mux.HandleFunc("PUT /api/izin/{id}", adminGuru(a.izinVerifikasi))
	mux.HandleFunc("GET /api/izin/{id}/lampiran", a.auth("admin", "guru", "siswa")(a.izinLampiran))
	mux.HandleFunc("GET /api/riwayat-nilai-saya", a.auth("siswa")(a.riwayatNilaiSaya))
	mux.HandleFunc("GET /api/guru/ringkasan", adminGuru(a.guruRingkasan))

	// Tahap 3: kalender, album, profil, PPDB
	mux.HandleFunc("GET /api/kegiatan", pub(a.kegiatanList))
	mux.HandleFunc("POST /api/kegiatan", admin(a.kegiatanStore))
	mux.HandleFunc("PUT /api/kegiatan/{id}", admin(a.kegiatanUpdate))
	mux.HandleFunc("DELETE /api/kegiatan/{id}", admin(a.kegiatanDelete))

	mux.HandleFunc("GET /api/album", pub(a.albumList))
	mux.HandleFunc("GET /api/album/{id}", pub(a.albumShow))
	mux.HandleFunc("POST /api/album", admin(a.albumStore))
	mux.HandleFunc("POST /api/album/{id}", admin(a.albumUpdate))
	mux.HandleFunc("POST /api/album/{id}/foto", admin(a.albumFotoTambah))
	mux.HandleFunc("DELETE /api/album/foto/{id}", admin(a.albumFotoDelete))
	mux.HandleFunc("DELETE /api/album/{id}", admin(a.albumDelete))

	mux.HandleFunc("GET /api/profil", pub(a.profilGet))
	mux.HandleFunc("POST /api/profil/teks", admin(a.profilTeksSimpan))
	mux.HandleFunc("POST /api/prestasi", admin(a.prestasiStore))
	mux.HandleFunc("PUT /api/prestasi/{id}", admin(a.prestasiUpdate))
	mux.HandleFunc("DELETE /api/prestasi/{id}", admin(a.prestasiDelete))
	mux.HandleFunc("POST /api/fasilitas", admin(a.fasilitasStore))
	mux.HandleFunc("POST /api/fasilitas/{id}", admin(a.fasilitasUpdate))
	mux.HandleFunc("DELETE /api/fasilitas/{id}", admin(a.fasilitasDelete))

	mux.HandleFunc("GET /api/ekskul", pub(a.ekskulList))
	mux.HandleFunc("POST /api/ekskul", admin(a.ekskulStore))
	mux.HandleFunc("PUT /api/ekskul/{id}", admin(a.ekskulUpdate))
	mux.HandleFunc("DELETE /api/ekskul/{id}", admin(a.ekskulDelete))

	mux.HandleFunc("GET /api/dokumen", pub(a.dokumenList))
	mux.HandleFunc("GET /api/dokumen/{id}/unduh", a.dokumenUnduh)
	mux.HandleFunc("POST /api/dokumen", admin(a.dokumenStore))
	mux.HandleFunc("POST /api/dokumen/{id}", admin(a.dokumenUpdate))
	mux.HandleFunc("DELETE /api/dokumen/{id}", admin(a.dokumenDelete))

	mux.HandleFunc("GET /api/ppdb/info", a.ppdbInfoGet)
	mux.HandleFunc("POST /api/ppdb/daftar", ppdbLimit.wrap(a.ppdbDaftar))
	mux.HandleFunc("POST /api/ppdb/status", ppdbLimit.wrap(a.ppdbCekStatus))
	mux.HandleFunc("POST /api/ppdb/berkas", berkasLimit.wrap(a.ppdbBerkasUnggah))
	mux.HandleFunc("GET /api/ppdb", admin(a.ppdbList))
	mux.HandleFunc("PUT /api/ppdb/{id}", admin(a.ppdbUbahStatus))
	mux.HandleFunc("POST /api/ppdb/{id}/jadikan-siswa", admin(a.ppdbJadikanSiswa))
	mux.HandleFunc("DELETE /api/ppdb/{id}", admin(a.ppdbDelete))
	mux.HandleFunc("POST /api/ppdb/pengaturan", admin(a.ppdbPengaturan))
	mux.HandleFunc("GET /api/ppdb/{id}/berkas", admin(a.ppdbBerkasList))
	mux.HandleFunc("GET /api/ppdb/{id}/berkas/{jenis}", admin(a.ppdbBerkasLihat))
	mux.HandleFunc("GET /api/akun-terkunci", admin(a.akunTerkunciList))
	mux.HandleFunc("GET /api/akademik", admin(a.akademikGet))
	mux.HandleFunc("POST /api/akademik/semester", admin(a.akademikSemester))
	mux.HandleFunc("POST /api/akademik/skala", admin(a.akademikSkala))
	mux.HandleFunc("GET /api/catatan-wali", adminGuru(a.catatanWaliList))
	mux.HandleFunc("POST /api/catatan-wali", adminGuru(a.catatanWaliSimpan))
	mux.HandleFunc("GET /api/jadwal-saya", a.auth("siswa")(a.jadwalSaya))
	mux.HandleFunc("GET /api/cadangan/unduh", admin(a.cadanganUnduh))
	mux.HandleFunc("GET /api/status", admin(a.statusSistem))
	mux.HandleFunc("GET /api/status/ringkas", admin(a.statusRingkas))
	mux.HandleFunc("GET /api/cadangan/status", admin(a.cadanganStatus))
	mux.HandleFunc("POST /api/cadangan/pengaturan", admin(a.cadanganPengaturan))
	mux.HandleFunc("GET /api/langganan", adminGuru(a.langgananGet))
	mux.HandleFunc("PUT /api/langganan/pengingat", admin(a.langgananPengingatUpdate))
	mux.HandleFunc("GET /api/host/ringkasan", a.hostAuth(a.hostRingkasan))
	mux.HandleFunc("PUT /api/host/langganan", a.hostAuth(a.hostLanggananUpdate))
	mux.HandleFunc("POST /api/host/langganan/perpanjang", a.hostAuth(a.hostLanggananPerpanjang))
	mux.HandleFunc("GET /api/wa/status", admin(a.waStatus))
	mux.HandleFunc("POST /api/wa/pengaturan", admin(a.waPengaturan))
	mux.HandleFunc("POST /api/wa/uji", admin(a.waUji))
	mux.HandleFunc("POST /api/akun-terkunci/buka", admin(a.akunBukaKunci))

	mux.HandleFunc("GET /api/akun/admin", admin(a.akunAdminList))
	mux.HandleFunc("POST /api/akun/admin", admin(a.akunAdminStore))
	mux.HandleFunc("PUT /api/akun/admin/{id}", admin(a.akunAdminUpdate))
	mux.HandleFunc("DELETE /api/akun/admin/{id}", admin(a.akunAdminDelete))
	mux.HandleFunc("GET /api/akun/guru", admin(a.akunGuruList))
	mux.HandleFunc("PUT /api/akun/guru/{id}", admin(a.akunSetSandi("guru", "id_guru")))
	mux.HandleFunc("GET /api/notifikasi/jumlah", admin(a.notifJumlah))
	mux.HandleFunc("GET /api/notifikasi", admin(a.notifList))
	mux.HandleFunc("POST /api/notifikasi/{id}/izinkan", admin(a.notifUbah("disetujui", "Izin ganti sandi diberikan")))
	mux.HandleFunc("POST /api/notifikasi/{id}/tolak", admin(a.notifUbah("ditolak", "Permintaan ditolak")))
	mux.HandleFunc("GET /api/akun/siswa", admin(a.akunSiswaList))
	mux.HandleFunc("PUT /api/akun/siswa/{id}", admin(a.akunSetSandi("siswa", "id_siswa")))

	mux.HandleFunc("GET /api/siswa-saya", a.auth("siswa")(a.siswaSaya))

	mux.HandleFunc("GET /api/dashboard", adminGuru(a.dashboard))
	mux.HandleFunc("GET /api/siswa", adminGuru(a.siswaList))
	mux.HandleFunc("GET /api/siswa/{id}", adminGuru(a.siswaShow))
	mux.HandleFunc("GET /api/kelas", adminGuru(a.kelasList))
	mux.HandleFunc("GET /api/kelas-saya", adminGuru(a.kelasSaya))
	mux.HandleFunc("GET /api/mapel", adminGuru(a.mapelList))
	mux.HandleFunc("GET /api/nilai", adminGuru(a.nilaiList))
	mux.HandleFunc("POST /api/nilai", adminGuru(a.nilaiStore))
	mux.HandleFunc("PUT /api/nilai/{id}", adminGuru(a.nilaiUpdate))
	mux.HandleFunc("GET /api/rekap-kelas", adminGuru(a.rekapKelas))
	mux.HandleFunc("GET /api/rekap-nilai", adminGuru(a.rekapSiswa))
	mux.HandleFunc("GET /api/jadwal", adminGuru(a.jadwalList))
	mux.HandleFunc("GET /api/jadwal-hari-ini", adminGuru(a.jadwalHariIni))

	mux.HandleFunc("POST /api/guru/ubah-jabatan", admin(a.guruSetKepala))
	mux.HandleFunc("GET /api/guru/{id}", admin(a.guruShow))
	mux.HandleFunc("POST /api/guru", admin(a.guruStore))
	mux.HandleFunc("POST /api/guru/{id}", admin(a.guruUpdate))
	mux.HandleFunc("DELETE /api/guru/{id}", admin(a.guruDelete))

	mux.HandleFunc("POST /api/siswa", adminGuru(a.siswaStore))
	mux.HandleFunc("POST /api/siswa/{id}", adminGuru(a.siswaUpdate))
	mux.HandleFunc("DELETE /api/siswa/{id}", admin(a.siswaDelete))

	mux.HandleFunc("POST /api/kelas", admin(a.kelasStore))
	mux.HandleFunc("PUT /api/kelas/{id}", admin(a.kelasUpdate))
	mux.HandleFunc("POST /api/mapel", admin(a.mapelStore))

	mux.HandleFunc("DELETE /api/nilai/kelas/{id}", admin(a.nilaiResetKelas))
	mux.HandleFunc("DELETE /api/nilai/{id}", admin(a.nilaiDelete))

	mux.HandleFunc("POST /api/jadwal", admin(a.jadwalStore))
	mux.HandleFunc("POST /api/jadwal/reset", admin(a.jadwalReset))
	mux.HandleFunc("DELETE /api/jadwal/{id}", admin(a.jadwalDelete))

	mux.HandleFunc("POST /api/identitas/update", admin(a.identitasUpdate))
	mux.HandleFunc("POST /api/latar/update", admin(a.latarUpdate))

	mux.HandleFunc("POST /api/artikel", admin(a.artikelStore))
	mux.HandleFunc("POST /api/artikel/{id}", admin(a.artikelUpdate))
	mux.HandleFunc("DELETE /api/artikel/{id}", admin(a.artikelDelete))

	return recoverer(a.cors(gzipMiddleware(a.pantauGalat(mux))))
}

func (a *App) ensureSchema(ctx context.Context) {
	stmts := []string{
		`ALTER TABLE guru ADD COLUMN IF NOT EXISTS password TEXT`,
		`ALTER TABLE siswa ADD COLUMN IF NOT EXISTS password TEXT`,
		`CREATE TABLE IF NOT EXISTS permintaan_sandi (
			id BIGSERIAL PRIMARY KEY,
			id_siswa BIGINT NOT NULL,
			token_hash TEXT NOT NULL,
			status TEXT NOT NULL DEFAULT 'menunggu',
			dibuat TIMESTAMPTZ NOT NULL DEFAULT NOW(),
			disetujui TIMESTAMPTZ
		)`,
		`ALTER TABLE permintaan_sandi ADD COLUMN IF NOT EXISTS selesai TIMESTAMPTZ`,
		// Permintaan ganti sandi kini bisa dari guru (id_guru) maupun orang tua (id_siswa)
		`ALTER TABLE permintaan_sandi ALTER COLUMN id_siswa DROP NOT NULL`,
		`ALTER TABLE permintaan_sandi ADD COLUMN IF NOT EXISTS id_guru BIGINT`,
		`CREATE INDEX IF NOT EXISTS idx_permintaan_sandi_guru ON permintaan_sandi (id_guru, status)`,
		// Absensi harian (satu baris per siswa per tanggal) dan pengumuman
		`CREATE TABLE IF NOT EXISTS absensi_harian (
			id BIGSERIAL PRIMARY KEY,
			id_siswa BIGINT NOT NULL,
			id_kelas BIGINT,
			tanggal DATE NOT NULL,
			status TEXT NOT NULL,
			keterangan TEXT,
			dicatat_oleh TEXT,
			diperbarui TIMESTAMPTZ NOT NULL DEFAULT NOW(),
			UNIQUE (id_siswa, tanggal)
		)`,
		`CREATE INDEX IF NOT EXISTS idx_absensi_kelas_tanggal ON absensi_harian (id_kelas, tanggal)`,
		// Tahap 2: komponen & bobot nilai, arsip nilai, log aktivitas
		`ALTER TABLE rekap_nilai ADD COLUMN IF NOT EXISTS nilai_tugas INT`,
		`ALTER TABLE rekap_nilai ADD COLUMN IF NOT EXISTS nilai_uts INT`,
		`ALTER TABLE rekap_nilai ADD COLUMN IF NOT EXISTS nilai_uas INT`,
		`CREATE TABLE IF NOT EXISTS pengaturan (kunci TEXT PRIMARY KEY, nilai TEXT NOT NULL)`,
		`CREATE TABLE IF NOT EXISTS arsip_nilai (
			id BIGSERIAL PRIMARY KEY,
			id_siswa BIGINT, nama_siswa TEXT, nama_kelas TEXT, mapel TEXT, nilai INT,
			tahun_ajaran TEXT, semester TEXT,
			diarsipkan TIMESTAMPTZ NOT NULL DEFAULT NOW()
		)`,
		`CREATE INDEX IF NOT EXISTS idx_arsip_siswa ON arsip_nilai (id_siswa)`,
		`CREATE TABLE IF NOT EXISTS log_aktivitas (
			id BIGSERIAL PRIMARY KEY,
			waktu TIMESTAMPTZ NOT NULL DEFAULT NOW(),
			peran TEXT NOT NULL DEFAULT '-', pengguna TEXT, aksi TEXT NOT NULL, objek TEXT, keterangan TEXT, ip TEXT
		)`,
		`CREATE INDEX IF NOT EXISTS idx_log_waktu ON log_aktivitas (waktu DESC)`,
		`DELETE FROM log_aktivitas WHERE waktu < NOW() - INTERVAL '180 days'`,
		`CREATE TABLE IF NOT EXISTS pengumuman (
			id BIGSERIAL PRIMARY KEY,
			judul TEXT NOT NULL,
			isi TEXT NOT NULL,
			target TEXT NOT NULL DEFAULT 'semua',
			penting BOOLEAN NOT NULL DEFAULT FALSE,
			berlaku_sampai DATE,
			dibuat_oleh TEXT,
			dibuat TIMESTAMPTZ NOT NULL DEFAULT NOW()
		)`,
		`CREATE INDEX IF NOT EXISTS idx_permintaan_sandi_siswa ON permintaan_sandi (id_siswa, status)`,
		// Tahap 3: kalender kegiatan, album galeri, profil sekolah, PPDB online
		`CREATE TABLE IF NOT EXISTS kegiatan (
			id BIGSERIAL PRIMARY KEY,
			judul TEXT NOT NULL,
			deskripsi TEXT,
			jenis TEXT NOT NULL DEFAULT 'kegiatan',
			mulai DATE NOT NULL,
			selesai DATE,
			lokasi TEXT,
			dibuat TIMESTAMPTZ NOT NULL DEFAULT NOW()
		)`,
		`CREATE INDEX IF NOT EXISTS idx_kegiatan_mulai ON kegiatan (mulai)`,
		`CREATE TABLE IF NOT EXISTS album (
			id BIGSERIAL PRIMARY KEY,
			judul TEXT NOT NULL,
			deskripsi TEXT,
			tanggal DATE NOT NULL DEFAULT CURRENT_DATE,
			dibuat TIMESTAMPTZ NOT NULL DEFAULT NOW()
		)`,
		`CREATE TABLE IF NOT EXISTS album_foto (
			id BIGSERIAL PRIMARY KEY,
			id_album BIGINT NOT NULL,
			foto TEXT NOT NULL,
			keterangan TEXT,
			dibuat TIMESTAMPTZ NOT NULL DEFAULT NOW()
		)`,
		`CREATE INDEX IF NOT EXISTS idx_album_foto_album ON album_foto (id_album, id)`,
		`CREATE TABLE IF NOT EXISTS prestasi (
			id BIGSERIAL PRIMARY KEY,
			judul TEXT NOT NULL,
			tingkat TEXT NOT NULL DEFAULT 'Sekolah',
			tahun INT NOT NULL,
			peraih TEXT,
			deskripsi TEXT,
			dibuat TIMESTAMPTZ NOT NULL DEFAULT NOW()
		)`,
		`CREATE TABLE IF NOT EXISTS fasilitas (
			id BIGSERIAL PRIMARY KEY,
			nama TEXT NOT NULL,
			deskripsi TEXT,
			foto TEXT,
			dibuat TIMESTAMPTZ NOT NULL DEFAULT NOW()
		)`,
		`CREATE TABLE IF NOT EXISTS ppdb_pendaftar (
			id BIGSERIAL PRIMARY KEY,
			nomor TEXT NOT NULL UNIQUE,
			tahun TEXT NOT NULL,
			nama TEXT NOT NULL,
			nisn TEXT,
			tempat_lahir TEXT NOT NULL,
			tgl_lahir DATE NOT NULL,
			jenis_kelamin TEXT NOT NULL,
			alamat TEXT NOT NULL,
			asal_sekolah TEXT,
			nama_ortu TEXT NOT NULL,
			hp_ortu TEXT NOT NULL,
			status TEXT NOT NULL DEFAULT 'menunggu',
			catatan TEXT,
			id_siswa BIGINT,
			dibuat TIMESTAMPTZ NOT NULL DEFAULT NOW()
		)`,
		`CREATE INDEX IF NOT EXISTS idx_ppdb_status ON ppdb_pendaftar (status, id DESC)`,
		// Berkas PPDB disimpan privat di database (bukan folder /uploads yang publik)
		`CREATE TABLE IF NOT EXISTS ppdb_berkas (
			id BIGSERIAL PRIMARY KEY,
			id_pendaftar BIGINT NOT NULL,
			jenis TEXT NOT NULL,
			nama_asli TEXT,
			mime TEXT NOT NULL,
			ukuran INT NOT NULL,
			data BYTEA NOT NULL,
			dibuat TIMESTAMPTZ NOT NULL DEFAULT NOW(),
			UNIQUE (id_pendaftar, jenis)
		)`,
		// Pembatas percobaan login per akun
		`CREATE TABLE IF NOT EXISTS percobaan_login (
			kunci TEXT PRIMARY KEY,
			gagal INT NOT NULL DEFAULT 0,
			terakhir TIMESTAMPTZ NOT NULL DEFAULT NOW(),
			terkunci_sampai TIMESTAMPTZ
		)`,
		`DELETE FROM percobaan_login WHERE terakhir < NOW() - INTERVAL '1 day'`,
		// Riwayat pesan WhatsApp otomatis (Fonnte)
		`CREATE TABLE IF NOT EXISTS notifikasi_wa (
			id BIGSERIAL PRIMARY KEY,
			waktu TIMESTAMPTZ NOT NULL DEFAULT NOW(),
			jenis TEXT NOT NULL,
			nama TEXT,
			tujuan TEXT NOT NULL,
			status TEXT NOT NULL,
			keterangan TEXT
		)`,
		`CREATE INDEX IF NOT EXISTS idx_notifikasi_wa_tujuan ON notifikasi_wa (tujuan, jenis, waktu DESC)`,
		`DELETE FROM notifikasi_wa WHERE waktu < NOW() - INTERVAL '90 days'`,
		// Catatan galat server (5xx / panic) untuk halaman Status Sistem
		`CREATE TABLE IF NOT EXISTS catatan_error (
			id BIGSERIAL PRIMARY KEY,
			waktu TIMESTAMPTZ NOT NULL DEFAULT NOW(),
			metode TEXT, path TEXT, status INT, pesan TEXT
		)`,
		`CREATE INDEX IF NOT EXISTS idx_catatan_error_waktu ON catatan_error (waktu DESC)`,
		// Catatan wali kelas per siswa per tahun ajaran & semester (tampil di rapor dan portal orang tua)
		`CREATE TABLE IF NOT EXISTS catatan_wali (
			id BIGSERIAL PRIMARY KEY,
			id_siswa BIGINT NOT NULL,
			tahun_ajaran TEXT NOT NULL DEFAULT '',
			semester TEXT NOT NULL DEFAULT '',
			catatan TEXT NOT NULL,
			dicatat_oleh TEXT,
			diubah TIMESTAMPTZ NOT NULL DEFAULT NOW(),
			UNIQUE (id_siswa, tahun_ajaran, semester)
		)`,
		`DELETE FROM catatan_error WHERE waktu < NOW() - INTERVAL '14 days'`,
		// Ekstrakurikuler & Pusat Unduhan Dokumen Sekolah
		`CREATE TABLE IF NOT EXISTS ekstrakurikuler (
			id BIGSERIAL PRIMARY KEY,
			nama TEXT NOT NULL,
			kategori TEXT NOT NULL DEFAULT 'Kepanduan',
			hari TEXT NOT NULL,
			jam TEXT,
			lokasi TEXT,
			pembina TEXT,
			deskripsi TEXT,
			dibuat TIMESTAMPTZ NOT NULL DEFAULT NOW()
		)`,
		`CREATE TABLE IF NOT EXISTS dokumen_unduhan (
			id BIGSERIAL PRIMARY KEY,
			judul TEXT NOT NULL,
			kategori TEXT NOT NULL DEFAULT 'Akademik',
			deskripsi TEXT,
			isi TEXT,
			nama_file TEXT,
			mime TEXT,
			ukuran INT NOT NULL DEFAULT 0,
			data BYTEA,
			diperbarui TIMESTAMPTZ NOT NULL DEFAULT NOW()
		)`,
		// Pengajuan izin / sakit online dari orang tua (lampiran disimpan privat di DB)
		`CREATE TABLE IF NOT EXISTS pengajuan_izin (
			id BIGSERIAL PRIMARY KEY,
			id_siswa BIGINT NOT NULL,
			id_kelas BIGINT,
			jenis TEXT NOT NULL,
			tanggal_mulai DATE NOT NULL,
			tanggal_selesai DATE NOT NULL,
			alasan TEXT NOT NULL,
			lampiran_nama TEXT,
			lampiran_mime TEXT,
			lampiran_ukuran INT NOT NULL DEFAULT 0,
			lampiran_data BYTEA,
			status TEXT NOT NULL DEFAULT 'menunggu',
			catatan_verifikasi TEXT,
			diverifikasi_oleh TEXT,
			dibuat TIMESTAMPTZ NOT NULL DEFAULT NOW(),
			diperbarui TIMESTAMPTZ NOT NULL DEFAULT NOW()
		)`,
		`CREATE INDEX IF NOT EXISTS idx_pengajuan_izin_kelas_status ON pengajuan_izin (id_kelas, status, id DESC)`,
		`CREATE INDEX IF NOT EXISTS idx_pengajuan_izin_siswa ON pengajuan_izin (id_siswa, id DESC)`,
		`ALTER TABLE absensi_harian ADD COLUMN IF NOT EXISTS diperbarui TIMESTAMPTZ NOT NULL DEFAULT NOW()`,
		`ALTER TABLE pengajuan_izin ADD COLUMN IF NOT EXISTS diperbarui TIMESTAMPTZ NOT NULL DEFAULT NOW()`,
		`ALTER TABLE pengajuan_izin ADD COLUMN IF NOT EXISTS catatan_verifikasi TEXT`,
		`ALTER TABLE pengajuan_izin ADD COLUMN IF NOT EXISTS diverifikasi_oleh TEXT`,
		// Masa aktif langganan sekolah & riwayat perpanjangan dari Host/Developer
		`CREATE TABLE IF NOT EXISTS langganan_status (
			id INT PRIMARY KEY DEFAULT 1,
			kode_lisensi TEXT NOT NULL,
			paket TEXT NOT NULL DEFAULT 'Tahunan',
			status TEXT NOT NULL DEFAULT 'aktif',
			tanggal_mulai DATE NOT NULL DEFAULT CURRENT_DATE,
			tanggal_berakhir DATE NOT NULL DEFAULT (CURRENT_DATE + INTERVAL '365 days'),
			masa_tenggang_hari INT NOT NULL DEFAULT 7,
			pengingat_hari INT NOT NULL DEFAULT 30,
			kontak_host TEXT,
			catatan TEXT,
			diperbarui TIMESTAMPTZ NOT NULL DEFAULT NOW()
		)`,
		`CREATE TABLE IF NOT EXISTS riwayat_langganan (
			id BIGSERIAL PRIMARY KEY,
			aksi TEXT NOT NULL,
			paket TEXT,
			berakhir_sebelum DATE,
			berakhir_sesudah DATE,
			catatan TEXT,
			oleh TEXT,
			waktu TIMESTAMPTZ NOT NULL DEFAULT NOW()
		)`,
	}
	for _, s := range stmts {
		if _, err := a.db.ExecContext(ctx, s); err != nil {
			log.Printf("skema dilewati: %v", err)
		}
	}
	a.seedEkskulDokumen(ctx)
	if err := a.ensureLanggananRow(ctx); err != nil {
		log.Printf("langganan awal dilewati: %v", err)
	}
}

func (a *App) ensureIndexes(ctx context.Context) {
	stmts := []string{
		`CREATE INDEX IF NOT EXISTS idx_jadwal_kelas_hari ON jadwal (kelas_id, hari)`,
		`CREATE INDEX IF NOT EXISTS idx_jadwal_guru_hari ON jadwal (guru_id, hari)`,
		`CREATE INDEX IF NOT EXISTS idx_jadwal_hari_jam ON jadwal (hari, jam_mulai)`,
		`CREATE INDEX IF NOT EXISTS idx_nilai_siswa ON rekap_nilai (id_siswa)`,
		`CREATE INDEX IF NOT EXISTS idx_nilai_kelas ON rekap_nilai (id_kelas)`,
		`CREATE INDEX IF NOT EXISTS idx_nilai_mapel ON rekap_nilai (id_mapel)`,
		`CREATE INDEX IF NOT EXISTS idx_siswa_kelas ON siswa (id_kelas)`,
		`CREATE INDEX IF NOT EXISTS idx_siswa_nama ON siswa (nama_siswa)`,
		`CREATE INDEX IF NOT EXISTS idx_artikel_tanggal ON artikel (tanggal_upload)`,
		`CREATE INDEX IF NOT EXISTS idx_guru_nama ON guru (nama_guru)`,
		`CREATE INDEX IF NOT EXISTS idx_kelas_wali ON kelas (wali_kelas)`,
		`CREATE INDEX IF NOT EXISTS idx_admin_username ON admin (username)`,
	}
	for _, s := range stmts {
		if _, err := a.db.ExecContext(ctx, s); err != nil {
			log.Printf("index dilewati: %v", err)
		}
	}
}
