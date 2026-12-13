package main

import (
	"database/sql"
	"errors"
	"net/http"
	"strconv"
	"strings"
	"time"
)

const folderGuru = "Gambar_Guru"

type guruRow struct {
	IDGuru    int64  `json:"id_guru"`
	NUPTK     string `json:"nuptk"`
	NamaGuru  string `json:"nama_guru"`
	TglGuru   string `json:"tgll_guru"`
	Mengajar  string `json:"mengajar"`
	Alamat    string `json:"alamat_guru"`
	NoHP      string `json:"nohp_guru"`
	FotoGuru  string `json:"foto_guru"`
	Jabatan   string `json:"jabatan"`
	FotoURL   string `json:"foto_url"`
}

type guruPublic struct {
	IDGuru   int64  `json:"id_guru"`
	NamaGuru string `json:"nama_guru"`
	Mengajar string `json:"mengajar"`
	FotoGuru string `json:"foto_guru"`
	Jabatan  string `json:"jabatan"`
	FotoURL  string `json:"foto_url"`
}

const guruCols = `id_guru, COALESCE(nuptk::text,''), nama_guru, COALESCE(tgll_guru::text,''), COALESCE(mengajar,''),
	COALESCE(alamat_guru,''), COALESCE(nohp_guru,''), COALESCE(foto_guru,''), COALESCE(jabatan,'')`

func (a *App) scanGuru(sc interface{ Scan(...any) error }) (*guruRow, error) {
	var g guruRow
	if err := sc.Scan(&g.IDGuru, &g.NUPTK, &g.NamaGuru, &g.TglGuru, &g.Mengajar, &g.Alamat, &g.NoHP, &g.FotoGuru, &g.Jabatan); err != nil {
		return nil, err
	}
	g.FotoURL = a.mediaURL(folderGuru, g.FotoGuru)
	return &g, nil
}

func (a *App) guruByLogin(r *http.Request, nama, nuptk string) (*guruRow, error) {
	g, err := a.scanGuru(a.db.QueryRowContext(r.Context(), `SELECT `+guruCols+` FROM guru WHERE nama_guru = $1 AND nuptk::text = $2 LIMIT 1`, nama, nuptk))
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	return g, err
}

// GET /api/guru — publik: data aman saja; admin/guru (bertoken): data lengkap.
func (a *App) guruList(w http.ResponseWriter, r *http.Request) {
	staff := false
	if c := a.optionalClaims(r); c != nil && (c.Role == "admin" || c.Role == "guru") {
		staff = true
	}
	key := "guru:public"
	if staff {
		key = "guru:full"
	}

	data, err := a.cache.Remember(key, 5*time.Minute, func() (any, error) {
		rows, err := a.db.QueryContext(r.Context(), `SELECT `+guruCols+` FROM guru
			ORDER BY CASE WHEN jabatan = 'Kepala Sekolah' THEN 0 ELSE 1 END, nama_guru`)
		if err != nil {
			return nil, err
		}
		defer rows.Close()

		full := []*guruRow{}
		pub := []guruPublic{}
		for rows.Next() {
			g, err := a.scanGuru(rows)
			if err != nil {
				return nil, err
			}
			if staff {
				full = append(full, g)
			} else {
				pub = append(pub, guruPublic{g.IDGuru, g.NamaGuru, g.Mengajar, g.FotoGuru, g.Jabatan, g.FotoURL})
			}
		}
		if staff {
			return full, rows.Err()
		}
		return pub, rows.Err()
	})
	if err != nil {
		serverError(w, err)
		return
	}
	writeRaw(w, http.StatusOK, data)
}

func pathID(r *http.Request) (int64, bool) {
	id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	return id, err == nil && id > 0
}

func (a *App) guruShow(w http.ResponseWriter, r *http.Request) {
	id, valid := pathID(r)
	if !valid {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	g, err := a.scanGuru(a.db.QueryRowContext(r.Context(), `SELECT `+guruCols+` FROM guru WHERE id_guru = $1`, id))
	if errors.Is(err, sql.ErrNoRows) {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	if err != nil {
		serverError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, g)
}

type guruForm struct {
	NUPTK, Nama, Tanggal, Mengajar, Alamat, NoHP string
}

func readGuruForm(r *http.Request, v *validator) guruForm {
	f := guruForm{
		NUPTK:    v.required("nuptk", "NUPTK", r.FormValue("nuptk")),
		Nama:     v.required("nama", "Nama", r.FormValue("nama")),
		Tanggal:  v.required("tanggal_lahir", "Tanggal lahir", r.FormValue("tanggal_lahir")),
		Mengajar: v.required("mengajar", "Mata pelajaran", r.FormValue("mengajar")),
		Alamat:   v.required("alamat", "Alamat", r.FormValue("alamat")),
		NoHP:     v.required("nohp", "No. HP", r.FormValue("nohp")),
	}
	v.max("nuptk", "NUPTK", f.NUPTK, 30)
	v.max("nama", "Nama", f.Nama, 80)
	v.max("mengajar", "Mata pelajaran", f.Mengajar, 110)
	v.max("nohp", "No. HP", f.NoHP, 20)
	v.date("tanggal_lahir", "Tanggal lahir", f.Tanggal)
	return f
}

func (a *App) nuptkTaken(r *http.Request, nuptk string, exceptID int64) (bool, error) {
	var exists bool
	err := a.db.QueryRowContext(r.Context(),
		`SELECT EXISTS(SELECT 1 FROM guru WHERE nuptk::text = $1 AND id_guru <> $2)`, nuptk, exceptID).Scan(&exists)
	return exists, err
}

func (a *App) guruStore(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, 14<<20)
	if err := r.ParseMultipartForm(14 << 20); err != nil {
		fail(w, http.StatusBadRequest, "Form tidak valid atau file terlalu besar.")
		return
	}
	v := newValidator()
	f := readGuruForm(r, v)
	if !v.bad() {
		if taken, err := a.nuptkTaken(r, f.NUPTK, 0); err != nil {
			serverError(w, err)
			return
		} else if taken {
			v.add("nuptk", "NUPTK sudah terdaftar.")
		}
	}
	if v.bad() {
		v.respond(w)
		return
	}

	foto, _, err := a.imageFromForm(r, "foto", folderGuru, 800, 82)
	if err != nil {
		v.add("foto", err.Error())
		v.respond(w)
		return
	}

	var id int64
	err = a.db.QueryRowContext(r.Context(), `INSERT INTO guru (nuptk, nama_guru, tgll_guru, mengajar, alamat_guru, nohp_guru, foto_guru, jabatan)
		VALUES ($1, $2, $3::date, $4, $5, $6, $7, 'Guru') RETURNING id_guru`,
		f.NUPTK, f.Nama, f.Tanggal, f.Mengajar, f.Alamat, f.NoHP, foto).Scan(&id)
	if err != nil {
		serverError(w, err)
		return
	}
	a.cache.Flush("guru")

	g, _ := a.scanGuru(a.db.QueryRowContext(r.Context(), `SELECT `+guruCols+` FROM guru WHERE id_guru = $1`, id))
	a.catat(r, "tambah", "guru", f.Nama)
	created(w, "Data guru berhasil ditambahkan", M{"data": g})
}

func (a *App) guruUpdate(w http.ResponseWriter, r *http.Request) {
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

	old, err := a.scanGuru(a.db.QueryRowContext(r.Context(), `SELECT `+guruCols+` FROM guru WHERE id_guru = $1`, id))
	if errors.Is(err, sql.ErrNoRows) {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	if err != nil {
		serverError(w, err)
		return
	}

	v := newValidator()
	f := readGuruForm(r, v)
	if !v.bad() {
		if taken, err := a.nuptkTaken(r, f.NUPTK, id); err != nil {
			serverError(w, err)
			return
		} else if taken {
			v.add("nuptk", "NUPTK sudah terdaftar.")
		}
	}
	if v.bad() {
		v.respond(w)
		return
	}

	newFoto, uploaded, err := a.imageFromForm(r, "foto", folderGuru, 800, 82)
	if err != nil {
		v.add("foto", err.Error())
		v.respond(w)
		return
	}
	foto := old.FotoGuru
	if uploaded {
		foto = newFoto
	}

	tx, err := a.db.BeginTx(r.Context(), nil)
	if err != nil {
		serverError(w, err)
		return
	}
	defer tx.Rollback()

	if _, err = tx.ExecContext(r.Context(), `UPDATE guru SET nuptk=$1, nama_guru=$2, tgll_guru=$3::date, mengajar=$4, alamat_guru=$5, nohp_guru=$6, foto_guru=$7 WHERE id_guru=$8`,
		f.NUPTK, f.Nama, f.Tanggal, f.Mengajar, f.Alamat, f.NoHP, foto, id); err != nil {
		serverError(w, err)
		return
	}

	// Wali kelas & kepala sekolah disimpan berdasarkan nama → ikut diperbarui
	if old.NamaGuru != f.Nama {
		if _, err = tx.ExecContext(r.Context(), `UPDATE kelas SET wali_kelas = $1 WHERE wali_kelas = $2`, f.Nama, old.NamaGuru); err != nil {
			serverError(w, err)
			return
		}
	}
	if old.Jabatan == "Kepala Sekolah" {
		if _, err = tx.ExecContext(r.Context(), `UPDATE identitas_sekolah SET namakp_sekolah = $1, nuptkkp = $2`, f.Nama, f.NUPTK); err != nil {
			serverError(w, err)
			return
		}
	}
	if err = tx.Commit(); err != nil {
		serverError(w, err)
		return
	}

	if uploaded {
		a.deleteImage(folderGuru, old.FotoGuru)
	}
	a.cache.Flush("guru", "identitas")

	g, _ := a.scanGuru(a.db.QueryRowContext(r.Context(), `SELECT `+guruCols+` FROM guru WHERE id_guru = $1`, id))
	a.catat(r, "ubah", "guru", f.Nama)
	ok(w, "Data guru berhasil diperbarui", M{"data": g})
}

func (a *App) guruDelete(w http.ResponseWriter, r *http.Request) {
	id, valid := pathID(r)
	if !valid {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	g, err := a.scanGuru(a.db.QueryRowContext(r.Context(), `SELECT `+guruCols+` FROM guru WHERE id_guru = $1`, id))
	if errors.Is(err, sql.ErrNoRows) {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	if err != nil {
		serverError(w, err)
		return
	}

	tx, err := a.db.BeginTx(r.Context(), nil)
	if err != nil {
		serverError(w, err)
		return
	}
	defer tx.Rollback()

	for _, q := range []struct {
		sql  string
		args []any
	}{
		{`DELETE FROM jadwal WHERE guru_id = $1`, []any{id}},
		{`UPDATE kelas SET wali_kelas = NULL WHERE wali_kelas = $1`, []any{g.NamaGuru}},
		{`DELETE FROM guru WHERE id_guru = $1`, []any{id}},
	} {
		if _, err = tx.ExecContext(r.Context(), q.sql, q.args...); err != nil {
			serverError(w, err)
			return
		}
	}
	if err = tx.Commit(); err != nil {
		serverError(w, err)
		return
	}

	a.deleteImage(folderGuru, g.FotoGuru)
	a.cache.Flush("guru", "jadwal")
	a.catat(r, "hapus", "guru", g.NamaGuru)
	ok(w, "Data guru berhasil dihapus", nil)
}

func (a *App) guruSetKepala(w http.ResponseWriter, r *http.Request) {
	var in struct {
		IDGuru int64 `json:"id_guru"`
	}
	if err := decodeJSON(r, &in); err != nil || in.IDGuru <= 0 {
		fail(w, http.StatusUnprocessableEntity, "Guru wajib dipilih.")
		return
	}
	g, err := a.scanGuru(a.db.QueryRowContext(r.Context(), `SELECT `+guruCols+` FROM guru WHERE id_guru = $1`, in.IDGuru))
	if errors.Is(err, sql.ErrNoRows) {
		fail(w, http.StatusUnprocessableEntity, "Guru tidak valid.")
		return
	}
	if err != nil {
		serverError(w, err)
		return
	}
	if err := a.setKepalaSekolah(r, g); err != nil {
		serverError(w, err)
		return
	}
	a.cache.Flush("guru", "identitas")
	a.catat(r, "ubah", "kepala sekolah", g.NamaGuru)
	ok(w, "Kepala sekolah berhasil diubah", nil)
}

// setKepalaSekolah menjadikan satu guru kepala sekolah (dan memperbarui identitas) dalam satu transaksi.
func (a *App) setKepalaSekolah(r *http.Request, g *guruRow) error {
	tx, err := a.db.BeginTx(r.Context(), nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()

	if _, err = tx.ExecContext(r.Context(), `UPDATE guru SET jabatan = 'Guru' WHERE jabatan = 'Kepala Sekolah'`); err != nil {
		return err
	}
	if _, err = tx.ExecContext(r.Context(), `UPDATE guru SET jabatan = 'Kepala Sekolah' WHERE id_guru = $1`, g.IDGuru); err != nil {
		return err
	}
	if _, err = tx.ExecContext(r.Context(), `UPDATE identitas_sekolah SET namakp_sekolah = $1, nuptkkp = $2`, strings.TrimSpace(g.NamaGuru), g.NUPTK); err != nil {
		return err
	}
	return tx.Commit()
}