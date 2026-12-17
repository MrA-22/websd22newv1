package main

import (
	"database/sql"
	"errors"
	"net/http"
	"strconv"
	"strings"
)

const folderSiswa = "Gambar_Siswa"

type kelasRef struct {
	IDKelas   int64  `json:"id_kelas"`
	NamaKelas string `json:"nama_kelas"`
	WaliKelas string `json:"wali_kelas"`
}

type siswaRow struct {
	IDSiswa    int64     `json:"id_siswa"`
	NISN       string    `json:"nisn"`
	NamaSiswa  string    `json:"nama_siswa"`
	TglSiswa   string    `json:"tgll_siswa"`
	Alamat     string    `json:"alamat"`
	NoHPOrtu   string    `json:"nohp_ortu"`
	FotoSiswa  string    `json:"foto_siswa"`
	IDKelas    *int64    `json:"id_kelas"`
	Kelas      *kelasRef `json:"kelas"`
	SudahNilai bool      `json:"sudah_nilai"`
	FotoURL    string    `json:"foto_url"`
}

const siswaSelect = `SELECT s.id_siswa, COALESCE(s.nisn::text,''), s.nama_siswa, COALESCE(s.tgll_siswa::text,''), COALESCE(s.alamat,''),
	COALESCE(s.nohp_ortu,''), COALESCE(s.foto_siswa,''), s.id_kelas, COALESCE(k.nama_kelas,''), COALESCE(k.wali_kelas,''),
	EXISTS(SELECT 1 FROM rekap_nilai n WHERE n.id_siswa = s.id_siswa)
	FROM siswa s LEFT JOIN kelas k ON k.id_kelas = s.id_kelas`

func (a *App) scanSiswa(sc interface{ Scan(...any) error }) (*siswaRow, error) {
	var s siswaRow
	var kid sql.NullInt64
	var kn, kw string
	if err := sc.Scan(&s.IDSiswa, &s.NISN, &s.NamaSiswa, &s.TglSiswa, &s.Alamat, &s.NoHPOrtu, &s.FotoSiswa, &kid, &kn, &kw, &s.SudahNilai); err != nil {
		return nil, err
	}
	if kid.Valid {
		id := kid.Int64
		s.IDKelas = &id
		s.Kelas = &kelasRef{IDKelas: id, NamaKelas: kn, WaliKelas: kw}
	}
	s.FotoURL = a.mediaURL(folderSiswa, s.FotoSiswa)
	return &s, nil
}

func (a *App) siswaByNISN(r *http.Request, nisn string) (*siswaRow, error) {
	s, err := a.scanSiswa(a.db.QueryRowContext(r.Context(), siswaSelect+` WHERE s.nisn::text = $1 LIMIT 1`, nisn))
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	return s, err
}

func (a *App) waliKelasIDs(r *http.Request, c *Claims) ([]int64, error) {
	if c == nil || c.Role != "guru" {
		return nil, nil
	}
	rows, err := a.db.QueryContext(r.Context(), `SELECT id_kelas FROM kelas WHERE wali_kelas = $1`, c.Name)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	ids := []int64{}
	for rows.Next() {
		var id int64
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		ids = append(ids, id)
	}
	return ids, rows.Err()
}

func inClause(col string, start int, ids []int64) (string, []any) {
	if len(ids) == 0 {
		return "FALSE", nil
	}
	ph := make([]string, len(ids))
	args := make([]any, len(ids))
	for i, id := range ids {
		ph[i] = "$" + strconv.Itoa(start+i)
		args[i] = id
	}
	return col + " IN (" + strings.Join(ph, ",") + ")", args
}

// kelasDiajarIDs: kelas yang diampu guru — sebagai wali kelas ATAU yang ada di jadwal mengajarnya.
// Dipakai untuk menentukan siswa yang boleh dilihat/ditambah/diubah guru. (Nilai tetap khusus wali kelas.)
func (a *App) kelasDiajarIDs(r *http.Request, c *Claims) ([]int64, error) {
	if c == nil || c.Role != "guru" {
		return nil, nil
	}
	rows, err := a.db.QueryContext(r.Context(), `SELECT id_kelas FROM kelas WHERE wali_kelas = $1
		UNION SELECT kelas_id FROM jadwal WHERE guru_id = $2`, c.Name, c.ID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	ids := []int64{}
	for rows.Next() {
		var id int64
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		ids = append(ids, id)
	}
	return ids, rows.Err()
}

// guruBolehKelas menambahkan error validasi bila guru memakai kelas di luar kelas yang ia ajar.
func (a *App) guruBolehKelas(r *http.Request, v *validator, kelasID int64) error {
	c := claimsOf(r)
	if c == nil || c.Role != "guru" || kelasID <= 0 || v.bad() {
		return nil
	}
	ids, err := a.kelasDiajarIDs(r, c)
	if err != nil {
		return err
	}
	if !containsID(ids, kelasID) {
		v.add("id_kelas", "Anda hanya dapat mengelola siswa di kelas yang Anda ajar.")
	}
	return nil
}

// GET /api/kelas-saya — daftar kelas untuk form siswa (admin: semua kelas; guru: kelas yang ia ajar).
func (a *App) kelasSaya(w http.ResponseWriter, r *http.Request) {
	c := claimsOf(r)
	q := `SELECT id_kelas, nama_kelas, COALESCE(wali_kelas,'') FROM kelas`
	var args []any
	if c.Role == "guru" {
		ids, err := a.kelasDiajarIDs(r, c)
		if err != nil {
			serverError(w, err)
			return
		}
		cond, a2 := inClause("id_kelas", 1, ids)
		q += " WHERE " + cond
		args = a2
	}
	q += " ORDER BY nama_kelas"

	rows, err := a.db.QueryContext(r.Context(), q, args...)
	if err != nil {
		serverError(w, err)
		return
	}
	defer rows.Close()
	out := []M{}
	for rows.Next() {
		var id int64
		var n, wali string
		if err := rows.Scan(&id, &n, &wali); err != nil {
			serverError(w, err)
			return
		}
		out = append(out, M{"id_kelas": id, "nama_kelas": n, "wali_kelas": nullIfEmpty(wali)})
	}
	if err := rows.Err(); err != nil {
		serverError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, out)
}

func containsID(ids []int64, id int64) bool {
	for _, x := range ids {
		if x == id {
			return true
		}
	}
	return false
}

func (a *App) siswaList(w http.ResponseWriter, r *http.Request) {
	c := claimsOf(r)
	q := siswaSelect
	var args []any

	if c.Role == "guru" {
		ids, err := a.kelasDiajarIDs(r, c)
		if err != nil {
			serverError(w, err)
			return
		}
		cond, a2 := inClause("s.id_kelas", 1, ids)
		q += " WHERE " + cond
		args = a2
	}
	q += " ORDER BY s.nama_siswa"

	rows, err := a.db.QueryContext(r.Context(), q, args...)
	if err != nil {
		serverError(w, err)
		return
	}
	defer rows.Close()

	out := []*siswaRow{}
	for rows.Next() {
		s, err := a.scanSiswa(rows)
		if err != nil {
			serverError(w, err)
			return
		}
		out = append(out, s)
	}
	if err := rows.Err(); err != nil {
		serverError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, out)
}

func (a *App) siswaShow(w http.ResponseWriter, r *http.Request) {
	id, valid := pathID(r)
	if !valid {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	s, err := a.scanSiswa(a.db.QueryRowContext(r.Context(), siswaSelect+` WHERE s.id_siswa = $1`, id))
	if errors.Is(err, sql.ErrNoRows) {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	if err != nil {
		serverError(w, err)
		return
	}
	if c := claimsOf(r); c.Role == "guru" {
		ids, err := a.kelasDiajarIDs(r, c)
		if err != nil {
			serverError(w, err)
			return
		}
		if s.IDKelas == nil || !containsID(ids, *s.IDKelas) {
			fail(w, http.StatusNotFound, "Data tidak ditemukan")
			return
		}
	}
	writeJSON(w, http.StatusOK, s)
}

type siswaForm struct {
	NISN, Nama, Tanggal, Alamat, NoHP string
	IDKelas                           int64
}

func (a *App) readSiswaForm(r *http.Request, v *validator) siswaForm {
	f := siswaForm{
		NISN:    v.required("nisn", "NISN", r.FormValue("nisn")),
		Nama:    v.required("nama", "Nama", r.FormValue("nama")),
		Tanggal: v.required("tanggal_lahir", "Tanggal lahir", r.FormValue("tanggal_lahir")),
		Alamat:  v.required("alamat", "Alamat", r.FormValue("alamat")),
		NoHP:    v.required("nohp", "No. HP orang tua", r.FormValue("nohp")),
	}
	v.max("nisn", "NISN", f.NISN, 20)
	v.max("nama", "Nama", f.Nama, 100)
	v.max("nohp", "No. HP orang tua", f.NoHP, 15)
	v.date("tanggal_lahir", "Tanggal lahir", f.Tanggal)

	kid, err := strconv.ParseInt(strings.TrimSpace(r.FormValue("id_kelas")), 10, 64)
	if err != nil || kid <= 0 {
		v.add("id_kelas", "Kelas wajib diisi.")
	} else {
		f.IDKelas = kid
	}
	return f
}

func (a *App) siswaChecks(r *http.Request, v *validator, f siswaForm, exceptID int64) error {
	if v.bad() {
		return nil
	}
	var taken, kelasOK bool
	if err := a.db.QueryRowContext(r.Context(), `SELECT EXISTS(SELECT 1 FROM siswa WHERE nisn::text = $1 AND id_siswa <> $2)`, f.NISN, exceptID).Scan(&taken); err != nil {
		return err
	}
	if err := a.db.QueryRowContext(r.Context(), `SELECT EXISTS(SELECT 1 FROM kelas WHERE id_kelas = $1)`, f.IDKelas).Scan(&kelasOK); err != nil {
		return err
	}
	if taken {
		v.add("nisn", "NISN sudah terdaftar.")
	}
	if !kelasOK {
		v.add("id_kelas", "Kelas tidak valid.")
	}
	return nil
}

func (a *App) siswaStore(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, 14<<20)
	if err := r.ParseMultipartForm(14 << 20); err != nil {
		fail(w, http.StatusBadRequest, "Form tidak valid atau file terlalu besar.")
		return
	}
	v := newValidator()
	f := a.readSiswaForm(r, v)
	if err := a.siswaChecks(r, v, f, 0); err != nil {
		serverError(w, err)
		return
	}
	if err := a.guruBolehKelas(r, v, f.IDKelas); err != nil {
		serverError(w, err)
		return
	}
	if v.bad() {
		v.respond(w)
		return
	}

	foto, _, err := a.imageFromForm(r, "foto", folderSiswa, 800, 82)
	if err != nil {
		v.add("foto", err.Error())
		v.respond(w)
		return
	}

	var id int64
	err = a.db.QueryRowContext(r.Context(), `INSERT INTO siswa (nisn, nama_siswa, tgll_siswa, alamat, nohp_ortu, foto_siswa, id_kelas)
		VALUES ($1, $2, $3::date, $4, $5, $6, $7) RETURNING id_siswa`,
		f.NISN, f.Nama, f.Tanggal, f.Alamat, f.NoHP, nullIfEmpty(foto), f.IDKelas).Scan(&id)
	if err != nil {
		serverError(w, err)
		return
	}
	a.cache.Flush("siswa")

	s, _ := a.scanSiswa(a.db.QueryRowContext(r.Context(), siswaSelect+` WHERE s.id_siswa = $1`, id))
	a.catat(r, "tambah", "siswa", f.Nama)
	created(w, "Data siswa berhasil ditambahkan", M{"data": s})
}

func nullIfEmpty(s string) any {
	if s == "" {
		return nil
	}
	return s
}

func (a *App) siswaUpdate(w http.ResponseWriter, r *http.Request) {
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

	old, err := a.scanSiswa(a.db.QueryRowContext(r.Context(), siswaSelect+` WHERE s.id_siswa = $1`, id))
	if errors.Is(err, sql.ErrNoRows) {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	if err != nil {
		serverError(w, err)
		return
	}

	v := newValidator()
	f := a.readSiswaForm(r, v)
	if err := a.siswaChecks(r, v, f, id); err != nil {
		serverError(w, err)
		return
	}
	// Guru hanya boleh mengubah siswa di kelas yang ia ajar, dan hanya memindahkan ke kelas yang ia ajar
	if c := claimsOf(r); c != nil && c.Role == "guru" {
		ids, err := a.kelasDiajarIDs(r, c)
		if err != nil {
			serverError(w, err)
			return
		}
		if old.IDKelas == nil || !containsID(ids, *old.IDKelas) {
			fail(w, http.StatusForbidden, "Anda hanya dapat mengubah siswa di kelas yang Anda ajar.")
			return
		}
		if err := a.guruBolehKelas(r, v, f.IDKelas); err != nil {
			serverError(w, err)
			return
		}
	}
	if v.bad() {
		v.respond(w)
		return
	}

	newFoto, uploaded, err := a.imageFromForm(r, "foto", folderSiswa, 800, 82)
	if err != nil {
		v.add("foto", err.Error())
		v.respond(w)
		return
	}
	foto := old.FotoSiswa
	if uploaded {
		foto = newFoto
	}

	tx, err := a.db.BeginTx(r.Context(), nil)
	if err != nil {
		serverError(w, err)
		return
	}
	defer tx.Rollback()

	if _, err = tx.ExecContext(r.Context(), `UPDATE siswa SET nisn=$1, nama_siswa=$2, tgll_siswa=$3::date, alamat=$4, nohp_ortu=$5, foto_siswa=$6, id_kelas=$7 WHERE id_siswa=$8`,
		f.NISN, f.Nama, f.Tanggal, f.Alamat, f.NoHP, nullIfEmpty(foto), f.IDKelas, id); err != nil {
		serverError(w, err)
		return
	}

	if old.IDKelas == nil || *old.IDKelas != f.IDKelas {
		if _, err = tx.ExecContext(r.Context(), `UPDATE rekap_nilai SET id_kelas = $1 WHERE id_siswa = $2`, f.IDKelas, id); err != nil {
			serverError(w, err)
			return
		}
	}
	if err = tx.Commit(); err != nil {
		serverError(w, err)
		return
	}

	if uploaded {
		a.deleteImage(folderSiswa, old.FotoSiswa)
	}
	a.cache.Flush("siswa")

	s, _ := a.scanSiswa(a.db.QueryRowContext(r.Context(), siswaSelect+` WHERE s.id_siswa = $1`, id))
	a.catat(r, "ubah", "siswa", f.Nama)
	ok(w, "Data siswa berhasil diperbarui", M{"data": s})
}

func (a *App) siswaDelete(w http.ResponseWriter, r *http.Request) {
	id, valid := pathID(r)
	if !valid {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	var foto string
	err := a.db.QueryRowContext(r.Context(), `SELECT COALESCE(foto_siswa,'') FROM siswa WHERE id_siswa = $1`, id).Scan(&foto)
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
	if _, err = tx.ExecContext(r.Context(), `DELETE FROM rekap_nilai WHERE id_siswa = $1`, id); err != nil {
		serverError(w, err)
		return
	}
	if _, err = tx.ExecContext(r.Context(), `DELETE FROM siswa WHERE id_siswa = $1`, id); err != nil {
		serverError(w, err)
		return
	}
	if err = tx.Commit(); err != nil {
		serverError(w, err)
		return
	}

	a.deleteImage(folderSiswa, foto)
	a.cache.Flush("siswa")
	a.catat(r, "hapus", "siswa", "id "+strconv.FormatInt(id, 10))
	ok(w, "Data siswa berhasil dihapus", nil)
}

func (a *App) siswaSaya(w http.ResponseWriter, r *http.Request) {
	c := claimsOf(r)
	s, err := a.scanSiswa(a.db.QueryRowContext(r.Context(), siswaSelect+` WHERE s.id_siswa = $1`, c.ID))
	if errors.Is(err, sql.ErrNoRows) {
		fail(w, http.StatusNotFound, "Data siswa tidak ditemukan")
		return
	}
	if err != nil {
		serverError(w, err)
		return
	}

	rows, err := a.db.QueryContext(r.Context(), `SELECT m.mapel, n.nilai, n.nilai_tugas, n.nilai_uts, n.nilai_uas FROM rekap_nilai n JOIN mapel m ON m.id_mapel = n.id_mapel
		WHERE n.id_siswa = $1 ORDER BY m.mapel`, c.ID)
	if err != nil {
		serverError(w, err)
		return
	}
	defer rows.Close()

	type nilaiItem struct {
		Mapel string `json:"mata_pelajaran"`
		Nilai int    `json:"nilai"`
		Tugas any    `json:"tugas"`
		UTS   any    `json:"uts"`
		UAS   any    `json:"uas"`

		Predikat  string `json:"predikat"`
		Deskripsi string `json:"deskripsi"`
	}
	list := []nilaiItem{}
	sum := 0
	for rows.Next() {
		var it nilaiItem
		var nt, nu, na sql.NullInt64
		if err := rows.Scan(&it.Mapel, &it.Nilai, &nt, &nu, &na); err != nil {
			serverError(w, err)
			return
		}
		it.Tugas, it.UTS, it.UAS = nullableInt(nt), nullableInt(nu), nullableInt(na)
		sum += it.Nilai
		list = append(list, it)
	}
	if err := rows.Err(); err != nil {
		serverError(w, err)
		return
	}

	skala, desk, err := a.ambilSkala(r.Context())
	if err != nil {
		serverError(w, err)
		return
	}
	for i := range list {
		p := skala.predikat(list[i].Nilai)
		list[i].Predikat, list[i].Deskripsi = p, desk[p]
	}

	var rata, rataPredikat any
	if len(list) > 0 {
		rata = float64(int(float64(sum)/float64(len(list))*10+0.5)) / 10
		rataPredikat = skala.predikat(int(float64(sum)/float64(len(list)) + 0.5))
	}

	ta, sm, err := a.periodeAktif(r.Context())
	if err != nil {
		serverError(w, err)
		return
	}
	var catatan string
	if err := a.db.QueryRowContext(r.Context(), `SELECT COALESCE(catatan,'') FROM catatan_wali WHERE id_siswa = $1 AND tahun_ajaran = $2 AND semester = $3`,
		c.ID, ta, sm).Scan(&catatan); err != nil && !errors.Is(err, sql.ErrNoRows) {
		serverError(w, err)
		return
	}

	var peringkat any
	dinilai := 0
	if s.IDKelas != nil && len(list) > 0 {
		prow, err := a.db.QueryContext(r.Context(), `SELECT id_siswa FROM rekap_nilai WHERE id_kelas = $1
			GROUP BY id_siswa ORDER BY AVG(nilai) DESC, id_siswa`, *s.IDKelas)
		if err != nil {
			serverError(w, err)
			return
		}
		defer prow.Close()
		pos := 0
		for prow.Next() {
			var sid int64
			if err := prow.Scan(&sid); err != nil {
				serverError(w, err)
				return
			}
			pos++
			if sid == c.ID {
				peringkat = pos
			}
		}
		dinilai = pos
	}

	writeJSON(w, http.StatusOK, M{
		"status": "success", "siswa": s, "nilai": list,
		"rata_rata": rata, "rata_predikat": rataPredikat, "peringkat": peringkat, "jumlah_dinilai": dinilai,
		"skala":        M{"a": skala.A, "b": skala.B, "c": skala.C, "deskripsi": M{"A": desk["A"], "B": desk["B"], "C": desk["C"], "D": desk["D"]}},
		"catatan_wali": catatan, "periode": M{"tahun_ajaran": ta, "semester": sm},
	})
}
