package main

import (
	"strconv"
	"database/sql"
	"errors"
	"net/http"
	"strings"
)

func validPassword(v *validator, field, pw string) {
	if pw == "" {
		v.add(field, "Sandi wajib diisi.")
		return
	}
	if len([]rune(pw)) < 6 {
		v.add(field, "Sandi minimal 6 karakter.")
	}
	if len(pw) > 72 {
		v.add(field, "Sandi maksimal 72 karakter.")
	}
}

func (a *App) akunAdminList(w http.ResponseWriter, r *http.Request) {
	rows, err := a.db.QueryContext(r.Context(), `SELECT id, username FROM admin ORDER BY username`)
	if err != nil {
		serverError(w, err)
		return
	}
	defer rows.Close()
	out := []M{}
	for rows.Next() {
		var id int64
		var u string
		if err := rows.Scan(&id, &u); err != nil {
			serverError(w, err)
			return
		}
		out = append(out, M{"id": id, "username": u})
	}
	if err := rows.Err(); err != nil {
		serverError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, out)
}

func (a *App) adminUsernameTaken(r *http.Request, username string, exceptID int64) (bool, error) {
	var taken bool
	err := a.db.QueryRowContext(r.Context(), `SELECT EXISTS(SELECT 1 FROM admin WHERE lower(username) = lower($1) AND id <> $2)`, username, exceptID).Scan(&taken)
	return taken, err
}

func (a *App) akunAdminStore(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Username string `json:"username"`
		Password string `json:"password"`
	}
	if err := decodeJSON(r, &in); err != nil {
		fail(w, http.StatusBadRequest, "Permintaan tidak valid.")
		return
	}
	v := newValidator()
	u := v.required("username", "Username", in.Username)
	v.max("username", "Username", u, 50)
	if strings.ContainsAny(u, " \t") {
		v.add("username", "Username tidak boleh mengandung spasi.")
	}
	validPassword(v, "password", in.Password)
	if !v.bad() {
		taken, err := a.adminUsernameTaken(r, u, 0)
		if err != nil {
			serverError(w, err)
			return
		}
		if taken {
			v.add("username", "Username sudah dipakai.")
		}
	}
	if v.bad() {
		v.respond(w)
		return
	}
	h, err := hashPassword(in.Password)
	if err != nil {
		serverError(w, err)
		return
	}
	var id int64
	if err := a.db.QueryRowContext(r.Context(), `INSERT INTO admin (username, password) VALUES ($1, $2) RETURNING id`, u, h).Scan(&id); err != nil {
		serverError(w, err)
		return
	}
	a.catat(r, "tambah", "akun admin", u)
	created(w, "Akun admin berhasil dibuat", M{"data": M{"id": id, "username": u}})
}

func (a *App) akunAdminUpdate(w http.ResponseWriter, r *http.Request) {
	id, valid := pathID(r)
	if !valid {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	var in struct {
		Username *string `json:"username"`
		Password *string `json:"password"`
	}
	if err := decodeJSON(r, &in); err != nil {
		fail(w, http.StatusBadRequest, "Permintaan tidak valid.")
		return
	}

	var current string
	err := a.db.QueryRowContext(r.Context(), `SELECT username FROM admin WHERE id = $1`, id).Scan(&current)
	if errors.Is(err, sql.ErrNoRows) {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	if err != nil {
		serverError(w, err)
		return
	}

	newName := current
	changePass := in.Password != nil && *in.Password != ""
	v := newValidator()
	if in.Username != nil {
		newName = v.required("username", "Username", *in.Username)
		v.max("username", "Username", newName, 50)
		if strings.ContainsAny(newName, " \t") {
			v.add("username", "Username tidak boleh mengandung spasi.")
		}
	}
	if changePass {
		validPassword(v, "password", *in.Password)
	}
	if !v.bad() && newName != current {
		taken, err := a.adminUsernameTaken(r, newName, id)
		if err != nil {
			serverError(w, err)
			return
		}
		if taken {
			v.add("username", "Username sudah dipakai.")
		}
	}
	if v.bad() {
		v.respond(w)
		return
	}
	if newName == current && !changePass {
		fail(w, http.StatusUnprocessableEntity, "Tidak ada perubahan yang disimpan.")
		return
	}

	if newName != current {
		if _, err := a.db.ExecContext(r.Context(), `UPDATE admin SET username = $1 WHERE id = $2`, newName, id); err != nil {
			serverError(w, err)
			return
		}
	}
	if changePass {
		h, err := hashPassword(*in.Password)
		if err != nil {
			serverError(w, err)
			return
		}
		if _, err := a.db.ExecContext(r.Context(), `UPDATE admin SET password = $1 WHERE id = $2`, h, id); err != nil {
			serverError(w, err)
			return
		}
	}
	a.catat(r, "ubah", "akun admin", newName)
	ok(w, "Akun admin berhasil diperbarui", M{"data": M{"id": id, "username": newName}})
}

func (a *App) akunAdminDelete(w http.ResponseWriter, r *http.Request) {
	id, valid := pathID(r)
	if !valid {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	if c := claimsOf(r); c.ID == id {
		fail(w, http.StatusUnprocessableEntity, "Anda tidak dapat menghapus akun yang sedang dipakai.")
		return
	}
	var total int
	if err := a.db.QueryRowContext(r.Context(), `SELECT COUNT(*) FROM admin`).Scan(&total); err != nil {
		serverError(w, err)
		return
	}
	if total <= 1 {
		fail(w, http.StatusUnprocessableEntity, "Minimal harus ada satu akun admin.")
		return
	}
	res, err := a.db.ExecContext(r.Context(), `DELETE FROM admin WHERE id = $1`, id)
	if err != nil {
		serverError(w, err)
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	a.catat(r, "hapus", "akun admin", "id "+strconv.FormatInt(id, 10))
	ok(w, "Akun admin berhasil dihapus", nil)
}

func (a *App) akunGuruList(w http.ResponseWriter, r *http.Request) {
	rows, err := a.db.QueryContext(r.Context(), `SELECT id_guru, nama_guru, COALESCE(nuptk::text,''), COALESCE(mengajar,''), COALESCE(foto_guru,''), COALESCE(password,'') <> ''
		FROM guru ORDER BY nama_guru`)
	if err != nil {
		serverError(w, err)
		return
	}
	defer rows.Close()
	out := []M{}
	for rows.Next() {
		var id int64
		var nama, nuptk, mengajar, foto string
		var punya bool
		if err := rows.Scan(&id, &nama, &nuptk, &mengajar, &foto, &punya); err != nil {
			serverError(w, err)
			return
		}
		out = append(out, M{"id": id, "nama": nama, "nuptk": nuptk, "mengajar": mengajar, "foto_url": a.mediaURL(folderGuru, foto), "punya_sandi": punya})
	}
	if err := rows.Err(); err != nil {
		serverError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, out)
}

func (a *App) akunSiswaList(w http.ResponseWriter, r *http.Request) {
	rows, err := a.db.QueryContext(r.Context(), `SELECT s.id_siswa, s.nama_siswa, COALESCE(s.nisn::text,''), s.id_kelas, COALESCE(k.nama_kelas,''), COALESCE(s.password,'') <> ''
		FROM siswa s LEFT JOIN kelas k ON k.id_kelas = s.id_kelas ORDER BY s.nama_siswa`)
	if err != nil {
		serverError(w, err)
		return
	}
	defer rows.Close()
	out := []M{}
	for rows.Next() {
		var id int64
		var kid sql.NullInt64
		var nama, nisn, kelas string
		var punya bool
		if err := rows.Scan(&id, &nama, &nisn, &kid, &kelas, &punya); err != nil {
			serverError(w, err)
			return
		}
		out = append(out, M{"id": id, "nama": nama, "nisn": nisn, "id_kelas": nullableInt(kid), "kelas": kelas, "punya_sandi": punya})
	}
	if err := rows.Err(); err != nil {
		serverError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, out)
}

func (a *App) akunSetSandi(table, idCol string) http.HandlerFunc {
	query := `UPDATE ` + table + ` SET password = $1 WHERE ` + idCol + ` = $2`
	return func(w http.ResponseWriter, r *http.Request) {
		id, valid := pathID(r)
		if !valid {
			fail(w, http.StatusNotFound, "Data tidak ditemukan")
			return
		}
		var in struct {
			Password string `json:"password"`
			Reset    bool   `json:"reset"`
		}
		if err := decodeJSON(r, &in); err != nil {
			fail(w, http.StatusBadRequest, "Permintaan tidak valid.")
			return
		}

		var value any
		if !in.Reset {
			v := newValidator()
			validPassword(v, "password", in.Password)
			if v.bad() {
				v.respond(w)
				return
			}
			h, err := hashPassword(in.Password)
			if err != nil {
				serverError(w, err)
				return
			}
			value = h
		}

		res, err := a.db.ExecContext(r.Context(), query, value, id)
		if err != nil {
			serverError(w, err)
			return
		}
		if n, _ := res.RowsAffected(); n == 0 {
			fail(w, http.StatusNotFound, "Data tidak ditemukan")
			return
		}
		if in.Reset {
			ok(w, "Sandi dikembalikan ke sandi awal", M{"punya_sandi": false})
			return
		}
		ok(w, "Sandi berhasil disimpan", M{"punya_sandi": true})
	}
}
