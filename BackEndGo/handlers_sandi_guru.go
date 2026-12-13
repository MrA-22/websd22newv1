package main

import (
	"crypto/subtle"
	"database/sql"
	"errors"
	"net/http"
	"strings"
)

// Permintaan ganti sandi GURU — alurnya sama dengan orang tua:
// guru kirim permintaan (NUPTK) → admin menyetujui di menu Notifikasi → guru membuat sandi baru.

func (a *App) guruIDByNUPTK(r *http.Request, nuptk string) (int64, error) {
	var id int64
	err := a.db.QueryRowContext(r.Context(), `SELECT id_guru FROM guru WHERE nuptk::text = $1 LIMIT 1`, nuptk).Scan(&id)
	if errors.Is(err, sql.ErrNoRows) {
		return 0, nil
	}
	return id, err
}

func (a *App) sandiGuruCari(r *http.Request, nuptk, token string) (*permintaan, int64, error) {
	var p permintaan
	var guruID int64
	var stored string
	err := a.db.QueryRowContext(r.Context(), `SELECT p.id, p.id_guru, p.status, p.disetujui, p.token_hash
		FROM permintaan_sandi p JOIN guru g ON g.id_guru = p.id_guru
		WHERE g.nuptk::text = $1 ORDER BY p.id DESC LIMIT 1`, nuptk).Scan(&p.ID, &guruID, &p.Status, &p.Disetujui, &stored)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, 0, nil
	}
	if err != nil {
		return nil, 0, err
	}
	if token == "" || subtle.ConstantTimeCompare([]byte(stored), []byte(hashToken(token))) != 1 {
		return nil, 0, nil
	}
	return &p, guruID, nil
}

func (a *App) sandiGuruMinta(w http.ResponseWriter, r *http.Request) {
	var in struct {
		NUPTK string `json:"nuptk"`
	}
	if err := decodeJSON(r, &in); err != nil {
		fail(w, http.StatusBadRequest, "Permintaan tidak valid.")
		return
	}
	nuptk := strings.TrimSpace(in.NUPTK)
	if nuptk == "" {
		fail(w, http.StatusUnprocessableEntity, "NUPTK wajib diisi.")
		return
	}
	gid, err := a.guruIDByNUPTK(r, nuptk)
	if err != nil {
		serverError(w, err)
		return
	}
	if gid == 0 {
		fail(w, http.StatusNotFound, "NUPTK tidak ditemukan.")
		return
	}

	token := randHex(16)
	tx, err := a.db.BeginTx(r.Context(), nil)
	if err != nil {
		serverError(w, err)
		return
	}
	defer tx.Rollback()
	if _, err = tx.ExecContext(r.Context(), `DELETE FROM permintaan_sandi WHERE id_guru = $1 AND status IN ('menunggu','disetujui')`, gid); err != nil {
		serverError(w, err)
		return
	}
	if _, err = tx.ExecContext(r.Context(), `INSERT INTO permintaan_sandi (id_guru, token_hash) VALUES ($1, $2)`, gid, hashToken(token)); err != nil {
		serverError(w, err)
		return
	}
	if err = tx.Commit(); err != nil {
		serverError(w, err)
		return
	}
	created(w, "Permintaan dikirim ke admin", M{"token": token, "state": "menunggu"})
}

func (a *App) sandiGuruStatus(w http.ResponseWriter, r *http.Request) {
	var in struct {
		NUPTK string `json:"nuptk"`
		Token string `json:"token"`
	}
	if err := decodeJSON(r, &in); err != nil {
		fail(w, http.StatusBadRequest, "Permintaan tidak valid.")
		return
	}
	p, _, err := a.sandiGuruCari(r, strings.TrimSpace(in.NUPTK), in.Token)
	if err != nil {
		serverError(w, err)
		return
	}
	if p == nil {
		writeJSON(w, http.StatusOK, M{"status": "success", "state": "tidak_ada"})
		return
	}
	writeJSON(w, http.StatusOK, M{"status": "success", "state": p.state()})
}

func (a *App) sandiGuruGanti(w http.ResponseWriter, r *http.Request) {
	var in struct {
		NUPTK    string `json:"nuptk"`
		Token    string `json:"token"`
		Password string `json:"password"`
	}
	if err := decodeJSON(r, &in); err != nil {
		fail(w, http.StatusBadRequest, "Permintaan tidak valid.")
		return
	}
	v := newValidator()
	validPassword(v, "password", in.Password)
	if v.bad() {
		v.respond(w)
		return
	}
	p, gid, err := a.sandiGuruCari(r, strings.TrimSpace(in.NUPTK), in.Token)
	if err != nil {
		serverError(w, err)
		return
	}
	if p == nil || p.state() != "disetujui" {
		fail(w, http.StatusForbidden, "Izin belum diberikan admin atau sudah tidak berlaku.")
		return
	}
	h, err := hashPassword(in.Password)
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
	res, err := tx.ExecContext(r.Context(), `UPDATE permintaan_sandi SET status = 'selesai', selesai = NOW() WHERE id = $1 AND status = 'disetujui'`, p.ID)
	if err != nil {
		serverError(w, err)
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		fail(w, http.StatusForbidden, "Izin belum diberikan admin atau sudah tidak berlaku.")
		return
	}
	if _, err = tx.ExecContext(r.Context(), `UPDATE guru SET password = $1 WHERE id_guru = $2`, h, gid); err != nil {
		serverError(w, err)
		return
	}
	if err = tx.Commit(); err != nil {
		serverError(w, err)
		return
	}
	ok(w, "Sandi berhasil diubah. Silakan login dengan sandi baru.", nil)
}
