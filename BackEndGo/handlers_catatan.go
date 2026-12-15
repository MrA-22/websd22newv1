package main

import (
	"database/sql"
	"errors"
	"net/http"
	"strconv"
	"strings"
	"time"
)

// siswaBolehDiakses: admin bebas; guru hanya siswa di kelas yang ia ajar.
func (a *App) siswaBolehDiakses(r *http.Request, idSiswa int64) (exists bool, allowed bool, err error) {
	var kelas sql.NullInt64
	err = a.db.QueryRowContext(r.Context(), `SELECT id_kelas FROM siswa WHERE id_siswa = $1`, idSiswa).Scan(&kelas)
	if errors.Is(err, sql.ErrNoRows) {
		return false, false, nil
	}
	if err != nil {
		return false, false, err
	}
	c := claimsOf(r)
	if c.Role != "guru" {
		return true, true, nil
	}
	ids, err := a.kelasDiajarIDs(r, c)
	if err != nil {
		return true, false, err
	}
	return true, kelas.Valid && containsID(ids, kelas.Int64), nil
}

func catatanRows(rows *sql.Rows) ([]M, error) {
	defer rows.Close()
	out := []M{}
	for rows.Next() {
		var id int64
		var isi, oleh, peran string
		var dibuat time.Time
		if err := rows.Scan(&id, &isi, &oleh, &peran, &dibuat); err != nil {
			return nil, err
		}
		out = append(out, M{"id": id, "isi": isi, "dibuat_oleh": oleh, "peran": peran, "dibuat": dibuat.Format(time.RFC3339)})
	}
	return out, rows.Err()
}

// GET /api/catatan?id_siswa=
func (a *App) catatanList(w http.ResponseWriter, r *http.Request) {
	id := queryInt(r, "id_siswa")
	exists, allowed, err := a.siswaBolehDiakses(r, id)
	if err != nil {
		serverError(w, err)
		return
	}
	if !exists || !allowed {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	rows, err := a.db.QueryContext(r.Context(), `SELECT id, isi, COALESCE(dibuat_oleh,''), COALESCE(peran,''), dibuat FROM catatan_siswa WHERE id_siswa = $1 ORDER BY id DESC LIMIT 100`, id)
	if err != nil {
		serverError(w, err)
		return
	}
	out, err := catatanRows(rows)
	if err != nil {
		serverError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, out)
}

// POST /api/catatan {id_siswa, isi}
func (a *App) catatanStore(w http.ResponseWriter, r *http.Request) {
	var in struct {
		IDSiswa int64  `json:"id_siswa"`
		Isi     string `json:"isi"`
	}
	if err := decodeJSON(r, &in); err != nil {
		fail(w, http.StatusBadRequest, "Permintaan tidak valid.")
		return
	}
	v := newValidator()
	in.Isi = v.required("isi", "Catatan", in.Isi)
	v.max("isi", "Catatan", in.Isi, 1000)
	if v.bad() {
		v.respond(w)
		return
	}
	exists, allowed, err := a.siswaBolehDiakses(r, in.IDSiswa)
	if err != nil {
		serverError(w, err)
		return
	}
	if !exists || !allowed {
		fail(w, http.StatusForbidden, "Anda hanya dapat memberi catatan untuk siswa di kelas yang Anda ajar.")
		return
	}
	c := claimsOf(r)
	var id int64
	if err := a.db.QueryRowContext(r.Context(), `INSERT INTO catatan_siswa (id_siswa, isi, dibuat_oleh, peran) VALUES ($1,$2,$3,$4) RETURNING id`,
		in.IDSiswa, in.Isi, c.Name, c.Role).Scan(&id); err != nil {
		serverError(w, err)
		return
	}
	a.catat(r, "tambah", "catatan siswa", "siswa id "+strconv.FormatInt(in.IDSiswa, 10))
	created(w, "Catatan disimpan", M{"data": M{"id": id}})
}

// DELETE /api/catatan/{id} — admin, atau guru pembuat catatan.
func (a *App) catatanDelete(w http.ResponseWriter, r *http.Request) {
	id, valid := pathID(r)
	if !valid {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	c := claimsOf(r)
	q := `DELETE FROM catatan_siswa WHERE id = $1`
	args := []any{id}
	if c.Role != "admin" {
		q += ` AND dibuat_oleh = $2 AND peran = 'guru'`
		args = append(args, c.Name)
	}
	res, err := a.db.ExecContext(r.Context(), q, args...)
	if err != nil {
		serverError(w, err)
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		fail(w, http.StatusNotFound, "Data tidak ditemukan atau bukan catatan Anda.")
		return
	}
	a.catat(r, "hapus", "catatan siswa", "id "+strconv.FormatInt(id, 10))
	ok(w, "Catatan dihapus", nil)
}

// GET /api/catatan-saya — portal orang tua.
func (a *App) catatanSaya(w http.ResponseWriter, r *http.Request) {
	rows, err := a.db.QueryContext(r.Context(), `SELECT id, isi, COALESCE(dibuat_oleh,''), COALESCE(peran,''), dibuat FROM catatan_siswa WHERE id_siswa = $1 ORDER BY id DESC LIMIT 30`, claimsOf(r).ID)
	if err != nil {
		serverError(w, err)
		return
	}
	out, err := catatanRows(rows)
	if err != nil {
		serverError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, out)
}

// GET /api/jadwal-saya — guru: jadwal mengajarnya; orang tua: jadwal kelas anaknya.
func (a *App) jadwalSaya(w http.ResponseWriter, r *http.Request) {
	c := claimsOf(r)
	q := jadwalSelect + ` WHERE `
	if c.Role == "guru" {
		q += `j.guru_id = $1`
	} else {
		q += `j.kelas_id = (SELECT id_kelas FROM siswa WHERE id_siswa = $1)`
	}
	q += ` ORDER BY CASE j.hari WHEN 'Senin' THEN 1 WHEN 'Selasa' THEN 2 WHEN 'Rabu' THEN 3 WHEN 'Kamis' THEN 4 WHEN 'Jumat' THEN 5 WHEN 'Sabtu' THEN 6 ELSE 7 END, j.jam_mulai`

	rows, err := a.db.QueryContext(r.Context(), q, c.ID)
	if err != nil {
		serverError(w, err)
		return
	}
	defer rows.Close()
	out := []M{}
	for rows.Next() {
		row, err := scanJadwal(rows, true)
		if err != nil {
			serverError(w, err)
			return
		}
		out = append(out, row)
	}
	if err := rows.Err(); err != nil {
		serverError(w, err)
		return
	}
	hari := hariList[(int(time.Now().In(a.loc).Weekday())+6)%7]
	writeJSON(w, http.StatusOK, M{"hari": hari, "data": out})
}

var _ = strings.TrimSpace
