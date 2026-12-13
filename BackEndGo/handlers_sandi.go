package main

import (
	"strconv"
	"crypto/sha256"
	"crypto/subtle"
	"database/sql"
	"encoding/hex"
	"errors"
	"net/http"
	"strings"
	"time"
)

const masaBerlakuIzin = 24 * time.Hour

type permintaan struct {
	ID        int64
	SiswaID   int64
	Status    string
	Disetujui sql.NullTime
}

func hashToken(t string) string {
	sum := sha256.Sum256([]byte(t))
	return hex.EncodeToString(sum[:])
}

func (p *permintaan) kedaluwarsa() bool {
	return p.Status == "disetujui" && p.Disetujui.Valid && time.Since(p.Disetujui.Time) > masaBerlakuIzin
}

func (p *permintaan) state() string {
	if p.kedaluwarsa() {
		return "kedaluwarsa"
	}
	return p.Status
}

func (a *App) sandiCari(r *http.Request, nisn, token string) (*permintaan, error) {
	var p permintaan
	var stored string
	err := a.db.QueryRowContext(r.Context(), `SELECT p.id, p.id_siswa, p.status, p.disetujui, p.token_hash
		FROM permintaan_sandi p JOIN siswa s ON s.id_siswa = p.id_siswa
		WHERE s.nisn::text = $1 ORDER BY p.id DESC LIMIT 1`, nisn).Scan(&p.ID, &p.SiswaID, &p.Status, &p.Disetujui, &stored)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	if token == "" || subtle.ConstantTimeCompare([]byte(stored), []byte(hashToken(token))) != 1 {
		return nil, nil
	}
	return &p, nil
}

func (a *App) sandiMinta(w http.ResponseWriter, r *http.Request) {
	var in struct {
		NISN string `json:"nisn"`
	}
	if err := decodeJSON(r, &in); err != nil {
		fail(w, http.StatusBadRequest, "Permintaan tidak valid.")
		return
	}
	nisn := strings.TrimSpace(in.NISN)
	if nisn == "" {
		fail(w, http.StatusUnprocessableEntity, "NISN wajib diisi.")
		return
	}
	s, err := a.siswaByNISN(r, nisn)
	if err != nil {
		serverError(w, err)
		return
	}
	if s == nil {
		fail(w, http.StatusNotFound, "NISN tidak ditemukan.")
		return
	}

	token := randHex(16)
	tx, err := a.db.BeginTx(r.Context(), nil)
	if err != nil {
		serverError(w, err)
		return
	}
	defer tx.Rollback()
	if _, err = tx.ExecContext(r.Context(), `DELETE FROM permintaan_sandi WHERE id_siswa = $1 AND status IN ('menunggu','disetujui')`, s.IDSiswa); err != nil {
		serverError(w, err)
		return
	}
	if _, err = tx.ExecContext(r.Context(), `INSERT INTO permintaan_sandi (id_siswa, token_hash) VALUES ($1, $2)`, s.IDSiswa, hashToken(token)); err != nil {
		serverError(w, err)
		return
	}
	if err = tx.Commit(); err != nil {
		serverError(w, err)
		return
	}
	created(w, "Permintaan dikirim ke admin", M{"token": token, "state": "menunggu"})
}

func (a *App) sandiStatus(w http.ResponseWriter, r *http.Request) {
	var in struct {
		NISN  string `json:"nisn"`
		Token string `json:"token"`
	}
	if err := decodeJSON(r, &in); err != nil {
		fail(w, http.StatusBadRequest, "Permintaan tidak valid.")
		return
	}
	p, err := a.sandiCari(r, strings.TrimSpace(in.NISN), in.Token)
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

func (a *App) sandiGanti(w http.ResponseWriter, r *http.Request) {
	var in struct {
		NISN     string `json:"nisn"`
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
	p, err := a.sandiCari(r, strings.TrimSpace(in.NISN), in.Token)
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
	if _, err = tx.ExecContext(r.Context(), `UPDATE siswa SET password = $1 WHERE id_siswa = $2`, h, p.SiswaID); err != nil {
		serverError(w, err)
		return
	}
	if err = tx.Commit(); err != nil {
		serverError(w, err)
		return
	}
	ok(w, "Sandi berhasil diubah. Silakan login dengan sandi baru.", nil)
}

func (a *App) hapusSelesai(r *http.Request) {
	_, _ = a.db.ExecContext(r.Context(), `DELETE FROM permintaan_sandi WHERE status = 'selesai' AND COALESCE(selesai, disetujui, dibuat) < NOW() - INTERVAL '10 minutes'`)
}

func (a *App) notifJumlah(w http.ResponseWriter, r *http.Request) {
	a.hapusSelesai(r)
	var n int
	if err := a.db.QueryRowContext(r.Context(), `SELECT COUNT(*) FROM permintaan_sandi WHERE status = 'menunggu'`).Scan(&n); err != nil {
		serverError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, M{"jumlah": n})
}

func (a *App) notifList(w http.ResponseWriter, r *http.Request) {
	a.hapusSelesai(r)
	rows, err := a.db.QueryContext(r.Context(), `SELECT p.id, COALESCE(p.id_siswa, 0), COALESCE(p.id_guru, 0),
		COALESCE(g.nama_guru, s.nama_siswa, ''), COALESCE(g.nuptk::text, s.nisn::text, ''), COALESCE(k.nama_kelas, ''),
		p.status, p.dibuat, p.disetujui, (p.id_guru IS NOT NULL)
		FROM permintaan_sandi p
		LEFT JOIN siswa s ON s.id_siswa = p.id_siswa
		LEFT JOIN guru g ON g.id_guru = p.id_guru
		LEFT JOIN kelas k ON k.id_kelas = s.id_kelas
		ORDER BY (p.status = 'menunggu') DESC, p.dibuat DESC LIMIT 100`)
	if err != nil {
		serverError(w, err)
		return
	}
	defer rows.Close()
	out := []M{}
	for rows.Next() {
		var p permintaan
		var guruID int64
		var nama, pengenal, kelas string
		var dibuat time.Time
		var isGuru bool
		if err := rows.Scan(&p.ID, &p.SiswaID, &guruID, &nama, &pengenal, &kelas, &p.Status, &dibuat, &p.Disetujui, &isGuru); err != nil {
			serverError(w, err)
			return
		}
		tipe := "orangtua"
		if isGuru {
			tipe = "guru"
		}
		// "nisn" dipertahankan agar tampilan lama tetap jalan; untuk guru isinya NUPTK
		out = append(out, M{"id": p.ID, "tipe": tipe, "id_siswa": p.SiswaID, "id_guru": guruID, "nama": nama, "nisn": pengenal,
			"pengenal": pengenal, "kelas": kelas, "status": p.state(), "dibuat": dibuat.Format(time.RFC3339)})
	}
	if err := rows.Err(); err != nil {
		serverError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, out)
}

func (a *App) notifUbah(status, pesan string) http.HandlerFunc {
	query := `UPDATE permintaan_sandi SET status = $1, disetujui = CASE WHEN $1 = 'disetujui' THEN NOW() ELSE disetujui END WHERE id = $2 AND status = 'menunggu'`
	return func(w http.ResponseWriter, r *http.Request) {
		id, valid := pathID(r)
		if !valid {
			fail(w, http.StatusNotFound, "Data tidak ditemukan")
			return
		}
		res, err := a.db.ExecContext(r.Context(), query, status, id)
		if err != nil {
			serverError(w, err)
			return
		}
		if n, _ := res.RowsAffected(); n == 0 {
			fail(w, http.StatusUnprocessableEntity, "Permintaan sudah diproses atau tidak ditemukan.")
			return
		}
				a.catat(r, status, "permintaan ganti sandi", "id "+strconv.FormatInt(id, 10))
		ok(w, pesan, nil)
	}
}
