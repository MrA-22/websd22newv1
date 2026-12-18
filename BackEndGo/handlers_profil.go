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

// Halaman profil sekolah: visi, misi, sejarah (disimpan di tabel pengaturan), daftar prestasi, dan fasilitas.

const folderFasilitas = "Fasilitas"

var tingkatPrestasi = map[string]bool{"Sekolah": true, "Kecamatan": true, "Kabupaten/Kota": true, "Provinsi": true, "Nasional": true, "Internasional": true}

func (a *App) setPengaturan(ctx context.Context, kunci, nilai string) error {
	_, err := a.db.ExecContext(ctx, `INSERT INTO pengaturan (kunci, nilai) VALUES ($1,$2)
		ON CONFLICT (kunci) DO UPDATE SET nilai = EXCLUDED.nilai`, kunci, nilai)
	return err
}

// ambilPengaturan membaca beberapa kunci sekaligus; kunci yang belum ada bernilai "".
func (a *App) ambilPengaturan(ctx context.Context, kunci ...string) (map[string]string, error) {
	out := map[string]string{}
	for _, k := range kunci {
		out[k] = ""
	}
	ph := make([]string, len(kunci))
	args := make([]any, len(kunci))
	for i, k := range kunci {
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

// GET /api/profil — publik.
func (a *App) profilGet(w http.ResponseWriter, r *http.Request) {
	p, err := a.ambilPengaturan(r.Context(), "profil_visi", "profil_misi", "profil_sejarah", "profil_sambutan")
	if err != nil {
		serverError(w, err)
		return
	}

	prestasi := []M{}
	prow, err := a.db.QueryContext(r.Context(), `SELECT id, judul, tingkat, tahun, COALESCE(peraih,''), COALESCE(deskripsi,'')
		FROM prestasi ORDER BY tahun DESC, id DESC LIMIT 300`)
	if err != nil {
		serverError(w, err)
		return
	}
	for prow.Next() {
		var id int64
		var tahun int
		var judul, tingkat, peraih, desk string
		if err := prow.Scan(&id, &judul, &tingkat, &tahun, &peraih, &desk); err != nil {
			prow.Close()
			serverError(w, err)
			return
		}
		prestasi = append(prestasi, M{"id": id, "judul": judul, "tingkat": tingkat, "tahun": tahun, "peraih": peraih, "deskripsi": desk})
	}
	prow.Close()
	if err := prow.Err(); err != nil {
		serverError(w, err)
		return
	}

	fasilitas := []M{}
	frow, err := a.db.QueryContext(r.Context(), `SELECT id, nama, COALESCE(deskripsi,''), COALESCE(foto,'') FROM fasilitas ORDER BY id`)
	if err != nil {
		serverError(w, err)
		return
	}
	for frow.Next() {
		var id int64
		var nama, desk, foto string
		if err := frow.Scan(&id, &nama, &desk, &foto); err != nil {
			frow.Close()
			serverError(w, err)
			return
		}
		fasilitas = append(fasilitas, M{"id": id, "nama": nama, "deskripsi": desk, "foto_url": a.mediaURL(folderFasilitas, foto)})
	}
	frow.Close()
	if err := frow.Err(); err != nil {
		serverError(w, err)
		return
	}

	writeJSON(w, http.StatusOK, M{"visi": p["profil_visi"], "misi": p["profil_misi"], "sejarah": p["profil_sejarah"],
		"sambutan": p["profil_sambutan"], "prestasi": prestasi, "fasilitas": fasilitas})
}

// POST /api/profil/teks — admin.
func (a *App) profilTeksSimpan(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Visi     string `json:"visi"`
		Misi     string `json:"misi"`
		Sejarah  string `json:"sejarah"`
		Sambutan string `json:"sambutan"`
	}
	if err := decodeJSON(r, &in); err != nil {
		fail(w, http.StatusBadRequest, "Permintaan tidak valid.")
		return
	}
	v := newValidator()
	in.Visi, in.Misi, in.Sejarah, in.Sambutan = stripTags(in.Visi), stripTags(in.Misi), stripTags(in.Sejarah), stripTags(in.Sambutan)
	v.max("visi", "Visi", in.Visi, 1000)
	v.max("misi", "Misi", in.Misi, 3000)
	v.max("sejarah", "Sejarah", in.Sejarah, 5000)
	v.max("sambutan", "Sambutan Kepala Sekolah", in.Sambutan, 5000)
	if v.bad() {
		v.respond(w)
		return
	}
	for k, val := range map[string]string{
		"profil_visi":     in.Visi,
		"profil_misi":     in.Misi,
		"profil_sejarah":  in.Sejarah,
		"profil_sambutan": in.Sambutan,
	} {
		if err := a.setPengaturan(r.Context(), k, val); err != nil {
			serverError(w, err)
			return
		}
	}
	a.catat(r, "ubah", "profil sekolah", "visi, misi, sambutan, sejarah")
	ok(w, "Profil sekolah disimpan", nil)
}

// ---------------- prestasi ----------------

type prestasiIn struct {
	Judul     string `json:"judul"`
	Tingkat   string `json:"tingkat"`
	Tahun     int    `json:"tahun"`
	Peraih    string `json:"peraih"`
	Deskripsi string `json:"deskripsi"`
}

func (a *App) validatePrestasi(in *prestasiIn) *validator {
	v := newValidator()
	in.Judul = v.required("judul", "Nama prestasi", stripTags(in.Judul))
	v.max("judul", "Nama prestasi", in.Judul, 200)
	in.Peraih = stripTags(in.Peraih)
	v.max("peraih", "Peraih", in.Peraih, 150)
	in.Deskripsi = stripTags(in.Deskripsi)
	v.max("deskripsi", "Deskripsi", in.Deskripsi, 1000)
	in.Tingkat = strings.TrimSpace(in.Tingkat)
	if !tingkatPrestasi[in.Tingkat] {
		v.add("tingkat", "Tingkat prestasi tidak valid.")
	}
	if now := time.Now().In(a.loc).Year(); in.Tahun < 1980 || in.Tahun > now+1 {
		v.add("tahun", "Tahun tidak valid.")
	}
	return v
}

func (a *App) prestasiStore(w http.ResponseWriter, r *http.Request) {
	var in prestasiIn
	if err := decodeJSON(r, &in); err != nil {
		fail(w, http.StatusBadRequest, "Permintaan tidak valid.")
		return
	}
	if v := a.validatePrestasi(&in); v.bad() {
		v.respond(w)
		return
	}
	var id int64
	err := a.db.QueryRowContext(r.Context(), `INSERT INTO prestasi (judul, tingkat, tahun, peraih, deskripsi) VALUES ($1,$2,$3,$4,$5) RETURNING id`,
		in.Judul, in.Tingkat, in.Tahun, nullIfEmpty(in.Peraih), nullIfEmpty(in.Deskripsi)).Scan(&id)
	if err != nil {
		serverError(w, err)
		return
	}
	a.catat(r, "tambah", "prestasi", in.Judul)
	created(w, "Prestasi berhasil ditambahkan", M{"data": M{"id": id}})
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
	if v := a.validatePrestasi(&in); v.bad() {
		v.respond(w)
		return
	}
	res, err := a.db.ExecContext(r.Context(), `UPDATE prestasi SET judul=$1, tingkat=$2, tahun=$3, peraih=$4, deskripsi=$5 WHERE id=$6`,
		in.Judul, in.Tingkat, in.Tahun, nullIfEmpty(in.Peraih), nullIfEmpty(in.Deskripsi), id)
	if err != nil {
		serverError(w, err)
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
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
	a.catat(r, "hapus", "prestasi", "id "+strconv.FormatInt(id, 10))
	ok(w, "Prestasi dihapus", nil)
}

// ---------------- fasilitas ----------------

func (a *App) readFasilitasForm(r *http.Request, v *validator) (nama, desk string) {
	nama = v.required("nama", "Nama fasilitas", stripTags(r.FormValue("nama")))
	desk = stripTags(r.FormValue("deskripsi"))
	v.max("nama", "Nama fasilitas", nama, 120)
	v.max("deskripsi", "Deskripsi", desk, 1000)
	return
}

func (a *App) fasilitasStore(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, 14<<20)
	if err := r.ParseMultipartForm(14 << 20); err != nil {
		fail(w, http.StatusBadRequest, "Form tidak valid atau file terlalu besar.")
		return
	}
	v := newValidator()
	nama, desk := a.readFasilitasForm(r, v)
	if v.bad() {
		v.respond(w)
		return
	}
	foto, _, err := a.imageFromForm(r, "foto", folderFasilitas, 1280, 80)
	if err != nil {
		v.add("foto", err.Error())
		v.respond(w)
		return
	}
	var id int64
	err = a.db.QueryRowContext(r.Context(), `INSERT INTO fasilitas (nama, deskripsi, foto) VALUES ($1,$2,$3) RETURNING id`,
		nama, nullIfEmpty(desk), nullIfEmpty(foto)).Scan(&id)
	if err != nil {
		a.deleteImage(folderFasilitas, foto)
		serverError(w, err)
		return
	}
	a.catat(r, "tambah", "fasilitas", nama)
	created(w, "Fasilitas berhasil ditambahkan", M{"data": M{"id": id}})
}

func (a *App) fasilitasUpdate(w http.ResponseWriter, r *http.Request) {
	id, valid := pathID(r)
	if !valid {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, 14<<20)
	if err := r.ParseMultipartForm(14 << 20); err != nil {
		fail(w, http.StatusBadRequest, "Form tidak valid atau file terlalu besar.")
		return
	}
	v := newValidator()
	nama, desk := a.readFasilitasForm(r, v)
	if v.bad() {
		v.respond(w)
		return
	}
	var lama string
	err := a.db.QueryRowContext(r.Context(), `SELECT COALESCE(foto,'') FROM fasilitas WHERE id = $1`, id).Scan(&lama)
	if errors.Is(err, sql.ErrNoRows) {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	if err != nil {
		serverError(w, err)
		return
	}
	baru, uploaded, err := a.imageFromForm(r, "foto", folderFasilitas, 1280, 80)
	if err != nil {
		v.add("foto", err.Error())
		v.respond(w)
		return
	}
	foto := lama
	if uploaded {
		foto = baru
	}
	if _, err := a.db.ExecContext(r.Context(), `UPDATE fasilitas SET nama=$1, deskripsi=$2, foto=$3 WHERE id=$4`,
		nama, nullIfEmpty(desk), nullIfEmpty(foto), id); err != nil {
		if uploaded {
			a.deleteImage(folderFasilitas, baru)
		}
		serverError(w, err)
		return
	}
	if uploaded {
		a.deleteImage(folderFasilitas, lama)
	}
	a.catat(r, "ubah", "fasilitas", nama)
	ok(w, "Fasilitas diperbarui", nil)
}

func (a *App) fasilitasDelete(w http.ResponseWriter, r *http.Request) {
	id, valid := pathID(r)
	if !valid {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	var foto, nama string
	err := a.db.QueryRowContext(r.Context(), `DELETE FROM fasilitas WHERE id = $1 RETURNING nama, COALESCE(foto,'')`, id).Scan(&nama, &foto)
	if errors.Is(err, sql.ErrNoRows) {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	if err != nil {
		serverError(w, err)
		return
	}
	a.deleteImage(folderFasilitas, foto)
	a.catat(r, "hapus", "fasilitas", nama)
	ok(w, "Fasilitas dihapus", nil)
}
