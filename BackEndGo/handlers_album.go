package main

import (
	"database/sql"
	"errors"
	"net/http"
	"strconv"
	"strings"
)

const folderAlbum = "Album"

// GET /api/album — daftar album + sampul + jumlah foto.
func (a *App) albumList(w http.ResponseWriter, r *http.Request) {
	rows, err := a.db.QueryContext(r.Context(), `SELECT a.id, a.judul, COALESCE(a.deskripsi,''), COALESCE(a.tanggal::text,''),
		COALESCE(a.sampul, (SELECT f.file FROM album_foto f WHERE f.id_album = a.id ORDER BY f.id LIMIT 1), ''),
		(SELECT COUNT(*) FROM album_foto f WHERE f.id_album = a.id)
		FROM album a ORDER BY a.tanggal DESC NULLS LAST, a.id DESC`)
	if err != nil {
		serverError(w, err)
		return
	}
	defer rows.Close()
	out := []M{}
	for rows.Next() {
		var id int64
		var judul, desk, tgl, sampul string
		var jml int
		if err := rows.Scan(&id, &judul, &desk, &tgl, &sampul, &jml); err != nil {
			serverError(w, err)
			return
		}
		out = append(out, M{"id": id, "judul": judul, "deskripsi": desk, "tanggal": nullIfEmpty(tgl), "sampul_url": a.mediaURL(folderAlbum, sampul), "jumlah_foto": jml})
	}
	if err := rows.Err(); err != nil {
		serverError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, out)
}

// GET /api/album/{id}
func (a *App) albumShow(w http.ResponseWriter, r *http.Request) {
	id, valid := pathID(r)
	if !valid {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	var judul, desk, tgl, sampul string
	err := a.db.QueryRowContext(r.Context(), `SELECT judul, COALESCE(deskripsi,''), COALESCE(tanggal::text,''), COALESCE(sampul,'') FROM album WHERE id = $1`, id).
		Scan(&judul, &desk, &tgl, &sampul)
	if errors.Is(err, sql.ErrNoRows) {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	if err != nil {
		serverError(w, err)
		return
	}
	rows, err := a.db.QueryContext(r.Context(), `SELECT id, file, COALESCE(keterangan,'') FROM album_foto WHERE id_album = $1 ORDER BY id`, id)
	if err != nil {
		serverError(w, err)
		return
	}
	defer rows.Close()
	foto := []M{}
	for rows.Next() {
		var fid int64
		var file, ket string
		if err := rows.Scan(&fid, &file, &ket); err != nil {
			serverError(w, err)
			return
		}
		foto = append(foto, M{"id": fid, "url": a.mediaURL(folderAlbum, file), "file": file, "keterangan": ket, "sampul": file == sampul})
	}
	if err := rows.Err(); err != nil {
		serverError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, M{"id": id, "judul": judul, "deskripsi": desk, "tanggal": nullIfEmpty(tgl), "foto": foto})
}

type albumIn struct {
	Judul     string `json:"judul"`
	Deskripsi string `json:"deskripsi"`
	Tanggal   string `json:"tanggal"`
}

func validateAlbum(in *albumIn) *validator {
	v := newValidator()
	in.Judul = v.required("judul", "Judul album", in.Judul)
	v.max("judul", "Judul album", in.Judul, 200)
	v.max("deskripsi", "Deskripsi", in.Deskripsi, 1000)
	in.Tanggal = strings.TrimSpace(in.Tanggal)
	v.date("tanggal", "Tanggal", in.Tanggal)
	return v
}

func (a *App) albumStore(w http.ResponseWriter, r *http.Request) {
	var in albumIn
	if err := decodeJSON(r, &in); err != nil {
		fail(w, http.StatusBadRequest, "Permintaan tidak valid.")
		return
	}
	if v := validateAlbum(&in); v.bad() {
		v.respond(w)
		return
	}
	var id int64
	err := a.db.QueryRowContext(r.Context(), `INSERT INTO album (judul, deskripsi, tanggal) VALUES ($1,$2,COALESCE($3::date, CURRENT_DATE)) RETURNING id`,
		in.Judul, nullIfEmpty(in.Deskripsi), nullIfEmpty(in.Tanggal)).Scan(&id)
	if err != nil {
		serverError(w, err)
		return
	}
	a.catat(r, "tambah", "album", in.Judul)
	created(w, "Album berhasil dibuat", M{"data": M{"id": id}})
}

func (a *App) albumUpdate(w http.ResponseWriter, r *http.Request) {
	id, valid := pathID(r)
	if !valid {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	var in albumIn
	if err := decodeJSON(r, &in); err != nil {
		fail(w, http.StatusBadRequest, "Permintaan tidak valid.")
		return
	}
	if v := validateAlbum(&in); v.bad() {
		v.respond(w)
		return
	}
	res, err := a.db.ExecContext(r.Context(), `UPDATE album SET judul=$1, deskripsi=$2, tanggal=COALESCE($3::date, tanggal) WHERE id=$4`,
		in.Judul, nullIfEmpty(in.Deskripsi), nullIfEmpty(in.Tanggal), id)
	if err != nil {
		serverError(w, err)
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	a.catat(r, "ubah", "album", in.Judul)
	ok(w, "Album berhasil diperbarui", nil)
}

func (a *App) albumDelete(w http.ResponseWriter, r *http.Request) {
	id, valid := pathID(r)
	if !valid {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	rows, err := a.db.QueryContext(r.Context(), `SELECT file FROM album_foto WHERE id_album = $1`, id)
	if err != nil {
		serverError(w, err)
		return
	}
	files := []string{}
	for rows.Next() {
		var f string
		if err := rows.Scan(&f); err == nil {
			files = append(files, f)
		}
	}
	rows.Close()

	tx, err := a.db.BeginTx(r.Context(), nil)
	if err != nil {
		serverError(w, err)
		return
	}
	defer tx.Rollback()
	if _, err = tx.ExecContext(r.Context(), `DELETE FROM album_foto WHERE id_album = $1`, id); err != nil {
		serverError(w, err)
		return
	}
	res, err := tx.ExecContext(r.Context(), `DELETE FROM album WHERE id = $1`, id)
	if err != nil {
		serverError(w, err)
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	if err = tx.Commit(); err != nil {
		serverError(w, err)
		return
	}
	for _, f := range files {
		a.deleteImage(folderAlbum, f)
	}
	a.catat(r, "hapus", "album", "id "+strconv.FormatInt(id, 10)+" ("+strconv.Itoa(len(files))+" foto)")
	ok(w, "Album berhasil dihapus", nil)
}

// POST /api/album/{id}/foto — unggah beberapa foto sekaligus (field "foto", maks 12 per permintaan).
func (a *App) albumUpload(w http.ResponseWriter, r *http.Request) {
	id, valid := pathID(r)
	if !valid {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	var exists bool
	if err := a.db.QueryRowContext(r.Context(), `SELECT EXISTS(SELECT 1 FROM album WHERE id = $1)`, id).Scan(&exists); err != nil {
		serverError(w, err)
		return
	}
	if !exists {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}

	r.Body = http.MaxBytesReader(w, r.Body, 60<<20)
	if err := r.ParseMultipartForm(32 << 20); err != nil {
		fail(w, http.StatusBadRequest, "Form tidak valid atau total file terlalu besar (maks 60 MB).")
		return
	}
	files := r.MultipartForm.File["foto"]
	if len(files) == 0 {
		fail(w, http.StatusUnprocessableEntity, "Pilih minimal satu foto.")
		return
	}
	if len(files) > 12 {
		fail(w, http.StatusUnprocessableEntity, "Maksimal 12 foto per unggahan.")
		return
	}

	simpan := 0
	gagal := []string{}
	for _, fh := range files {
		name, err := a.saveImage(fh, folderAlbum, 1600, 80)
		if err != nil {
			gagal = append(gagal, fh.Filename)
			continue
		}
		if _, err := a.db.ExecContext(r.Context(), `INSERT INTO album_foto (id_album, file) VALUES ($1, $2)`, id, name); err != nil {
			a.deleteImage(folderAlbum, name)
			serverError(w, err)
			return
		}
		simpan++
	}
	a.catat(r, "unggah foto", "album", "album id "+strconv.FormatInt(id, 10)+": "+strconv.Itoa(simpan)+" foto")
	ok(w, strconv.Itoa(simpan)+" foto diunggah", M{"diunggah": simpan, "gagal": gagal})
}

// DELETE /api/album/foto/{id}
func (a *App) albumFotoDelete(w http.ResponseWriter, r *http.Request) {
	id, valid := pathID(r)
	if !valid {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	var file string
	var album int64
	err := a.db.QueryRowContext(r.Context(), `DELETE FROM album_foto WHERE id = $1 RETURNING file, id_album`, id).Scan(&file, &album)
	if errors.Is(err, sql.ErrNoRows) {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	if err != nil {
		serverError(w, err)
		return
	}
	_, _ = a.db.ExecContext(r.Context(), `UPDATE album SET sampul = NULL WHERE id = $1 AND sampul = $2`, album, file)
	a.deleteImage(folderAlbum, file)
	a.catat(r, "hapus", "foto album", "id "+strconv.FormatInt(id, 10))
	ok(w, "Foto dihapus", nil)
}

// POST /api/album/{id}/sampul {id_foto}
func (a *App) albumSampul(w http.ResponseWriter, r *http.Request) {
	id, valid := pathID(r)
	if !valid {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	var in struct {
		IDFoto int64 `json:"id_foto"`
	}
	if err := decodeJSON(r, &in); err != nil || in.IDFoto <= 0 {
		fail(w, http.StatusUnprocessableEntity, "Foto wajib dipilih.")
		return
	}
	res, err := a.db.ExecContext(r.Context(), `UPDATE album SET sampul = (SELECT file FROM album_foto WHERE id = $1 AND id_album = $2) WHERE id = $2
		AND EXISTS (SELECT 1 FROM album_foto WHERE id = $1 AND id_album = $2)`, in.IDFoto, id)
	if err != nil {
		serverError(w, err)
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		fail(w, http.StatusUnprocessableEntity, "Foto tidak ditemukan di album ini.")
		return
	}
	ok(w, "Sampul album diperbarui", nil)
}
