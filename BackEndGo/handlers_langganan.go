package main

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"time"
)

// Sistem masa aktif langganan sekolah & endpoint monitoring untuk Host/Developer.

type langgananRow struct {
	KodeLisensi      string
	Paket            string
	StatusManual     string
	TanggalMulai     time.Time
	TanggalBerakhir  time.Time
	MasaTenggangHari int
	PengingatHari    int
	KontakHost       string
	Catatan          string
	Diperbarui       time.Time
}

type langgananView struct {
	KodeLisensi      string `json:"kode_lisensi"`
	Paket            string `json:"paket"`
	StatusManual     string `json:"status_manual"`
	StatusEfektif    string `json:"status_efektif"` // aktif | segera_berakhir | masa_tenggang | terkunci
	TanggalMulai     string `json:"tanggal_mulai"`
	TanggalBerakhir  string `json:"tanggal_berakhir"`
	SisaHari         int    `json:"sisa_hari"`
	LewatHari        int    `json:"lewat_hari"`
	MasaTenggangHari int    `json:"masa_tenggang_hari"`
	SisaTenggangHari int    `json:"sisa_tenggang_hari"`
	PengingatHari    int    `json:"pengingat_hari"`
	PengingatAktif   bool   `json:"pengingat_aktif"`
	Terkunci         bool   `json:"terkunci"`
	KontakHost       string `json:"kontak_host"`
	Catatan          string `json:"catatan"`
	Diperbarui       string `json:"diperbarui"`
}

type riwayatLanggananItem struct {
	ID              int64  `json:"id"`
	Aksi            string `json:"aksi"`
	Paket           string `json:"paket"`
	BerakhirSebelum string `json:"berakhir_sebelum"`
	BerakhirSesudah string `json:"berakhir_sesudah"`
	Catatan         string `json:"catatan"`
	Oleh            string `json:"oleh"`
	Waktu           string `json:"waktu"`
}

func (a *App) todayInSchoolTZ() time.Time {
	now := time.Now().In(a.loc)
	return time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, time.UTC)
}

func (a *App) ensureLanggananRow(ctx context.Context) error {
	_, err := a.db.ExecContext(ctx, `INSERT INTO langganan_status (
			id, kode_lisensi, paket, status, tanggal_mulai, tanggal_berakhir,
			masa_tenggang_hari, pengingat_hari, kontak_host, catatan
		) VALUES (
			1,
			'SCH-' || UPPER(SUBSTRING(MD5(CURRENT_DATE::text || COALESCE((SELECT nama_sekolah FROM identitas_sekolah ORDER BY id LIMIT 1), 'SD22')), 1, 8)),
			'Tahunan',
			'aktif',
			CURRENT_DATE,
			CURRENT_DATE + INTERVAL '365 days',
			7,
			30,
			COALESCE(NULLIF((SELECT noponsel FROM identitas_sekolah ORDER BY id LIMIT 1), ''), ''),
			'Aktivasi awal langganan tahunan'
		) ON CONFLICT (id) DO NOTHING`)
	return err
}

func (a *App) bacaLangganan(ctx context.Context) (langgananView, error) {
	if err := a.ensureLanggananRow(ctx); err != nil {
		return langgananView{}, err
	}
	var r langgananRow
	err := a.db.QueryRowContext(ctx, `SELECT
		COALESCE(kode_lisensi, ''),
		COALESCE(paket, 'Tahunan'),
		COALESCE(status, 'aktif'),
		tanggal_mulai,
		tanggal_berakhir,
		COALESCE(masa_tenggang_hari, 7),
		COALESCE(pengingat_hari, 30),
		COALESCE(kontak_host, ''),
		COALESCE(catatan, ''),
		diperbarui
		FROM langganan_status WHERE id = 1`).Scan(
		&r.KodeLisensi, &r.Paket, &r.StatusManual,
		&r.TanggalMulai, &r.TanggalBerakhir,
		&r.MasaTenggangHari, &r.PengingatHari,
		&r.KontakHost, &r.Catatan, &r.Diperbarui,
	)
	if err != nil {
		return langgananView{}, err
	}

	hariIni := a.todayInSchoolTZ()
	mulai := time.Date(r.TanggalMulai.Year(), r.TanggalMulai.Month(), r.TanggalMulai.Day(), 0, 0, 0, 0, time.UTC)
	berakhir := time.Date(r.TanggalBerakhir.Year(), r.TanggalBerakhir.Month(), r.TanggalBerakhir.Day(), 0, 0, 0, 0, time.UTC)

	sisaHari := int(berakhir.Sub(hariIni).Hours() / 24)
	lewatHari := 0
	if sisaHari < 0 {
		lewatHari = -sisaHari
	}
	tenggang := r.MasaTenggangHari
	if tenggang < 0 {
		tenggang = 0
	}
	sisaTenggang := tenggang - lewatHari
	if sisaTenggang < 0 {
		sisaTenggang = 0
	}

	efektif := "aktif"
	pengingat := false
	terkunci := false

	switch strings.ToLower(strings.TrimSpace(r.StatusManual)) {
	case "terkunci", "nonaktif":
		efektif = "terkunci"
		terkunci = true
		pengingat = true
	default:
		if sisaHari < 0 {
			if lewatHari <= tenggang {
				efektif = "masa_tenggang"
				pengingat = true
			} else {
				efektif = "terkunci"
				terkunci = true
				pengingat = true
			}
		} else if sisaHari <= r.PengingatHari {
			efektif = "segera_berakhir"
			pengingat = true
		}
	}

	return langgananView{
		KodeLisensi:      r.KodeLisensi,
		Paket:            r.Paket,
		StatusManual:     r.StatusManual,
		StatusEfektif:    efektif,
		TanggalMulai:     mulai.Format("2006-01-02"),
		TanggalBerakhir:  berakhir.Format("2006-01-02"),
		SisaHari:         sisaHari,
		LewatHari:        lewatHari,
		MasaTenggangHari: tenggang,
		SisaTenggangHari: sisaTenggang,
		PengingatHari:    r.PengingatHari,
		PengingatAktif:   pengingat,
		Terkunci:         terkunci,
		KontakHost:       r.KontakHost,
		Catatan:          r.Catatan,
		Diperbarui:       r.Diperbarui.In(a.loc).Format(time.RFC3339),
	}, nil
}

func (a *App) langgananTerkunci(ctx context.Context) bool {
	v, err := a.bacaLangganan(ctx)
	if err != nil {
		return false
	}
	return v.Terkunci
}

func (a *App) riwayatLangganan(ctx context.Context, limit int) ([]riwayatLanggananItem, error) {
	if limit <= 0 || limit > 100 {
		limit = 20
	}
	rows, err := a.db.QueryContext(ctx, `SELECT id, COALESCE(aksi,''), COALESCE(paket,''),
		COALESCE(berakhir_sebelum::text,''), COALESCE(berakhir_sesudah::text,''),
		COALESCE(catatan,''), COALESCE(oleh,''), waktu
		FROM riwayat_langganan ORDER BY id DESC LIMIT $1`, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	list := []riwayatLanggananItem{}
	for rows.Next() {
		var it riwayatLanggananItem
		var w time.Time
		if err := rows.Scan(&it.ID, &it.Aksi, &it.Paket, &it.BerakhirSebelum, &it.BerakhirSesudah, &it.Catatan, &it.Oleh, &w); err != nil {
			return nil, err
		}
		it.Waktu = w.In(a.loc).Format(time.RFC3339)
		list = append(list, it)
	}
	return list, rows.Err()
}

// GET /api/langganan — admin & guru melihat masa aktif langganan & riwayat.
func (a *App) langgananGet(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	info, err := a.bacaLangganan(ctx)
	if err != nil {
		serverError(w, err)
		return
	}
	riwayat, _ := a.riwayatLangganan(ctx, 20)
	if riwayat == nil {
		riwayat = []riwayatLanggananItem{}
	}
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, http.StatusOK, M{"status": "success", "data": info, "riwayat": riwayat})
}

// PUT /api/langganan/pengingat — admin hanya bisa mengubah ambang pengingat (hari sebelum kadaluarsa).
func (a *App) langgananPengingatUpdate(w http.ResponseWriter, r *http.Request) {
	var in struct {
		PengingatHari int `json:"pengingat_hari"`
	}
	if err := decodeJSON(r, &in); err != nil {
		fail(w, http.StatusBadRequest, "Permintaan tidak valid.")
		return
	}
	if in.PengingatHari < 1 || in.PengingatHari > 180 {
		fail(w, http.StatusUnprocessableEntity, "Pengingat harus antara 1 sampai 180 hari.")
		return
	}
	if err := a.ensureLanggananRow(r.Context()); err != nil {
		serverError(w, err)
		return
	}
	if _, err := a.db.ExecContext(r.Context(), `UPDATE langganan_status SET pengingat_hari = $1, diperbarui = NOW() WHERE id = 1`, in.PengingatHari); err != nil {
		serverError(w, err)
		return
	}
	a.catat(r, "ubah", "pengingat langganan", fmt.Sprintf("%d hari sebelum berakhir", in.PengingatHari))
	info, _ := a.bacaLangganan(r.Context())
	ok(w, "Pengaturan pengingat langganan disimpan", M{"data": info})
}

// GET /api/host/ringkasan — Host/Developer menarik status sekolah, statistik, dan status langganan.
func (a *App) hostRingkasan(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	info, err := a.bacaLangganan(ctx)
	if err != nil {
		serverError(w, err)
		return
	}
	riwayat, _ := a.riwayatLangganan(ctx, 20)
	if riwayat == nil {
		riwayat = []riwayatLanggananItem{}
	}

	var namaSekolah, email, noponsel, tahunAjaran, semester string
	_ = a.db.QueryRowContext(ctx, `SELECT COALESCE(nama_sekolah,''), COALESCE(email,''), COALESCE(noponsel,''), COALESCE(tahun_ajaran,''), COALESCE(semester,'')
		FROM identitas_sekolah ORDER BY id LIMIT 1`).Scan(&namaSekolah, &email, &noponsel, &tahunAjaran, &semester)

	var siswa, guru, kelas, mapel, error24 int
	_ = a.db.QueryRowContext(ctx, `SELECT (SELECT COUNT(*) FROM siswa), (SELECT COUNT(*) FROM guru), (SELECT COUNT(*) FROM kelas), (SELECT COUNT(*) FROM mapel)`).
		Scan(&siswa, &guru, &kelas, &mapel)
	_ = a.db.QueryRowContext(ctx, `SELECT COUNT(*) FROM catatan_error WHERE waktu > NOW() - INTERVAL '24 hours'`).Scan(&error24)

	dbOK := a.db.PingContext(ctx) == nil

	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, http.StatusOK, M{
		"status": "success",
		"sekolah": M{
			"nama_sekolah": namaSekolah,
			"email":        email,
			"noponsel":     noponsel,
			"tahun_ajaran": tahunAjaran,
			"semester":     semester,
		},
		"statistik": M{
			"siswa": siswa,
			"guru":  guru,
			"kelas": kelas,
			"mapel": mapel,
		},
		"sistem": M{
			"database_ok":  dbOK,
			"uptime_detik": int64(time.Since(waktuMulai).Seconds()),
			"error_24j":    error24,
			"zona":         a.loc.String(),
		},
		"langganan": info,
		"riwayat":   riwayat,
	})
}

// PUT /api/host/langganan — Host/Developer mengubah paket, tanggal berakhir, masa tenggang, kontak, atau kunci akses.
func (a *App) hostLanggananUpdate(w http.ResponseWriter, r *http.Request) {
	var in struct {
		KodeLisensi      *string `json:"kode_lisensi"`
		Paket            *string `json:"paket"`
		Status           *string `json:"status"`
		TanggalMulai     *string `json:"tanggal_mulai"`
		TanggalBerakhir  *string `json:"tanggal_berakhir"`
		MasaTenggangHari *int    `json:"masa_tenggang_hari"`
		PengingatHari    *int    `json:"pengingat_hari"`
		KontakHost       *string `json:"kontak_host"`
		Catatan          *string `json:"catatan"`
		Oleh             string  `json:"oleh"`
	}
	if err := decodeJSON(r, &in); err != nil {
		fail(w, http.StatusBadRequest, "Permintaan tidak valid.")
		return
	}
	ctx := r.Context()
	if err := a.ensureLanggananRow(ctx); err != nil {
		serverError(w, err)
		return
	}

	sebelum, err := a.bacaLangganan(ctx)
	if err != nil {
		serverError(w, err)
		return
	}

	kode := sebelum.KodeLisensi
	if in.KodeLisensi != nil && strings.TrimSpace(*in.KodeLisensi) != "" {
		kode = strings.TrimSpace(*in.KodeLisensi)
	}
	paket := sebelum.Paket
	if in.Paket != nil && strings.TrimSpace(*in.Paket) != "" {
		paket = strings.TrimSpace(*in.Paket)
	}
	status := sebelum.StatusManual
	if in.Status != nil {
		st := strings.ToLower(strings.TrimSpace(*in.Status))
		if st != "aktif" && st != "terkunci" && st != "nonaktif" {
			fail(w, http.StatusUnprocessableEntity, "Status harus aktif, terkunci, atau nonaktif.")
			return
		}
		status = st
	}
	mulai := sebelum.TanggalMulai
	if in.TanggalMulai != nil && strings.TrimSpace(*in.TanggalMulai) != "" {
		if _, perr := time.Parse("2006-01-02", strings.TrimSpace(*in.TanggalMulai)); perr != nil {
			fail(w, http.StatusUnprocessableEntity, "Tanggal mulai harus format YYYY-MM-DD.")
			return
		}
		mulai = strings.TrimSpace(*in.TanggalMulai)
	}
	berakhir := sebelum.TanggalBerakhir
	if in.TanggalBerakhir != nil && strings.TrimSpace(*in.TanggalBerakhir) != "" {
		if _, perr := time.Parse("2006-01-02", strings.TrimSpace(*in.TanggalBerakhir)); perr != nil {
			fail(w, http.StatusUnprocessableEntity, "Tanggal berakhir harus format YYYY-MM-DD.")
			return
		}
		berakhir = strings.TrimSpace(*in.TanggalBerakhir)
	}
	tenggang := sebelum.MasaTenggangHari
	if in.MasaTenggangHari != nil {
		if *in.MasaTenggangHari < 0 || *in.MasaTenggangHari > 90 {
			fail(w, http.StatusUnprocessableEntity, "Masa tenggang harus 0–90 hari.")
			return
		}
		tenggang = *in.MasaTenggangHari
	}
	pengingat := sebelum.PengingatHari
	if in.PengingatHari != nil {
		if *in.PengingatHari < 1 || *in.PengingatHari > 180 {
			fail(w, http.StatusUnprocessableEntity, "Pengingat harus 1–180 hari.")
			return
		}
		pengingat = *in.PengingatHari
	}
	kontak := sebelum.KontakHost
	if in.KontakHost != nil {
		kontak = strings.TrimSpace(*in.KontakHost)
	}
	catatan := sebelum.Catatan
	if in.Catatan != nil {
		catatan = strings.TrimSpace(*in.Catatan)
	}

	_, err = a.db.ExecContext(ctx, `UPDATE langganan_status SET
		kode_lisensi=$1, paket=$2, status=$3, tanggal_mulai=$4::date, tanggal_berakhir=$5::date,
		masa_tenggang_hari=$6, pengingat_hari=$7, kontak_host=$8, catatan=$9, diperbarui=NOW()
		WHERE id = 1`,
		kode, paket, status, mulai, berakhir, tenggang, pengingat, kontak, catatan)
	if err != nil {
		serverError(w, err)
		return
	}

	aksi := "ubah_pengaturan"
	if status != sebelum.StatusManual {
		if status == "aktif" {
			aksi = "buka_kunci"
		} else {
			aksi = "kunci_akses"
		}
	}
	oleh := strings.TrimSpace(in.Oleh)
	if oleh == "" {
		oleh = "Host / Developer"
	}
	_, _ = a.db.ExecContext(ctx, `INSERT INTO riwayat_langganan (aksi, paket, berakhir_sebelum, berakhir_sesudah, catatan, oleh)
		VALUES ($1, $2, $3::date, $4::date, $5, $6)`,
		aksi, paket, sebelum.TanggalBerakhir, berakhir, catatan, oleh)
	a.catatSebagai("host", oleh, r, aksi, "langganan", fmt.Sprintf("status=%s berakhir=%s", status, berakhir))

	sesudah, _ := a.bacaLangganan(ctx)
	ok(w, "Status langganan berhasil diperbarui", M{"data": sesudah})
}

// POST /api/host/langganan/perpanjang — Host/Developer memperpanjang masa aktif langganan (otomatis buka kunci).
func (a *App) hostLanggananPerpanjang(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Bulan           int    `json:"bulan"`
		Hari            int    `json:"hari"`
		TanggalBerakhir string `json:"tanggal_berakhir"`
		Paket           string `json:"paket"`
		Catatan         string `json:"catatan"`
		Oleh            string `json:"oleh"`
	}
	if err := decodeJSON(r, &in); err != nil {
		fail(w, http.StatusBadRequest, "Permintaan tidak valid.")
		return
	}
	ctx := r.Context()
	sebelum, err := a.bacaLangganan(ctx)
	if err != nil && !errors.Is(err, sql.ErrNoRows) {
		serverError(w, err)
		return
	}

	hariIni := a.todayInSchoolTZ()
	base := hariIni
	if oldEnd, perr := time.Parse("2006-01-02", sebelum.TanggalBerakhir); perr == nil && oldEnd.After(hariIni) {
		base = oldEnd
	}

	var akhirBaru time.Time
	if strings.TrimSpace(in.TanggalBerakhir) != "" {
		t, perr := time.Parse("2006-01-02", strings.TrimSpace(in.TanggalBerakhir))
		if perr != nil {
			fail(w, http.StatusUnprocessableEntity, "Tanggal berakhir harus format YYYY-MM-DD.")
			return
		}
		akhirBaru = t
	} else if in.Hari > 0 {
		akhirBaru = base.AddDate(0, 0, in.Hari)
	} else {
		bulan := in.Bulan
		if bulan <= 0 {
			bulan = 12
		}
		if bulan > 120 {
			fail(w, http.StatusUnprocessableEntity, "Durasi perpanjangan maksimal 120 bulan.")
			return
		}
		akhirBaru = base.AddDate(0, bulan, 0)
	}

	paket := strings.TrimSpace(in.Paket)
	if paket == "" {
		paket = sebelum.Paket
		if paket == "" {
			paket = "Tahunan"
		}
	}
	catatan := strings.TrimSpace(in.Catatan)
	if catatan == "" {
		catatan = fmt.Sprintf("Perpanjangan langganan hingga %s", akhirBaru.Format("2006-01-02"))
	}
	oleh := strings.TrimSpace(in.Oleh)
	if oleh == "" {
		oleh = "Host / Developer"
	}

	_, err = a.db.ExecContext(ctx, `UPDATE langganan_status SET
		paket = $1, status = 'aktif', tanggal_berakhir = $2::date, catatan = $3, diperbarui = NOW()
		WHERE id = 1`, paket, akhirBaru.Format("2006-01-02"), catatan)
	if err != nil {
		serverError(w, err)
		return
	}

	_, _ = a.db.ExecContext(ctx, `INSERT INTO riwayat_langganan (aksi, paket, berakhir_sebelum, berakhir_sesudah, catatan, oleh)
		VALUES ('perpanjang', $1, $2::date, $3::date, $4, $5)`,
		paket, sebelum.TanggalBerakhir, akhirBaru.Format("2006-01-02"), catatan, oleh)
	a.catatSebagai("host", oleh, r, "perpanjang", "langganan", fmt.Sprintf("%s -> %s", sebelum.TanggalBerakhir, akhirBaru.Format("2006-01-02")))

	sesudah, _ := a.bacaLangganan(ctx)
	ok(w, "Masa aktif langganan berhasil diperpanjang", M{"data": sesudah})
}
