package main

import (
	"archive/zip"
	"bytes"
	"context"
	"database/sql"
	"encoding/csv"
	"errors"
	"fmt"
	"net/http"
	"regexp"
	"strconv"
	"strings"
	"time"
)

// Cadangan data: satu berkas ZIP berisi satu CSV per tabel (bisa dibuka di Excel/Google Sheets).
// Tidak memuat sandi/hash/token maupun isi berkas PPDB (akta, KK, dll.).

// Daftar tabel yang dicadangkan (daftar putih; nama tabel yang tidak ada dilewati).
var tabelCadangan = []string{
	"identitas_sekolah", "kelas", "siswa", "guru", "mapel", "jadwal",
	"rekap_nilai", "arsip_nilai", "absensi_harian", "catatan_wali",
	"pengumuman", "kegiatan", "prestasi", "fasilitas", "album", "album_foto",
	"ppdb_pendaftar", "artikel", "pengaturan",
}

var kolomRahasia = regexp.MustCompile(`(?i)(sandi|password|passwd|hash|token|secret)`)

var errTabelTidakAda = errors.New("tabel tidak ada")

// celCSV mengubah nilai hasil Scan menjadi teks CSV. Teks yang diawali = + - @ diberi apostrof agar tidak dibaca sebagai rumus.
func celCSV(v any) string {
	switch x := v.(type) {
	case nil:
		return ""
	case string:
		if x != "" && strings.ContainsRune("=+-@", rune(x[0])) {
			return "'" + x
		}
		return x
	case []byte:
		return "(data biner)"
	case time.Time:
		if x.Hour() == 0 && x.Minute() == 0 && x.Second() == 0 && x.Nanosecond() == 0 {
			return x.Format("2006-01-02")
		}
		return x.Format("2006-01-02 15:04:05")
	default:
		return fmt.Sprint(x)
	}
}

// tulisCSV menulis satu berkas CSV ke dalam zip. next mengembalikan satu baris per panggilan, (nil,false) bila habis.
// Kolom yang namanya cocok kolomRahasia dibuang. Mengembalikan jumlah baris data.
func tulisCSV(zw *zip.Writer, nama string, kolom []string, next func() ([]any, bool, error)) (int, error) {
	keep := make([]int, 0, len(kolom))
	head := make([]string, 0, len(kolom))
	for i, c := range kolom {
		if !kolomRahasia.MatchString(c) {
			keep = append(keep, i)
			head = append(head, c)
		}
	}
	fw, err := zw.Create(nama)
	if err != nil {
		return 0, err
	}
	if _, err := fw.Write([]byte("\xEF\xBB\xBF")); err != nil { // BOM agar Excel membaca UTF-8
		return 0, err
	}
	w := csv.NewWriter(fw)
	w.Comma = ';' // Excel berpengaturan Indonesia memakai titik koma
	if err := w.Write(head); err != nil {
		return 0, err
	}
	n := 0
	for {
		vals, more, err := next()
		if err != nil {
			return n, err
		}
		if !more {
			break
		}
		rec := make([]string, 0, len(keep))
		for _, i := range keep {
			rec = append(rec, celCSV(vals[i]))
		}
		if err := w.Write(rec); err != nil {
			return n, err
		}
		n++
	}
	w.Flush()
	return n, w.Error()
}

func (a *App) tabelAda(ctx context.Context, t string) (bool, error) {
	var ada bool
	err := a.db.QueryRowContext(ctx, `SELECT to_regclass('public.' || $1) IS NOT NULL`, t).Scan(&ada)
	return ada, err
}

func (a *App) tulisTabel(ctx context.Context, zw *zip.Writer, t string) (int, error) {
	ada, err := a.tabelAda(ctx, t)
	if err != nil {
		return 0, err
	}
	if !ada {
		return 0, errTabelTidakAda
	}
	rows, err := a.db.QueryContext(ctx, "SELECT * FROM "+t) // t berasal dari daftar putih
	if err != nil {
		return 0, err
	}
	defer rows.Close()
	kolom, err := rows.Columns()
	if err != nil {
		return 0, err
	}
	vals := make([]any, len(kolom))
	ptrs := make([]any, len(kolom))
	for i := range vals {
		ptrs[i] = &vals[i]
	}
	return tulisCSV(zw, t+".csv", kolom, func() ([]any, bool, error) {
		if !rows.Next() {
			return nil, false, rows.Err()
		}
		if err := rows.Scan(ptrs...); err != nil {
			return nil, false, err
		}
		return vals, true, nil
	})
}

// GET /api/cadangan/unduh — admin.
func (a *App) cadanganUnduh(w http.ResponseWriter, r *http.Request) {
	sekarang := time.Now().In(a.loc)
	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)

	var ringkas []string
	total := 0
	for _, t := range tabelCadangan {
		n, err := a.tulisTabel(r.Context(), zw, t)
		if errors.Is(err, errTabelTidakAda) {
			continue
		}
		if err != nil {
			serverError(w, fmt.Errorf("cadangan tabel %s: %w", t, err))
			return
		}
		total += n
		ringkas = append(ringkas, fmt.Sprintf("%-20s %d baris", t+".csv", n))
	}

	if fw, err := zw.Create("BACA-SAYA.txt"); err == nil {
		fmt.Fprintf(fw, "Cadangan data sekolah\r\nDibuat: %s\r\n\r\n", sekarang.Format("02-01-2006 15:04 MST"))
		fmt.Fprint(fw, "Setiap tabel disimpan sebagai berkas CSV (pemisah titik koma, UTF-8). Buka di Excel atau Google Sheets.\r\n")
		fmt.Fprint(fw, "TIDAK termasuk: sandi dan hash, token, serta berkas PPDB (akta, KK, pas foto), karena bersifat rahasia.\r\n")
		fmt.Fprint(fw, "Foto dan gambar tidak ikut; hanya nama berkasnya.\r\n\r\nIsi:\r\n")
		for _, l := range ringkas {
			fmt.Fprintf(fw, "  %s\r\n", l)
		}
	}
	if err := zw.Close(); err != nil {
		serverError(w, err)
		return
	}

	_ = a.setPengaturan(r.Context(), "cadangan_terakhir", sekarang.Format(time.RFC3339))
	a.catat(r, "unduh", "cadangan", fmt.Sprintf("%d tabel, %d baris, %d KB", len(ringkas), total, buf.Len()/1024))

	h := w.Header()
	h.Set("Content-Type", "application/zip")
	h.Set("Content-Disposition", `attachment; filename="cadangan-sd22-`+sekarang.Format("2006-01-02")+`.zip"`)
	h.Set("Cache-Control", "private, no-store")
	h.Set("X-Content-Type-Options", "nosniff")
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(buf.Bytes())
}

// hariPengingatCadangan membaca pengaturan pengingat (hari); 0 = mati. Bawaan 7.
func (a *App) pengingatCadangan(ctx context.Context) (hari int, terakhir *time.Time, err error) {
	p, err := a.ambilPengaturan(ctx, "cadangan_terakhir", "cadangan_pengingat")
	if err != nil {
		return 7, nil, err
	}
	hari = 7
	if v, convErr := strconv.Atoi(p["cadangan_pengingat"]); convErr == nil && v >= 0 && v <= 90 {
		hari = v
	}
	if t, parseErr := time.Parse(time.RFC3339, p["cadangan_terakhir"]); parseErr == nil {
		terakhir = &t
	}
	return hari, terakhir, nil
}

// GET /api/cadangan/status — admin.
func (a *App) cadanganStatus(w http.ResponseWriter, r *http.Request) {
	hari, terakhir, err := a.pengingatCadangan(r.Context())
	if err != nil && !errors.Is(err, sql.ErrNoRows) {
		serverError(w, err)
		return
	}
	out := M{"pengingat_hari": hari, "terakhir": nil, "hari_lalu": nil, "perlu_cadangan": hari > 0}
	if terakhir != nil {
		lalu := int(time.Since(*terakhir).Hours() / 24)
		out["terakhir"] = terakhir.Format(time.RFC3339)
		out["hari_lalu"] = lalu
		out["perlu_cadangan"] = hari > 0 && lalu >= hari
	}
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, http.StatusOK, out)
}

// POST /api/cadangan/pengaturan — {"pengingat_hari": 0..90}
func (a *App) cadanganPengaturan(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Hari int `json:"pengingat_hari"`
	}
	if err := decodeJSON(r, &in); err != nil || in.Hari < 0 || in.Hari > 90 {
		fail(w, http.StatusUnprocessableEntity, "Pengingat harus antara 0 (mati) dan 90 hari.")
		return
	}
	if err := a.setPengaturan(r.Context(), "cadangan_pengingat", strconv.Itoa(in.Hari)); err != nil {
		serverError(w, err)
		return
	}
	a.catat(r, "ubah", "cadangan", "pengingat "+strconv.Itoa(in.Hari)+" hari")
	ok(w, "Pengaturan pengingat disimpan", nil)
}
