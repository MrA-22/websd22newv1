package main

import (
	"context"
	"log"
	"strconv"
	"database/sql"
	"net/http"
	"strings"
	"time"
)

var targetPengumuman = map[string]bool{"semua": true, "guru": true, "orangtua": true}

type pengumumanIn struct {
	Judul         string `json:"judul"`
	Isi           string `json:"isi"`
	Target        string `json:"target"`
	Penting       bool   `json:"penting"`
	BerlakuSampai string `json:"berlaku_sampai"`
	KirimWA       bool   `json:"kirim_wa"` // hanya dipakai saat membuat pengumuman baru
}

func (a *App) pengumumanRows(r *http.Request, where string, args ...any) ([]M, error) {
	rows, err := a.db.QueryContext(r.Context(), `SELECT id, judul, isi, target, penting, dibuat, COALESCE(berlaku_sampai::text,''), COALESCE(dibuat_oleh,'')
		FROM pengumuman `+where+` ORDER BY penting DESC, dibuat DESC LIMIT 100`, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []M{}
	for rows.Next() {
		var id int64
		var judul, isi, target, sampai, oleh string
		var penting bool
		var dibuat time.Time
		if err := rows.Scan(&id, &judul, &isi, &target, &penting, &dibuat, &sampai, &oleh); err != nil {
			return nil, err
		}
		out = append(out, M{"id": id, "judul": judul, "isi": isi, "target": target, "penting": penting,
			"dibuat": dibuat.Format(time.RFC3339), "berlaku_sampai": nullIfEmpty(sampai), "dibuat_oleh": oleh})
	}
	return out, rows.Err()
}

// GET /api/pengumuman — publik hanya melihat target "semua"; guru/orang tua juga melihat targetnya sendiri.
func (a *App) pengumumanList(w http.ResponseWriter, r *http.Request) {
	targets := "'semua'"
	if c := a.optionalClaims(r); c != nil {
		switch c.Role {
		case "guru":
			targets = "'semua','guru'"
		case "siswa":
			targets = "'semua','orangtua'"
		case "admin":
			targets = "'semua','guru','orangtua'"
		}
	}
	list, err := a.pengumumanRows(r, `WHERE target IN (`+targets+`) AND (berlaku_sampai IS NULL OR berlaku_sampai >= CURRENT_DATE)`)
	if err != nil {
		serverError(w, err)
		return
	}
	if len(list) > 20 {
		list = list[:20]
	}
	writeJSON(w, http.StatusOK, list)
}

// GET /api/pengumuman/semua — admin: seluruh pengumuman (termasuk yang sudah kedaluwarsa).
func (a *App) pengumumanSemua(w http.ResponseWriter, r *http.Request) {
	list, err := a.pengumumanRows(r, "")
	if err != nil {
		serverError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, list)
}

func validatePengumuman(in *pengumumanIn) *validator {
	v := newValidator()
	in.Judul = v.required("judul", "Judul", in.Judul)
	in.Isi = v.required("isi", "Isi pengumuman", in.Isi)
	v.max("judul", "Judul", in.Judul, 200)
	v.max("isi", "Isi pengumuman", in.Isi, 5000)
	in.Target = strings.ToLower(strings.TrimSpace(in.Target))
	if in.Target == "" {
		in.Target = "semua"
	}
	if !targetPengumuman[in.Target] {
		v.add("target", "Target pengumuman tidak valid.")
	}
	in.BerlakuSampai = strings.TrimSpace(in.BerlakuSampai)
	v.date("berlaku_sampai", "Berlaku sampai", in.BerlakuSampai)
	return v
}

func (a *App) pengumumanStore(w http.ResponseWriter, r *http.Request) {
	var in pengumumanIn
	if err := decodeJSON(r, &in); err != nil {
		fail(w, http.StatusBadRequest, "Permintaan tidak valid.")
		return
	}
	if v := validatePengumuman(&in); v.bad() {
		v.respond(w)
		return
	}
	var id int64
	err := a.db.QueryRowContext(r.Context(), `INSERT INTO pengumuman (judul, isi, target, penting, berlaku_sampai, dibuat_oleh)
		VALUES ($1,$2,$3,$4,$5::date,$6) RETURNING id`, in.Judul, in.Isi, in.Target, in.Penting, nullIfEmpty(in.BerlakuSampai), claimsOf(r).Name).Scan(&id)
	if err != nil {
		serverError(w, err)
		return
	}
	a.catat(r, "tambah", "pengumuman", in.Judul)
	extra := M{"data": M{"id": id}}
	if in.KirimWA && (in.Target == "semua" || in.Target == "orangtua") {
		extra["wa"] = a.siarkanPengumuman(r.Context(), in)
	}
	created(w, "Pengumuman berhasil dibuat", extra)
}

func (a *App) pengumumanUpdate(w http.ResponseWriter, r *http.Request) {
	id, valid := pathID(r)
	if !valid {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	var in pengumumanIn
	if err := decodeJSON(r, &in); err != nil {
		fail(w, http.StatusBadRequest, "Permintaan tidak valid.")
		return
	}
	if v := validatePengumuman(&in); v.bad() {
		v.respond(w)
		return
	}
	res, err := a.db.ExecContext(r.Context(), `UPDATE pengumuman SET judul=$1, isi=$2, target=$3, penting=$4, berlaku_sampai=$5::date WHERE id=$6`,
		in.Judul, in.Isi, in.Target, in.Penting, nullIfEmpty(in.BerlakuSampai), id)
	if err != nil {
		serverError(w, err)
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	a.catat(r, "ubah", "pengumuman", in.Judul)
	ok(w, "Pengumuman berhasil diperbarui", nil)
}

func (a *App) pengumumanDelete(w http.ResponseWriter, r *http.Request) {
	id, valid := pathID(r)
	if !valid {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	res, err := a.db.ExecContext(r.Context(), `DELETE FROM pengumuman WHERE id = $1`, id)
	if err != nil {
		serverError(w, err)
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	a.catat(r, "hapus", "pengumuman", "id "+strconv.FormatInt(id, 10))
	ok(w, "Pengumuman berhasil dihapus", nil)
}

var _ = sql.ErrNoRows

// siarkanPengumuman memulai penyiaran WhatsApp ke seluruh orang tua (di latar belakang) dan mengembalikan ringkasannya.
func (a *App) siarkanPengumuman(ctx context.Context, in pengumumanIn) M {
	if !a.waSiap(ctx) {
		return M{"antrean": 0, "keterangan": "WhatsApp otomatis belum aktif."}
	}
	nomor, tidakValid, err := a.nomorOrtuSemua(ctx)
	if err != nil {
		log.Printf("siarkan pengumuman: %v", err)
		return M{"antrean": 0, "keterangan": "Gagal mengambil nomor orang tua."}
	}
	if len(nomor) == 0 {
		return M{"antrean": 0, "keterangan": "Tidak ada nomor orang tua yang valid."}
	}
	go a.waSiarkan("pengumuman", pesanPengumuman(in.Judul, in.Isi, a.namaSekolah(ctx), in.Penting), nomor)
	return M{"antrean": len(nomor), "tidak_valid": tidakValid}
}
