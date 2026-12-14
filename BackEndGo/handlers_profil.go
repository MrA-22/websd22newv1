package main

import (
	"context"
	"database/sql"
	"errors"
	"net/http"
	"strconv"
	"strings"
	"time"
)

const folderFasilitas = "Fasilitas"

// ambilPengaturan membaca beberapa kunci sekaligus dari tabel pengaturan.
func (a *App) ambilPengaturan(ctx context.Context, keys ...string) (map[string]string, error) {
	out := map[string]string{}
	ph := make([]string, len(keys))
	args := make([]any, len(keys))
	for i, k := range keys {
		ph[i] = "$" + strconv.Itoa(i+1)
		args[i] = k
	}
	rows, err := a.db.QueryContext(ctx, `SELECT kunci, nilai FROM pengaturan WHERE kunci IN (`+strings.Join(ph, ",")+`)`, args...)
	if err != nil {
		return out, err
	}
	defer rows.Close()
	for rows.Next() {
		var k, v string
		if err := rows.Scan(&k, &v); err != nil {
			return out, err
		}
		out[k] = v
	}
	return out, rows.Err()
}

func (a *App) simpanPengaturan(ctx context.Context, kv map[string]string) error {
	tx, err := a.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	for k, v := range kv {
		if _, err := tx.ExecContext(ctx, `INSERT INTO pengaturan (kunci, nilai) VALUES ($1, $2) ON CONFLICT (kunci) DO UPDATE SET nilai = EXCLUDED.nilai`, k, v); err != nil {
			return err
		}
	}
	return tx.Commit()
}

// GET /api/profil — visi, misi, sejarah, prestasi, fasilitas (di-cache 5 menit).
func (a *App) profilGet(w http.ResponseWriter, r *http.Request) {
	data, err := a.cache.Remember("profil", 5*time.Minute, func() (any, error) {
		teks, err := a.ambilPengaturan(r.Context(), "profil_visi", "profil_misi", "profil_sejarah")
		if err != nil {
			return nil, err
		}
		prestasi := []M{}
		prow, err := a.db.QueryContext(r.Context(), `SELECT id, judul, COALESCE(tingkat,''), COALESCE(tahun,''), COALESCE(peraih,''), COALESCE(deskripsi,'')
			FROM prestasi ORDER BY tahun DESC NULLS LAST, id DESC`)
		if err != nil {
			return nil, err
		}
		defer prow.Close()
		for prow.Next() {
			var id int64
			var judul, tingkat, tahun, peraih, desk string
			if err := prow.Scan(&id, &judul, &tingkat, &tahun, &peraih, &desk); err != nil {
				return nil, err
			}
			prestasi = append(prestasi, M{"id": id, "judul": judul, "tingkat": tingkat, "tahun": tahun, "peraih": peraih, "deskripsi": desk})
		}
		if err := prow.Err(); err != nil {
			return nil, err
		}

		fasilitas := []M{}
		frow, err := a.db.QueryContext(r.Context(), `SELECT id, nama, COALESCE(deskripsi,''), COALESCE(foto,'') FROM fasilitas ORDER BY id`)
		if err != nil {
			return nil, err
		}
		defer frow.Close()
		for frow.Next() {
			var id int64
			var nama, desk, foto string
			if err := frow.Scan(&id, &nama, &desk, &foto); err != nil {
				return nil, err
			}
			fasilitas = append(fasilitas, M{"id": id, "nama": nama, "deskripsi": desk, "foto_url": a.mediaURL(folderFasilitas, foto)})
		}
		return M{"visi": teks["profil_visi"], "misi": teks["profil_misi"], "sejarah": teks["profil_sejarah"], "prestasi": prestasi, "fasilitas": fasilitas}, frow.Err()
	})
	if err != nil {
		serverError(w, err)
		return
	}
	writeRaw(w, http.StatusOK, data)
}

// POST /api/profil/teks — admin.
func (a *App) profilTeksSimpan(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Visi    string `json:"visi"`
		Misi    string `json:"misi"`
		Sejarah string `json:"sejarah"`
	}
	if err := decodeJSON(r, &in); err != nil {
		fail(w, http.StatusBadRequest, "Permintaan tidak valid.")
		return
	}
	v := newValidator()
	v.max("visi", "Visi", in.Visi, 2000)
	v.max("misi", "Misi", in.Misi, 5000)
	v.max("sejarah", "Sejarah", in.Sejarah, 10000)
	if v.bad() {
		v.respond(w)
		return
	}
	if err := a.simpanPengaturan(r.Context(), map[string]string{
		"profil_visi": strings.TrimSpace(in.Visi), "profil_misi": strings.TrimSpace(in.Misi), "profil_sejarah": strings.TrimSpace(in.Sejarah),
	}); err != nil {
		serverError(w, err)
		return
	}
	a.cache.Flush("profil")
	a.catat(r, "ubah", "profil sekolah", "visi, misi, sejarah")
	ok(w, "Profil sekolah disimpan", nil)
}

// ---------------- prestasi ----------------

type prestasiIn struct {
	Judul     string `json:"judul"`
	Tingkat   string `json:"tingkat"`
	Tahun     string `json:"tahun"`
	Peraih    string `json:"peraih"`
	Deskripsi string `json:"deskripsi"`
}

func validatePrestasi(in *prestasiIn) *validator {
	v := newValidator()
	in.Judul = v.required("judul", "Judul prestasi", in.Judul)
	v.max("judul", "Judul prestasi", in.Judul, 200)
	v.max("tingkat", "Tingkat", in.Tingkat, 50)
	v.max("tahun", "Tahun", in.Tahun, 9)
	v.max("peraih", "Peraih", in.Peraih, 150)
	v.max("deskripsi", "Deskripsi", in.Deskripsi, 1000)
	return v
}

func (a *App) prestasiStore(w http.ResponseWriter, r *http.Request) {
	var in prestasiIn
	if err := decodeJSON(r, &in); err != nil {
		fail(w, http.StatusBadRequest, "Permintaan tidak valid.")
		return
	}
	if v := validatePrestasi(&in); v.bad() {
		v.respond(w)
		return
	}
	var id int64
	if err := a.db.QueryRowContext(r.Context(), `INSERT INTO prestasi (judul, tingkat, tahun, peraih, deskripsi) VALUES ($1,$2,$3,$4,$5) RETURNING id`,
		in.Judul, nullIfEmpty(in.Tingkat), nullIfEmpty(in.Tahun), nullIfEmpty(in.Peraih), nullIfEmpty(in.Deskripsi)).Scan(&id); err != nil {
		serverError(w, err)
		return
	}
	a.cache.Flush("profil")
	a.catat(r, "tambah", "prestasi", in.Judul)
	created(w, "Prestasi ditambahkan", M{"data": M{"id": id}})
}

func (a *App) prestasiUpdate(w http.ResponseWriter, r *http.Request) {
	id, valid := pathID(r)
	if !valid {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	var in prestasiIn
	if err := decodeJSON(r, &in); err != nil {
		fail(w, http.StatusBadRequest, "Permintaan tidak valid.")
		return
	}
	if v := validatePrestasi(&in); v.bad() {
		v.respond(w)
		return
	}
	res, err := a.db.ExecContext(r.Context(), `UPDATE prestasi SET judul=$1, tingkat=$2, tahun=$3, peraih=$4, deskripsi=$5 WHERE id=$6`,
		in.Judul, nullIfEmpty(in.Tingkat), nullIfEmpty(in.Tahun), nullIfEmpty(in.Peraih), nullIfEmpty(in.Deskripsi), id)
	if err != nil {
		serverError(w, err)
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	a.cache.Flush("profil")
	a.catat(r, "ubah", "prestasi", in.Judul)
	ok(w, "Prestasi diperbarui", nil)
}

func (a *App) prestasiDelete(w http.ResponseWriter, r *http.Request) {
	id, valid := pathID(r)
	if !valid {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	res, err := a.db.ExecContext(r.Context(), `DELETE FROM prestasi WHERE id = $1`, id)
	if err != nil {
		serverError(w, err)
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	a.cache.Flush("profil")
	a.catat(r, "hapus", "prestasi", "id "+strconv.FormatInt(id, 10))
	ok(w, "Prestasi dihapus", nil)
}

// ---------------- fasilitas (multipart: nama, deskripsi, foto) ----------------

func (a *App) fasilitasForm(w http.ResponseWriter, r *http.Request) (nama, desk string, v *validator, okForm bool) {
	r.Body = http.MaxBytesReader(w, r.Body, 14<<20)
	if err := r.ParseMultipartForm(14 << 20); err != nil {
		fail(w, http.StatusBadRequest, "Form tidak valid atau file terlalu besar.")
		return "", "", nil, false
	}
	v = newValidator()
	nama = v.required("nama", "Nama fasilitas", r.FormValue("nama"))
	desk = strings.TrimSpace(r.FormValue("deskripsi"))
	v.max("nama", "Nama fasilitas", nama, 150)
	v.max("deskripsi", "Deskripsi", desk, 1000)
	if v.bad() {
		v.respond(w)
		return "", "", v, false
	}
	return nama, desk, v, true
}

func (a *App) fasilitasStore(w http.ResponseWriter, r *http.Request) {
	nama, desk, v, good := a.fasilitasForm(w, r)
	if !good {
		return
	}
	foto, _, err := a.imageFromForm(r, "foto", folderFasilitas, 1200, 80)
	if err != nil {
		v.add("foto", err.Error())
		v.respond(w)
		return
	}
	var id int64
	if err := a.db.QueryRowContext(r.Context(), `INSERT INTO fasilitas (nama, deskripsi, foto) VALUES ($1,$2,$3) RETURNING id`,
		nama, nullIfEmpty(desk), nullIfEmpty(foto)).Scan(&id); err != nil {
		serverError(w, err)
		return
	}
	a.cache.Flush("profil")
	a.catat(r, "tambah", "fasilitas", nama)
	created(w, "Fasilitas ditambahkan", M{"data": M{"id": id}})
}

func (a *App) fasilitasUpdate(w http.ResponseWriter, r *http.Request) {
	id, valid := pathID(r)
	if !valid {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	var old string
	err := a.db.QueryRowContext(r.Context(), `SELECT COALESCE(foto,'') FROM fasilitas WHERE id = $1`, id).Scan(&old)
	if errors.Is(err, sql.ErrNoRows) {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	if err != nil {
		serverError(w, err)
		return
	}
	nama, desk, v, good := a.fasilitasForm(w, r)
	if !good {
		return
	}
	foto, uploaded, err := a.imageFromForm(r, "foto", folderFasilitas, 1200, 80)
	if err != nil {
		v.add("foto", err.Error())
		v.respond(w)
		return
	}
	if !uploaded {
		foto = old
	}
	if _, err := a.db.ExecContext(r.Context(), `UPDATE fasilitas SET nama=$1, deskripsi=$2, foto=$3 WHERE id=$4`, nama, nullIfEmpty(desk), nullIfEmpty(foto), id); err != nil {
		serverError(w, err)
		return
	}
	if uploaded {
		a.deleteImage(folderFasilitas, old)
	}
	a.cache.Flush("profil")
	a.catat(r, "ubah", "fasilitas", nama)
	ok(w, "Fasilitas diperbarui", nil)
}

func (a *App) fasilitasDelete(w http.ResponseWriter, r *http.Request) {
	id, valid := pathID(r)
	if !valid {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	var foto string
	err := a.db.QueryRowContext(r.Context(), `DELETE FROM fasilitas WHERE id = $1 RETURNING COALESCE(foto,'')`, id).Scan(&foto)
	if errors.Is(err, sql.ErrNoRows) {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	if err != nil {
		serverError(w, err)
		return
	}
	a.deleteImage(folderFasilitas, foto)
	a.cache.Flush("profil")
	a.catat(r, "hapus", "fasilitas", "id "+strconv.FormatInt(id, 10))
	ok(w, "Fasilitas dihapus", nil)
}
