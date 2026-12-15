package main

import (
	"crypto/subtle"
	"database/sql"
	"net/http"
	"regexp"
	"strings"
	"time"

	"golang.org/x/crypto/bcrypt"
)

var bcryptRe = regexp.MustCompile(`^\$2[aby]\$`)

func hashPassword(p string) (string, error) {
	h, err := bcrypt.GenerateFromPassword([]byte(p), 10)
	return string(h), err
}

func samePlain(a, b string) bool {
	return a != "" && subtle.ConstantTimeCompare([]byte(a), []byte(b)) == 1
}

func checkStored(stored, input string) bool {
	if bcryptRe.MatchString(stored) {
		return bcrypt.CompareHashAndPassword([]byte(stored), []byte(input)) == nil
	}
	return samePlain(stored, input)
}

func defaultSandiSiswa(tgl string) string {
	if len(tgl) < 10 {
		return ""
	}
	t, err := time.Parse("2006-01-02", tgl[:10])
	if err != nil {
		return ""
	}
	return t.Format("02012006")
}

func (a *App) issue(role string, id int64, name string) (string, int) {
	ttl := time.Duration(a.cfg.TokenTTLHour) * time.Hour
	tok := issueToken(a.cfg.Secret, Claims{Role: role, ID: id, Name: name, Exp: time.Now().Add(ttl).Unix()})
	return tok, int(ttl.Seconds())
}

func (a *App) loginOK(w http.ResponseWriter, r *http.Request, role string, id int64, name string, data any) {
	tok, ttl := a.issue(role, id, name)
	a.catatSebagai(role, name, r, "login", "akun", "")
	writeJSON(w, http.StatusOK, M{"status": "success", "role": role, "token": tok, "expires_in": ttl, "data": data})
}

func (a *App) login(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Username string `json:"username"`
		Password string `json:"password"`
		Portal   string `json:"portal"`
	}
	if err := decodeJSON(r, &in); err != nil {
		fail(w, http.StatusBadRequest, "Permintaan tidak valid.")
		return
	}
	in.Username = strings.TrimSpace(in.Username)
	orangTua := strings.EqualFold(in.Portal, "orangtua")

	if in.Username == "" {
		if orangTua {
			fail(w, http.StatusUnprocessableEntity, "NISN wajib diisi.")
		} else {
			fail(w, http.StatusUnprocessableEntity, "Username wajib diisi.")
		}
		return
	}
	if in.Password == "" {
		fail(w, http.StatusUnprocessableEntity, "Sandi wajib diisi.")
		return
	}

	portal := "staff"
	if orangTua {
		portal = "ortu"
	}
	kunci := kunciAkun(portal, in.Username)
	sisa, err := a.akunTerkunci(r.Context(), kunci)
	if err != nil {
		serverError(w, err)
		return
	}
	if sisa > 0 {
		kirimTerkunci(w, sisa)
		return
	}

	if orangTua {
		a.loginOrangTua(w, r, in.Username, in.Password, kunci)
		return
	}
	a.loginStaff(w, r, in.Username, in.Password, kunci)
}

func (a *App) loginStaff(w http.ResponseWriter, r *http.Request, username, password, kunci string) {
	ctx := r.Context()

	var id int64
	var uname, stored string
	err := a.db.QueryRowContext(ctx, `SELECT id, username, password FROM admin WHERE username = $1`, username).Scan(&id, &uname, &stored)
	if err == nil {
		match := checkStored(stored, password)
		if match && !bcryptRe.MatchString(stored) {
			if h, herr := hashPassword(password); herr == nil {
				_, _ = a.db.ExecContext(ctx, `UPDATE admin SET password = $1 WHERE id = $2`, h, id)
			}
		}
		if match {
			a.resetGagalLogin(ctx, kunci)
			a.loginOK(w, r, "admin", id, uname, M{"id": id, "username": uname})
			return
		}
	} else if err != sql.ErrNoRows {
		serverError(w, err)
		return
	}

	type cand struct {
		id          int64
		stored, nip string
	}
	rows, err := a.db.QueryContext(ctx, `SELECT id_guru, COALESCE(password,''), COALESCE(nuptk::text,'') FROM guru WHERE nama_guru = $1 OR nuptk::text = $1`, username)
	if err != nil {
		serverError(w, err)
		return
	}
	cands := []cand{}
	for rows.Next() {
		var c cand
		if err := rows.Scan(&c.id, &c.stored, &c.nip); err != nil {
			rows.Close()
			serverError(w, err)
			return
		}
		cands = append(cands, c)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		serverError(w, err)
		return
	}

	for _, c := range cands {
		match := false
		if c.stored != "" {
			match = checkStored(c.stored, password)
		} else {
			match = samePlain(c.nip, password)
		}
		if !match {
			continue
		}
		g, gerr := a.scanGuru(a.db.QueryRowContext(ctx, `SELECT `+guruCols+` FROM guru WHERE id_guru = $1`, c.id))
		if gerr != nil {
			serverError(w, gerr)
			return
		}
		a.resetGagalLogin(ctx, kunci)
		a.loginOK(w, r, "guru", g.IDGuru, g.NamaGuru, g)
		return
	}

	a.gagalLogin(w, r, kunci, username, "Username atau password salah.")
}

func (a *App) loginOrangTua(w http.ResponseWriter, r *http.Request, nisn, password, kunci string) {
	s, err := a.siswaByNISN(r, nisn)
	if err != nil {
		serverError(w, err)
		return
	}
	if s == nil {
		a.gagalLogin(w, r, kunci, nisn, "NISN atau sandi salah.")
		return
	}

	var stored string
	if err := a.db.QueryRowContext(r.Context(), `SELECT COALESCE(password,'') FROM siswa WHERE id_siswa = $1`, s.IDSiswa).Scan(&stored); err != nil {
		serverError(w, err)
		return
	}

	match := false
	if stored != "" {
		match = checkStored(stored, password)
	} else {
		match = samePlain(defaultSandiSiswa(s.TglSiswa), password)
	}
	if !match {
		a.gagalLogin(w, r, kunci, nisn, "NISN atau sandi salah.")
		return
	}
	a.resetGagalLogin(r.Context(), kunci)
	a.loginOK(w, r, "siswa", s.IDSiswa, s.NamaSiswa, s)
}

func (a *App) me(w http.ResponseWriter, r *http.Request) {
	c := claimsOf(r)
	writeJSON(w, http.StatusOK, M{"status": "success", "role": c.Role, "id": c.ID, "name": c.Name})
}
