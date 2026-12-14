package main

import (
	"net/http"
	"strconv"
	"strings"
	"time"
)

// Kalender kegiatan sekolah. Publik membaca; admin menambah/mengubah/menghapus.

var jenisKegiatan = map[string]bool{"kegiatan": true, "ujian": true, "libur": true, "rapat": true}

type kegiatanIn struct {
	Judul     string `json:"judul"`
	Deskripsi string `json:"deskripsi"`
	Jenis     string `json:"jenis"`
	Mulai     string `json:"mulai"`
	Selesai   string `json:"selesai"`
	Lokasi    string `json:"lokasi"`
}

func validateKegiatan(in *kegiatanIn) *validator {
	v := newValidator()
	in.Judul = v.required("judul", "Judul", stripTags(in.Judul))
	v.max("judul", "Judul", in.Judul, 150)
	in.Deskripsi = stripTags(in.Deskripsi)
	v.max("deskripsi", "Deskripsi", in.Deskripsi, 1000)
	in.Lokasi = stripTags(in.Lokasi)
	v.max("lokasi", "Lokasi", in.Lokasi, 100)

	in.Jenis = strings.ToLower(strings.TrimSpace(in.Jenis))
	if in.Jenis == "" {
		in.Jenis = "kegiatan"
	}
	if !jenisKegiatan[in.Jenis] {
		v.add("jenis", "Jenis kegiatan tidak valid.")
	}

	in.Mulai = v.required("mulai", "Tanggal mulai", in.Mulai)
	v.date("mulai", "Tanggal mulai", in.Mulai)
	in.Selesai = strings.TrimSpace(in.Selesai)
	v.date("selesai", "Tanggal selesai", in.Selesai)
	if !v.bad() && in.Selesai != "" && in.Selesai < in.Mulai {
		v.add("selesai", "Tanggal selesai tidak boleh sebelum tanggal mulai.")
	}
	if in.Selesai == in.Mulai {
		in.Selesai = ""
	}
	return v
}

// GET /api/kegiatan?bulan=2026-12  atau  ?mendatang=5 — publik.
func (a *App) kegiatanList(w http.ResponseWriter, r *http.Request) {
	const kolom = `SELECT id, judul, COALESCE(deskripsi,''), jenis, to_char(mulai,'YYYY-MM-DD'),
		COALESCE(to_char(selesai,'YYYY-MM-DD'),''), COALESCE(lokasi,'') FROM kegiatan `

	var q string
	var args []any
	if n := queryInt(r, "mendatang"); n > 0 {
		if n > 20 {
			n = 20
		}
		q = kolom + `WHERE COALESCE(selesai, mulai) >= $1::date ORDER BY mulai, id LIMIT ` + strconv.FormatInt(n, 10)
		args = []any{a.hariIni()}
	} else {
		bulan := strings.TrimSpace(r.URL.Query().Get("bulan"))
		var awal time.Time
		if bulan == "" {
			now := time.Now().In(a.loc)
			awal = time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, time.UTC)
		} else {
			t, err := time.Parse("2006-01", bulan)
			if err != nil {
				fail(w, http.StatusUnprocessableEntity, "Bulan tidak valid (format YYYY-MM).")
				return
			}
			awal = t
		}
		akhir := awal.AddDate(0, 1, 0)
		q = kolom + `WHERE mulai < $2::date AND COALESCE(selesai, mulai) >= $1::date ORDER BY mulai, id`
		args = []any{awal.Format("2006-01-02"), akhir.Format("2006-01-02")}
	}

	rows, err := a.db.QueryContext(r.Context(), q, args...)
	if err != nil {
		serverError(w, err)
		return
	}
	defer rows.Close()

	out := []M{}
	for rows.Next() {
		var id int64
		var judul, desk, jenis, mulai, selesai, lokasi string
		if err := rows.Scan(&id, &judul, &desk, &jenis, &mulai, &selesai, &lokasi); err != nil {
			serverError(w, err)
			return
		}
		out = append(out, M{"id": id, "judul": judul, "deskripsi": desk, "jenis": jenis, "mulai": mulai,
			"selesai": nullIfEmpty(selesai), "lokasi": lokasi})
	}
	if err := rows.Err(); err != nil {
		serverError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, out)
}

func (a *App) kegiatanStore(w http.ResponseWriter, r *http.Request) {
	var in kegiatanIn
	if err := decodeJSON(r, &in); err != nil {
		fail(w, http.StatusBadRequest, "Permintaan tidak valid.")
		return
	}
	if v := validateKegiatan(&in); v.bad() {
		v.respond(w)
		return
	}
	var id int64
	err := a.db.QueryRowContext(r.Context(), `INSERT INTO kegiatan (judul, deskripsi, jenis, mulai, selesai, lokasi)
		VALUES ($1,$2,$3,$4::date,$5::date,$6) RETURNING id`,
		in.Judul, nullIfEmpty(in.Deskripsi), in.Jenis, in.Mulai, nullIfEmpty(in.Selesai), nullIfEmpty(in.Lokasi)).Scan(&id)
	if err != nil {
		serverError(w, err)
		return
	}
	a.catat(r, "tambah", "kegiatan", in.Judul)
	created(w, "Kegiatan berhasil ditambahkan", M{"data": M{"id": id}})
}

func (a *App) kegiatanUpdate(w http.ResponseWriter, r *http.Request) {
	id, valid := pathID(r)
	if !valid {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	var in kegiatanIn
	if err := decodeJSON(r, &in); err != nil {
		fail(w, http.StatusBadRequest, "Permintaan tidak valid.")
		return
	}
	if v := validateKegiatan(&in); v.bad() {
		v.respond(w)
		return
	}
	res, err := a.db.ExecContext(r.Context(), `UPDATE kegiatan SET judul=$1, deskripsi=$2, jenis=$3, mulai=$4::date, selesai=$5::date, lokasi=$6 WHERE id=$7`,
		in.Judul, nullIfEmpty(in.Deskripsi), in.Jenis, in.Mulai, nullIfEmpty(in.Selesai), nullIfEmpty(in.Lokasi), id)
	if err != nil {
		serverError(w, err)
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	a.catat(r, "ubah", "kegiatan", in.Judul)
	ok(w, "Kegiatan berhasil diperbarui", nil)
}

func (a *App) kegiatanDelete(w http.ResponseWriter, r *http.Request) {
	id, valid := pathID(r)
	if !valid {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	res, err := a.db.ExecContext(r.Context(), `DELETE FROM kegiatan WHERE id = $1`, id)
	if err != nil {
		serverError(w, err)
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	a.catat(r, "hapus", "kegiatan", "id "+strconv.FormatInt(id, 10))
	ok(w, "Kegiatan berhasil dihapus", nil)
}
