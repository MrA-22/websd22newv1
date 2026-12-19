package main

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"runtime"
	"strconv"
	"strings"
	"sync"
	"time"
)

// Pemantauan: halaman status untuk admin (database, WhatsApp/Fonnte, keamanan login, galat server, cadangan).

var waktuMulai = time.Now()

// ---------- pencatatan galat server (HTTP 5xx dan panic) ----------

// statusWriter membungkus ResponseWriter untuk mengetahui kode status akhir; serverError menitipkan pesan galatnya di sini.
type statusWriter struct {
	http.ResponseWriter
	status int
	err    string
}

func (s *statusWriter) WriteHeader(code int) {
	if s.status == 0 {
		s.status = code
	}
	s.ResponseWriter.WriteHeader(code)
}

func (s *statusWriter) Write(b []byte) (int, error) {
	if s.status == 0 {
		s.status = http.StatusOK
	}
	return s.ResponseWriter.Write(b)
}

func (s *statusWriter) Unwrap() http.ResponseWriter { return s.ResponseWriter }

type galat struct {
	Waktu  time.Time `json:"waktu"`
	Metode string    `json:"metode"`
	Path   string    `json:"path"`
	Status int       `json:"status"`
	Pesan  string    `json:"pesan"`
}

var ringGalat = struct {
	sync.Mutex
	items  []galat
	jendel time.Time
	hitung int
}{}

const maksRingGalat = 100

// catatGalat menyimpan ke memori (selalu) dan ke tabel catatan_error (upaya terbaik, dibatasi 30/menit agar database yang sedang bermasalah tidak dibanjiri).
func (a *App) catatGalat(metode, path string, status int, pesan string) {
	if rs := []rune(pesan); len(rs) > 300 {
		pesan = string(rs[:300])
	}
	g := galat{Waktu: time.Now(), Metode: metode, Path: path, Status: status, Pesan: pesan}

	ringGalat.Lock()
	ringGalat.items = append(ringGalat.items, g)
	if len(ringGalat.items) > maksRingGalat {
		ringGalat.items = ringGalat.items[len(ringGalat.items)-maksRingGalat:]
	}
	if time.Since(ringGalat.jendel) > time.Minute {
		ringGalat.jendel, ringGalat.hitung = time.Now(), 0
	}
	ringGalat.hitung++
	boleh := ringGalat.hitung <= 30
	ringGalat.Unlock()

	if boleh && a.db != nil {
		go func() {
			ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
			defer cancel()
			_, _ = a.db.ExecContext(ctx, `INSERT INTO catatan_error (metode, path, status, pesan) VALUES ($1,$2,$3,$4)`, metode, path, status, pesan)
		}()
	}
}

// pantauGalat dipasang di sekeliling mux: mencatat respons 5xx dan panic (panic diteruskan ke recoverer).
func (a *App) pantauGalat(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		sw := &statusWriter{ResponseWriter: w}
		defer func() {
			if rec := recover(); rec != nil {
				a.catatGalat(r.Method, r.URL.Path, http.StatusInternalServerError, fmt.Sprint("panic: ", rec))
				panic(rec)
			}
		}()
		next.ServeHTTP(sw, r)
		if sw.status >= 500 {
			a.catatGalat(r.Method, r.URL.Path, sw.status, sw.err)
		}
	})
}

// ---------- profil perangkat Fonnte (dibatasi oleh Fonnte, jadi di-cache 60 detik) ----------

type profilFonnte struct {
	Perangkat   string `json:"perangkat"`
	Status      string `json:"status"` // connect | disconnect
	Nama        string `json:"nama"`
	Paket       string `json:"paket"`
	Kuota       string `json:"kuota"`
	Kedaluwarsa string `json:"kedaluwarsa"`
	Galat       string `json:"galat,omitempty"`
}

var fonnteProfilURL = "https://api.fonnte.com/device"

var cacheFonnte = struct {
	sync.Mutex
	at time.Time
	p  profilFonnte
}{}

func (a *App) fonnteProfil(ctx context.Context) profilFonnte {
	cacheFonnte.Lock()
	defer cacheFonnte.Unlock()
	if time.Since(cacheFonnte.at) < 60*time.Second && cacheFonnte.p.Galat == "" {
		return cacheFonnte.p
	}
	p := profilFonnte{}
	c, cancel := context.WithTimeout(ctx, 10*time.Second)
	defer cancel()
	req, err := http.NewRequestWithContext(c, http.MethodPost, fonnteProfilURL, nil)
	if err != nil {
		p.Galat = err.Error()
		return p
	}
	req.Header.Set("Authorization", a.cfg.FonnteToken)
	resp, err := httpClient.Do(req)
	if err != nil {
		p.Galat = "Tidak dapat terhubung ke Fonnte."
		return p
	}
	defer resp.Body.Close()
	raw, _ := io.ReadAll(io.LimitReader(resp.Body, 64<<10))

	var out struct {
		Status       bool            `json:"status"`
		Reason       string          `json:"reason"`
		Device       string          `json:"device"`
		DeviceStatus string          `json:"device_status"`
		Name         string          `json:"name"`
		Package      string          `json:"package"`
		Quota        json.RawMessage `json:"quota"`
		Expired      json.RawMessage `json:"expired"`
	}
	if err := json.Unmarshal(raw, &out); err != nil {
		p.Galat = fmt.Sprintf("Balasan Fonnte tidak dikenali (HTTP %d).", resp.StatusCode)
		return p
	}
	if !out.Status {
		p.Galat = ringkasReason(out.Reason)
		return p
	}
	p = profilFonnte{Perangkat: maskNomor(out.Device), Status: out.DeviceStatus, Nama: out.Name, Paket: out.Package,
		Kuota: strings.Trim(string(out.Quota), `"`), Kedaluwarsa: strings.Trim(string(out.Expired), `"`)}
	cacheFonnte.at, cacheFonnte.p = time.Now(), p
	return p
}

// ---------- GET /api/status ----------

type peringatan struct {
	Tingkat string `json:"tingkat"` // bahaya | peringatan
	Pesan   string `json:"pesan"`
}

func (a *App) statusSistem(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	var warn []peringatan
	tambah := func(tingkat, pesan string) { warn = append(warn, peringatan{tingkat, pesan}) }

	// --- server ---
	var mem runtime.MemStats
	runtime.ReadMemStats(&mem)
	server := M{"uptime_detik": int64(time.Since(waktuMulai).Seconds()), "go": runtime.Version(),
		"goroutine": runtime.NumGoroutine(), "memori_mb": float64(mem.Alloc/1024/10) / 100, "zona": a.loc.String()}

	// --- database ---
	db := M{"ok": false}
	mulai := time.Now()
	if err := a.db.PingContext(ctx); err != nil {
		db["galat"] = "Database tidak dapat dihubungi."
		tambah("bahaya", "Database tidak dapat dihubungi.")
	} else {
		ms := time.Since(mulai).Milliseconds()
		db["ok"], db["latensi_ms"] = true, ms
		if ms > 1000 {
			tambah("peringatan", fmt.Sprintf("Database lambat merespons (%d ms).", ms))
		}
		var ukuran int64
		if err := a.db.QueryRowContext(ctx, `SELECT pg_database_size(current_database())`).Scan(&ukuran); err == nil {
			db["ukuran_mb"] = float64(ukuran/1024/1024*10) / 10
		}
		if rows, err := a.db.QueryContext(ctx, `SELECT c.relname, pg_total_relation_size(c.oid) FROM pg_class c
			JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relkind = 'r'
			ORDER BY 2 DESC LIMIT 5`); err == nil {
			besar := []M{}
			for rows.Next() {
				var nama string
				var b int64
				if rows.Scan(&nama, &b) == nil {
					besar = append(besar, M{"nama": nama, "mb": float64(b/1024*100/1024) / 100})
				}
			}
			rows.Close()
			db["tabel_terbesar"] = besar
		}
	}

	// --- keamanan login ---
	var gagal24, terkunci int
	_ = a.db.QueryRowContext(ctx, `SELECT COUNT(*) FROM log_aktivitas WHERE aksi = 'login gagal' AND waktu > NOW() - INTERVAL '24 hours'`).Scan(&gagal24)
	_ = a.db.QueryRowContext(ctx, `SELECT COUNT(*) FROM percobaan_login WHERE terkunci_sampai > NOW()`).Scan(&terkunci)
	if terkunci > 0 {
		tambah("peringatan", strconv.Itoa(terkunci)+" akun sedang terkunci karena terlalu banyak gagal login.")
	}
	if gagal24 >= 50 {
		tambah("peringatan", fmt.Sprintf("%d percobaan login gagal dalam 24 jam terakhir.", gagal24))
	}
	keamanan := M{"login_gagal_24j": gagal24, "akun_terkunci": terkunci}

	// --- WhatsApp / Fonnte ---
	var wTerkirim, wGagal int
	_ = a.db.QueryRowContext(ctx, `SELECT COUNT(*) FILTER (WHERE status = 'terkirim'), COUNT(*) FILTER (WHERE status = 'gagal')
		FROM notifikasi_wa WHERE waktu > NOW() - INTERVAL '24 hours'`).Scan(&wTerkirim, &wGagal)
	wa := M{"tersedia": a.waAktif(), "terkirim_24j": wTerkirim, "gagal_24j": wGagal}
	if a.waAktif() {
		wa["otomatis"] = a.waSiap(ctx)
		p := a.fonnteProfil(ctx)
		wa["perangkat"] = p
		switch {
		case p.Galat != "":
			tambah("bahaya", "WhatsApp (Fonnte): "+p.Galat)
		case p.Status != "connect":
			tambah("bahaya", "Perangkat WhatsApp di Fonnte terputus. Hubungkan kembali (scan QR) agar pesan otomatis terkirim.")
		}
		if k, err := strconv.Atoi(p.Kuota); err == nil && p.Galat == "" {
			if k <= 0 {
				tambah("bahaya", "Kuota pesan Fonnte habis.")
			} else if k <= 20 {
				tambah("peringatan", fmt.Sprintf("Kuota pesan Fonnte tinggal %d.", k))
			}
		}
		if wGagal >= 5 {
			tambah("peringatan", fmt.Sprintf("%d pesan WhatsApp gagal dalam 24 jam terakhir.", wGagal))
		}
	}

	// --- galat server ---
	terakhir := []galat{}
	var jml24 int
	if rows, err := a.db.QueryContext(ctx, `SELECT waktu, metode, path, status, COALESCE(pesan,'') FROM catatan_error ORDER BY id DESC LIMIT 15`); err == nil {
		for rows.Next() {
			var g galat
			if rows.Scan(&g.Waktu, &g.Metode, &g.Path, &g.Status, &g.Pesan) == nil {
				terakhir = append(terakhir, g)
			}
		}
		rows.Close()
		_ = a.db.QueryRowContext(ctx, `SELECT COUNT(*) FROM catatan_error WHERE waktu > NOW() - INTERVAL '24 hours'`).Scan(&jml24)
	}
	if len(terakhir) == 0 { // cadangan: catatan di memori (mis. saat tabel belum terbaca)
		ringGalat.Lock()
		for i := len(ringGalat.items) - 1; i >= 0 && len(terakhir) < 15; i-- {
			terakhir = append(terakhir, ringGalat.items[i])
		}
		jml24 = len(ringGalat.items)
		ringGalat.Unlock()
	}
	switch {
	case jml24 >= 20:
		tambah("bahaya", fmt.Sprintf("%d galat server dalam 24 jam terakhir.", jml24))
	case jml24 > 0:
		tambah("peringatan", fmt.Sprintf("%d galat server dalam 24 jam terakhir (lihat daftar di bawah).", jml24))
	}

	// --- cadangan ---
	cad := M{}
	if hari, tgl, err := a.pengingatCadangan(ctx); err == nil {
		cad["pengingat_hari"] = hari
		if tgl != nil {
			lalu := int(time.Since(*tgl).Hours() / 24)
			cad["hari_lalu"] = lalu
			if hari > 0 && lalu >= hari {
				tambah("peringatan", fmt.Sprintf("Sudah %d hari belum mengunduh cadangan data.", lalu))
			}
		} else if hari > 0 {
			tambah("peringatan", "Cadangan data belum pernah diunduh.")
		}
	}

	// --- langganan ---
	var langInfo any
	if l, err := a.bacaLangganan(ctx); err == nil {
		langInfo = l
		switch l.StatusEfektif {
		case "terkunci":
			tambah("bahaya", "Masa aktif langganan sekolah telah berakhir atau dikunci pengelola.")
		case "masa_tenggang":
			tambah("bahaya", fmt.Sprintf("Langganan sekolah masuk masa tenggang (tersisa %d hari sebelum terkunci).", l.SisaTenggangHari))
		case "segera_berakhir":
			tambah("peringatan", fmt.Sprintf("Masa aktif langganan sekolah berakhir dalam %d hari (%s).", l.SisaHari, l.TanggalBerakhir))
		}
	}

	status := "baik"
	for _, p := range warn {
		if p.Tingkat == "bahaya" {
			status = "bahaya"
			break
		}
		status = "peringatan"
	}
	if warn == nil {
		warn = []peringatan{}
	}
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, http.StatusOK, M{"waktu": time.Now().Format(time.RFC3339), "status": status, "peringatan": warn,
		"server": server, "database": db, "keamanan": keamanan, "whatsapp": wa,
		"galat": M{"jumlah_24j": jml24, "terakhir": terakhir}, "cadangan": cad, "langganan": langInfo})
}

// GET /api/status/ringkas — admin: hanya tingkat keseluruhan (dipakai banner dashboard); tanpa memanggil Fonnte.
func (a *App) statusRingkas(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	hasil := M{"status": "baik", "jumlah": 0}
	n, bahaya := 0, false
	if err := a.db.PingContext(ctx); err != nil {
		n++
		bahaya = true
	}
	var jml24 int
	_ = a.db.QueryRowContext(ctx, `SELECT COUNT(*) FROM catatan_error WHERE waktu > NOW() - INTERVAL '24 hours'`).Scan(&jml24)
	if jml24 > 0 {
		n++
		bahaya = bahaya || jml24 >= 20
	}
	if hari, tgl, err := a.pengingatCadangan(ctx); err == nil && hari > 0 && (tgl == nil || int(time.Since(*tgl).Hours()/24) >= hari) {
		n++
	}
	if l, err := a.bacaLangganan(ctx); err == nil && l.PengingatAktif {
		n++
		if l.Terkunci || l.StatusEfektif == "masa_tenggang" {
			bahaya = true
		}
	}
	if n > 0 {
		hasil["status"] = "peringatan"
		if bahaya {
			hasil["status"] = "bahaya"
		}
	}
	hasil["jumlah"] = n
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, http.StatusOK, hasil)
}
