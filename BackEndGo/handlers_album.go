package main

import (
	"database/sql"
	"errors"
	"net/http"
	"strconv"
	"strings"
	"time"
)

// Album galeri per kegiatan. Publik membaca; admin membuat album, menambah/menghapus foto.

const (
	folderAlbum    = "Album_Galeri"
	maksFotoUpload = 12 // foto per sekali kirim
)

type albumForm struct {
	Judul, Deskripsi, Tanggal string
}

func (a *App) readAlbumForm(r *http.Request, v *validator) albumForm {
	f := albumForm{
		Judul:     v.required("judul", "Judul album", stripTags(r.FormValue("judul"))),
		Deskripsi: stripTags(r.FormValue("deskripsi")),
		Tanggal:   strings.TrimSpace(r.FormValue("tanggal")),
	}
	v.max("judul", "Judul album", f.Judul, 150)
	v.max("deskripsi", "Deskripsi", f.Deskripsi, 1000)
	v.date("tanggal", "Tanggal", f.Tanggal)
	if f.Tanggal == "" {
		f.Tanggal = time.Now().In(a.loc).Format("2006-01-02")
	}
	return f
}

// simpanFotoAlbum memproses semua file di field "foto". Bila ada yang gagal, file yang sudah tersimpan dibersihkan.
func (a *App) simpanFotoAlbum(r *http.Request) ([]string, error) {
	if r.MultipartForm == nil {
		return nil, nil
	}
	files := r.MultipartForm.File["foto"]
	if len(files) > maksFotoUpload {
		return nil, errors.New("Maksimal " + strconv.Itoa(maksFotoUpload) + " foto sekali unggah.")
	}
	names := make([]string, 0, len(files))
	for _, fh := range files {
		name, err := a.saveImage(fh, folderAlbum, 1600, 80)
		if err != nil {
			for _, n := range names {
				a.deleteImage(folderAlbum, n)
			}
			return nil, err
		}
		names = append(names, name)
	}
	return names, nil
}

func (a *App) parseAlbumMultipart(w http.ResponseWriter, r *http.Request) bool {
	r.Body = http.MaxBytesReader(w, r.Body, 64<<20)
	if err := r.ParseMultipartForm(16 << 20); err != nil {
		fail(w, http.StatusBadRequest, "Form tidak valid atau file terlalu besar.")
		return false
	}
	return true
}

// GET /api/album — publik: daftar album + sampul (foto pertama).
func (a *App) albumList(w http.ResponseWriter, r *http.Request) {
	rows, err := a.db.QueryContext(r.Context(), `SELECT a.id, a.judul, COALESCE(a.deskripsi,''), to_char(a.tanggal,'YYYY-MM-DD'),
		(SELECT COUNT(*) FROM album_foto f WHERE f.id_album = a.id),
		COALESCE((SELECT f.foto FROM album_foto f WHERE f.id_album = a.id ORDER BY f.id LIMIT 1),'')
		FROM album a ORDER BY a.tanggal DESC, a.id DESC LIMIT 200`)
	if err != nil {
		serverError(w, err)
		return
	}
	defer rows.Close()

	out := []M{}
	for rows.Next() {
		var id int64
		var jumlah int
		var judul, desk, tgl, cover string
		if err := rows.Scan(&id, &judul, &desk, &tgl, &jumlah, &cover); err != nil {
			serverError(w, err)
			return
		}
		out = append(out, M{"id": id, "judul": judul, "deskripsi": desk, "tanggal": tgl, "jumlah_foto": jumlah,
			"cover_url": a.mediaURL(folderAlbum, cover)})
	}
	if err := rows.Err(); err != nil {
		serverError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, out)
}

// GET /api/album/{id} — publik: satu album beserta semua fotonya.
func (a *App) albumShow(w http.ResponseWriter, r *http.Request) {
	id, valid := pathID(r)
	if !valid {
		fail(w, http.StatusNotFound, "Album tidak ditemukan")
		return
	}
	var judul, desk, tgl string
	err := a.db.QueryRowContext(r.Context(), `SELECT judul, COALESCE(deskripsi,''), to_char(tanggal,'YYYY-MM-DD') FROM album WHERE id = $1`, id).Scan(&judul, &desk, &tgl)
	if errors.Is(err, sql.ErrNoRows) {
		fail(w, http.StatusNotFound, "Album tidak ditemukan")
		return
	}
	if err != nil {
		serverError(w, err)
		return
	}

	rows, err := a.db.QueryContext(r.Context(), `SELECT id, foto, COALESCE(keterangan,'') FROM album_foto WHERE id_album = $1 ORDER BY id`, id)
	if err != nil {
		serverError(w, err)
		return
	}
	defer rows.Close()
	fotos := []M{}
	for rows.Next() {
		var fid int64
		var foto, ket string
		if err := rows.Scan(&fid, &foto, &ket); err != nil {
			serverError(w, err)
			return
		}
		fotos = append(fotos, M{"id": fid, "url": a.mediaURL(folderAlbum, foto), "keterangan": ket})
	}
	if err := rows.Err(); err != nil {
		serverError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, M{"id": id, "judul": judul, "deskripsi": desk, "tanggal": tgl, "foto": fotos})
}

// POST /api/album — admin: buat album baru (multipart: judul, deskripsi, tanggal, foto[]).
func (a *App) albumStore(w http.ResponseWriter, r *http.Request) {
	if !a.parseAlbumMultipart(w, r) {
		return
	}
	defer r.MultipartForm.RemoveAll()

	v := newValidator()
	f := a.readAlbumForm(r, v)
	if v.bad() {
		v.respond(w)
		return
	}
	names, err := a.simpanFotoAlbum(r)
	if err != nil {
		v.add("foto", err.Error())
		v.respond(w)
		return
	}

	tx, err := a.db.BeginTx(r.Context(), nil)
	if err != nil {
		serverError(w, err)
		return
	}
	defer tx.Rollback()
	var id int64
	if err := tx.QueryRowContext(r.Context(), `INSERT INTO album (judul, deskripsi, tanggal) VALUES ($1,$2,$3::date) RETURNING id`,
		f.Judul, nullIfEmpty(f.Deskripsi), f.Tanggal).Scan(&id); err != nil {
		for _, n := range names {
			a.deleteImage(folderAlbum, n)
		}
		serverError(w, err)
		return
	}
	for _, n := range names {
		if _, err := tx.ExecContext(r.Context(), `INSERT INTO album_foto (id_album, foto) VALUES ($1,$2)`, id, n); err != nil {
			for _, m := range names {
				a.deleteImage(folderAlbum, m)
			}
			serverError(w, err)
			return
		}
	}
	if err := tx.Commit(); err != nil {
		for _, n := range names {
			a.deleteImage(folderAlbum, n)
		}
		serverError(w, err)
		return
	}
	a.catat(r, "tambah", "album", f.Judul+" ("+strconv.Itoa(len(names))+" foto)")
	created(w, "Album berhasil dibuat", M{"data": M{"id": id}})
}

// POST /api/album/{id} — admin: ubah judul/deskripsi/tanggal dan (opsional) tambah foto.
func (a *App) albumUpdate(w http.ResponseWriter, r *http.Request) {
	id, valid := pathID(r)
	if !valid {
		fail(w, http.StatusNotFound, "Album tidak ditemukan")
		return
	}
	if !a.parseAlbumMultipart(w, r) {
		return
	}
	defer r.MultipartForm.RemoveAll()

	v := newValidator()
	f := a.readAlbumForm(r, v)
	if v.bad() {
		v.respond(w)
		return
	}
	var ada bool
	if err := a.db.QueryRowContext(r.Context(), `SELECT EXISTS(SELECT 1 FROM album WHERE id = $1)`, id).Scan(&ada); err != nil {
		serverError(w, err)
		return
	}
	if !ada {
		fail(w, http.StatusNotFound, "Album tidak ditemukan")
		return
	}
	names, err := a.simpanFotoAlbum(r)
	if err != nil {
		v.add("foto", err.Error())
		v.respond(w)
		return
	}

	tx, err := a.db.BeginTx(r.Context(), nil)
	if err != nil {
		serverError(w, err)
		return
	}
	defer tx.Rollback()
	if _, err := tx.ExecContext(r.Context(), `UPDATE album SET judul=$1, deskripsi=$2, tanggal=$3::date WHERE id=$4`,
		f.Judul, nullIfEmpty(f.Deskripsi), f.Tanggal, id); err != nil {
		for _, n := range names {
			a.deleteImage(folderAlbum, n)
		}
		serverError(w, err)
		return
	}
	for _, n := range names {
		if _, err := tx.ExecContext(r.Context(), `INSERT INTO album_foto (id_album, foto) VALUES ($1,$2)`, id, n); err != nil {
			for _, m := range names {
				a.deleteImage(folderAlbum, m)
			}
			serverError(w, err)
			return
		}
	}
	if err := tx.Commit(); err != nil {
		for _, n := range names {
			a.deleteImage(folderAlbum, n)
		}
		serverError(w, err)
		return
	}
	a.catat(r, "ubah", "album", f.Judul)
	ok(w, "Album berhasil diperbarui", nil)
}

// DELETE /api/album/foto/{id} — admin: hapus satu foto.
func (a *App) albumFotoDelete(w http.ResponseWriter, r *http.Request) {
	id, valid := pathID(r)
	if !valid {
		fail(w, http.StatusNotFound, "Foto tidak ditemukan")
		return
	}
	var foto string
	err := a.db.QueryRowContext(r.Context(), `DELETE FROM album_foto WHERE id = $1 RETURNING foto`, id).Scan(&foto)
	if errors.Is(err, sql.ErrNoRows) {
		fail(w, http.StatusNotFound, "Foto tidak ditemukan")
		return
	}
	if err != nil {
		serverError(w, err)
		return
	}
	a.deleteImage(folderAlbum, foto)
	a.catat(r, "hapus", "foto album", "id "+strconv.FormatInt(id, 10))
	ok(w, "Foto dihapus", nil)
}

// DELETE /api/album/{id} — admin: hapus album beserta seluruh fotonya.
func (a *App) albumDelete(w http.ResponseWriter, r *http.Request) {
	id, valid := pathID(r)
	if !valid {
		fail(w, http.StatusNotFound, "Album tidak ditemukan")
		return
	}
	var judul string
	err := a.db.QueryRowContext(r.Context(), `SELECT judul FROM album WHERE id = $1`, id).Scan(&judul)
	if errors.Is(err, sql.ErrNoRows) {
		fail(w, http.StatusNotFound, "Album tidak ditemukan")
		return
	}
	if err != nil {
		serverError(w, err)
		return
	}

	rows, err := a.db.QueryContext(r.Context(), `DELETE FROM album_foto WHERE id_album = $1 RETURNING foto`, id)
	if err != nil {
		serverError(w, err)
		return
	}
	var files []string
	for rows.Next() {
		var f string
		if err := rows.Scan(&f); err != nil {
			rows.Close()
			serverError(w, err)
			return
		}
		files = append(files, f)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		serverError(w, err)
		return
	}
	if _, err := a.db.ExecContext(r.Context(), `DELETE FROM album WHERE id = $1`, id); err != nil {
		serverError(w, err)
		return
	}
	for _, f := range files {
		a.deleteImage(folderAlbum, f)
	}
	a.catat(r, "hapus", "album", judul)
	ok(w, "Album berhasil dihapus", nil)
}

// POST /api/album/{id}/foto — admin: tambah foto saja (multipart: foto[]). Dipakai klien untuk unggah bertahap.
func (a *App) albumFotoTambah(w http.ResponseWriter, r *http.Request) {
	id, valid := pathID(r)
	if !valid {
		fail(w, http.StatusNotFound, "Album tidak ditemukan")
		return
	}
	if !a.parseAlbumMultipart(w, r) {
		return
	}
	defer r.MultipartForm.RemoveAll()

	var judul string
	err := a.db.QueryRowContext(r.Context(), `SELECT judul FROM album WHERE id = $1`, id).Scan(&judul)
	if errors.Is(err, sql.ErrNoRows) {
		fail(w, http.StatusNotFound, "Album tidak ditemukan")
		return
	}
	if err != nil {
		serverError(w, err)
		return
	}
	names, err := a.simpanFotoAlbum(r)
	if err != nil {
		fail(w, http.StatusUnprocessableEntity, err.Error())
		return
	}
	if len(names) == 0 {
		fail(w, http.StatusUnprocessableEntity, "Pilih minimal satu foto.")
		return
	}
	tx, err := a.db.BeginTx(r.Context(), nil)
	if err != nil {
		for _, n := range names {
			a.deleteImage(folderAlbum, n)
		}
		serverError(w, err)
		return
	}
	defer tx.Rollback()
	for _, n := range names {
		if _, err := tx.ExecContext(r.Context(), `INSERT INTO album_foto (id_album, foto) VALUES ($1,$2)`, id, n); err != nil {
			for _, m := range names {
				a.deleteImage(folderAlbum, m)
			}
			serverError(w, err)
			return
		}
	}
	if err := tx.Commit(); err != nil {
		for _, n := range names {
			a.deleteImage(folderAlbum, n)
		}
		serverError(w, err)
		return
	}
	a.catat(r, "tambah", "foto album", judul+" (+"+strconv.Itoa(len(names))+")")
	ok(w, "Foto ditambahkan", M{"jumlah": len(names)})
}
