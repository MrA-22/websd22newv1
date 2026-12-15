package main

import (
	"net/http"
	"strconv"
	"strings"
	"time"
)

var kategoriKegiatan = map[string]bool{"kegiatan": true, "libur": true, "ujian": true, "rapat": true}

type kegiatanIn struct {
	Judul     string `json:"judul"`
	Deskripsi string `json:"deskripsi"`
	Lokasi    string `json:"lokasi"`
	Kategori  string `json:"kategori"`
	Jenis     string `json:"jenis"`
	Mulai     string `json:"tanggal_mulai"`
	Selesai   string `json:"tanggal_selesai"`
}

func validateKegiatan(in *kegiatanIn) *validator {
	v := newValidator()
	in.Judul = v.required("judul", "Judul", in.Judul)
	in.Mulai = v.required("tanggal_mulai", "Tanggal mulai", in.Mulai)
	v.max("judul", "Judul", in.Judul, 200)
	v.max("deskripsi", "Deskripsi", in.Deskripsi, 2000)
	v.max("lokasi", "Lokasi", in.Lokasi, 200)
	v.date("tanggal_mulai", "Tanggal mulai", in.Mulai)
	in.Selesai = strings.TrimSpace(in.Selesai)
	v.date("tanggal_selesai", "Tanggal selesai", in.Selesai)
	if in.Selesai != "" && in.Mulai != "" && in.Selesai < in.Mulai {
		v.add("tanggal_selesai", "Tanggal selesai tidak boleh sebelum tanggal mulai.")
	}
	in.Kategori = strings.ToLower(strings.TrimSpace(in.Kategori))
	if in.Kategori == "" {
		in.Kategori = "kegiatan"
	}
	if !kategoriKegiatan[in.Kategori] {
		v.add("kategori", "Kategori tidak valid.")
	}
	return v
}

// GET /api/kegiatan — publik: kegiatan ±1 tahun. Admin (?semua=1): seluruh data.
func (a *App) kegiatanList(w http.ResponseWriter, r *http.Request) {
	where := ` WHERE COALESCE(selesai, mulai) >= CURRENT_DATE - 31 AND mulai <= CURRENT_DATE + 400`
	if c := a.optionalClaims(r); c != nil && c.Role == "admin" && r.URL.Query().Get("semua") != "" {
		where = ""
	}
	rows, err := a.db.QueryContext(r.Context(), `SELECT id, judul, COALESCE(deskripsi,''), COALESCE(mulai::text,''), COALESCE(selesai::text,''),
		COALESCE(lokasi,''), COALESCE(kategori,'kegiatan'), COALESCE(jenis,'') FROM kegiatan`+where+` ORDER BY mulai NULLS LAST, id LIMIT 1000`)
	if err != nil {
		serverError(w, err)
		return
	}
	defer rows.Close()
	out := []M{}
	for rows.Next() {
		var id int64
		var judul, desk, mulai, selesai, lokasi, kat, jenis string
		if err := rows.Scan(&id, &judul, &desk, &mulai, &selesai, &lokasi, &kat, &jenis); err != nil {
			serverError(w, err)
			return
		}
		tglMulai := mulai
		if len(tglMulai) >= 10 {
			tglMulai = tglMulai[:10]
		}
		out = append(out, M{
			"id":              id,
			"judul":           judul,
			"deskripsi":       desk,
			"tanggal_mulai":   tglMulai,
			"tanggal_selesai": nullIfEmpty(selesai),
			"lokasi":          lokasi,
			"kategori":        kat,
			"jenis":           jenis,
		})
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
	jenis := strings.TrimSpace(in.Jenis)
	if jenis == "" {
		jenis = in.Kategori
	}
	var id int64
	err := a.db.QueryRowContext(r.Context(), `INSERT INTO kegiatan (judul, deskripsi, lokasi, kategori, jenis, mulai, selesai)
		VALUES ($1,$2,$3,$4,$5,$6::date,$7::date) RETURNING id`,
		in.Judul, nullIfEmpty(in.Deskripsi), nullIfEmpty(in.Lokasi), in.Kategori, jenis, in.Mulai, nullIfEmpty(in.Selesai)).Scan(&id)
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
	jenis := strings.TrimSpace(in.Jenis)
	if jenis == "" {
		jenis = in.Kategori
	}
	res, err := a.db.ExecContext(r.Context(), `UPDATE kegiatan SET judul=$1, deskripsi=$2, lokasi=$3, kategori=$4, jenis=$5, mulai=$6::date, selesai=$7::date WHERE id=$8`,
		in.Judul, nullIfEmpty(in.Deskripsi), nullIfEmpty(in.Lokasi), in.Kategori, jenis, in.Mulai, nullIfEmpty(in.Selesai), id)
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

var _ = time.Now