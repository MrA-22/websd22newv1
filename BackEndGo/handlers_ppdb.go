package main

import (
	"database/sql"
	"errors"
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"time"
)

// PPDB online.
//   Publik : GET /api/ppdb/info, POST /api/ppdb/daftar, POST /api/ppdb/status (nomor + tanggal lahir)
//   Admin  : daftar pendaftar, ubah status, jadikan siswa, hapus, dan buka/tutup pendaftaran.
// Alur status: menunggu → diverifikasi → diterima / ditolak → terdaftar (otomatis saat dijadikan siswa).

var statusPpdb = map[string]bool{"menunggu": true, "diverifikasi": true, "diterima": true, "ditolak": true}

type ppdbInfo struct {
	Buka  bool
	Tahun string
	Info  string
}

func (a *App) ambilPpdbInfo(r *http.Request) (ppdbInfo, error) {
	p, err := a.ambilPengaturan(r.Context(), "ppdb_buka", "ppdb_tahun", "ppdb_info")
	if err != nil {
		return ppdbInfo{}, err
	}
	tahun := p["ppdb_tahun"]
	if tahun == "" {
		tahun = strconv.Itoa(time.Now().In(a.loc).Year())
	}
	return ppdbInfo{Buka: p["ppdb_buka"] == "1", Tahun: tahun, Info: p["ppdb_info"]}, nil
}

// GET /api/ppdb/info — publik (tidak di-cache agar buka/tutup langsung berlaku).
func (a *App) ppdbInfoGet(w http.ResponseWriter, r *http.Request) {
	in, err := a.ambilPpdbInfo(r)
	if err != nil {
		serverError(w, err)
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, http.StatusOK, M{"buka": in.Buka, "tahun": in.Tahun, "info": in.Info})
}

type ppdbDaftarIn struct {
	Nama         string `json:"nama"`
	NISN         string `json:"nisn"`
	TempatLahir  string `json:"tempat_lahir"`
	TglLahir     string `json:"tgl_lahir"`
	JenisKelamin string `json:"jenis_kelamin"`
	Alamat       string `json:"alamat"`
	AsalSekolah  string `json:"asal_sekolah"`
	NamaOrtu     string `json:"nama_ortu"`
	HPOrtu       string `json:"hp_ortu"`
}

func validatePpdb(in *ppdbDaftarIn) *validator {
	v := newValidator()
	in.Nama = v.required("nama", "Nama lengkap", stripTags(in.Nama))
	v.max("nama", "Nama lengkap", in.Nama, 100)
	in.NISN = strings.TrimSpace(in.NISN)
	v.max("nisn", "NISN", in.NISN, 20)
	in.TempatLahir = v.required("tempat_lahir", "Tempat lahir", stripTags(in.TempatLahir))
	v.max("tempat_lahir", "Tempat lahir", in.TempatLahir, 60)
	in.TglLahir = v.required("tgl_lahir", "Tanggal lahir", in.TglLahir)
	v.date("tgl_lahir", "Tanggal lahir", in.TglLahir)
	if !v.bad() {
		if t, err := time.Parse("2006-01-02", in.TglLahir); err == nil && (t.After(time.Now()) || t.Year() < 1990) {
			v.add("tgl_lahir", "Tanggal lahir tidak masuk akal.")
		}
	}
	in.JenisKelamin = strings.ToUpper(strings.TrimSpace(in.JenisKelamin))
	if in.JenisKelamin != "L" && in.JenisKelamin != "P" {
		v.add("jenis_kelamin", "Jenis kelamin wajib dipilih.")
	}
	in.Alamat = v.required("alamat", "Alamat", stripTags(in.Alamat))
	v.max("alamat", "Alamat", in.Alamat, 300)
	in.AsalSekolah = stripTags(in.AsalSekolah)
	v.max("asal_sekolah", "Asal sekolah", in.AsalSekolah, 100)
	in.NamaOrtu = v.required("nama_ortu", "Nama orang tua/wali", stripTags(in.NamaOrtu))
	v.max("nama_ortu", "Nama orang tua/wali", in.NamaOrtu, 100)
	in.HPOrtu = v.required("hp_ortu", "No. HP orang tua/wali", in.HPOrtu)
	digits := strings.Map(func(r rune) rune {
		if r >= '0' && r <= '9' {
			return r
		}
		return -1
	}, in.HPOrtu)
	if len(digits) < 8 || len(digits) > 15 {
		v.add("hp_ortu", "No. HP orang tua/wali tidak valid.")
	}
	in.HPOrtu = digits
	return v
}

// POST /api/ppdb/daftar — publik (dibatasi per IP di routes).
func (a *App) ppdbDaftar(w http.ResponseWriter, r *http.Request) {
	info, err := a.ambilPpdbInfo(r)
	if err != nil {
		serverError(w, err)
		return
	}
	if !info.Buka {
		fail(w, http.StatusForbidden, "Pendaftaran PPDB sedang ditutup.")
		return
	}
	var in ppdbDaftarIn
	if err := decodeJSON(r, &in); err != nil {
		fail(w, http.StatusBadRequest, "Permintaan tidak valid.")
		return
	}
	if v := validatePpdb(&in); v.bad() {
		v.respond(w)
		return
	}

	var dobel bool
	if err := a.db.QueryRowContext(r.Context(), `SELECT EXISTS(SELECT 1 FROM ppdb_pendaftar
		WHERE lower(nama) = lower($1) AND tgl_lahir = $2::date AND hp_ortu = $3 AND tahun = $4)`,
		in.Nama, in.TglLahir, in.HPOrtu, info.Tahun).Scan(&dobel); err != nil {
		serverError(w, err)
		return
	}
	if dobel {
		fail(w, http.StatusConflict, "Data ini sudah pernah didaftarkan. Gunakan menu Cek Status dengan nomor pendaftaran Anda.")
		return
	}

	var nomor string
	for try := 0; try < 4; try++ {
		nomor = fmt.Sprintf("PPDB-%s-%s", info.Tahun, strings.ToUpper(randHex(3)))
		_, err = a.db.ExecContext(r.Context(), `INSERT INTO ppdb_pendaftar
			(nomor, tahun, nama, nisn, tempat_lahir, tgl_lahir, jenis_kelamin, alamat, asal_sekolah, nama_ortu, hp_ortu)
			VALUES ($1,$2,$3,$4,$5,$6::date,$7,$8,$9,$10,$11)`,
			nomor, info.Tahun, in.Nama, nullIfEmpty(in.NISN), in.TempatLahir, in.TglLahir, in.JenisKelamin, in.Alamat,
			nullIfEmpty(in.AsalSekolah), in.NamaOrtu, in.HPOrtu)
		if err == nil || !strings.Contains(err.Error(), "ppdb_pendaftar_nomor_key") {
			break
		}
	}
	if err != nil {
		serverError(w, err)
		return
	}
	a.catatSebagai("publik", in.Nama, r, "daftar", "ppdb", nomor)
	if a.waSiap(r.Context()) {
		go a.waPendaftaran(in.Nama, in.HPOrtu, nomor) // konfirmasi WhatsApp di latar belakang
	}
	created(w, "Pendaftaran berhasil dikirim", M{"nomor": nomor})
}

// POST /api/ppdb/status — publik: butuh nomor dan tanggal lahir (agar data tidak bisa ditebak).
func (a *App) ppdbCekStatus(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Nomor    string `json:"nomor"`
		TglLahir string `json:"tgl_lahir"`
	}
	if err := decodeJSON(r, &in); err != nil {
		fail(w, http.StatusBadRequest, "Permintaan tidak valid.")
		return
	}
	nomor := strings.ToUpper(strings.TrimSpace(in.Nomor))
	tgl := strings.TrimSpace(in.TglLahir)
	if _, err := time.Parse("2006-01-02", tgl); err != nil || nomor == "" {
		fail(w, http.StatusUnprocessableEntity, "Nomor pendaftaran dan tanggal lahir wajib diisi.")
		return
	}
	if a.ppdbTerkunci(w, r, nomor) {
		return
	}
	var id int64
	var nama, status, catatan string
	var dibuat time.Time
	err := a.db.QueryRowContext(r.Context(), `SELECT id, nama, status, COALESCE(catatan,''), dibuat FROM ppdb_pendaftar
		WHERE nomor = $1 AND tgl_lahir = $2::date`, nomor, tgl).Scan(&id, &nama, &status, &catatan, &dibuat)
	if errors.Is(err, sql.ErrNoRows) {
		a.ppdbGagal(r, nomor)
		fail(w, http.StatusNotFound, "Data tidak ditemukan. Periksa kembali nomor pendaftaran dan tanggal lahir.")
		return
	}
	if err != nil {
		serverError(w, err)
		return
	}
	a.resetGagalLogin(r.Context(), "ppdb:"+nomor)
	berkas, err := a.daftarBerkasPendaftar(r, id)
	if err != nil {
		serverError(w, err)
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, http.StatusOK, M{"nomor": nomor, "nama": nama, "status": status, "catatan": catatan, "dibuat": dibuat.Format(time.RFC3339),
		"berkas": berkas, "daftar_berkas": daftarBerkasJSON(), "bisa_unggah": status != "ditolak" && status != "terdaftar"})
}

// GET /api/ppdb?status= — admin.
func (a *App) ppdbList(w http.ResponseWriter, r *http.Request) {
	q := `SELECT id, nomor, tahun, nama, COALESCE(nisn,''), tempat_lahir, to_char(tgl_lahir,'YYYY-MM-DD'), jenis_kelamin, alamat,
		COALESCE(asal_sekolah,''), nama_ortu, hp_ortu, status, COALESCE(catatan,''), id_siswa, dibuat,
		(SELECT COUNT(*) FROM ppdb_berkas b WHERE b.id_pendaftar = ppdb_pendaftar.id) FROM ppdb_pendaftar`
	var args []any
	if s := strings.TrimSpace(r.URL.Query().Get("status")); s != "" {
		q += ` WHERE status = $1`
		args = append(args, s)
	}
	q += ` ORDER BY id DESC LIMIT 500`

	rows, err := a.db.QueryContext(r.Context(), q, args...)
	if err != nil {
		serverError(w, err)
		return
	}
	defer rows.Close()

	out := []M{}
	for rows.Next() {
		var id int64
		var nomor, tahun, nama, nisn, tempat, tgl, jk, alamat, asal, ortu, hp, status, catatan string
		var idSiswa sql.NullInt64
		var dibuat time.Time
		var jmlBerkas int
		if err := rows.Scan(&id, &nomor, &tahun, &nama, &nisn, &tempat, &tgl, &jk, &alamat, &asal, &ortu, &hp, &status, &catatan, &idSiswa, &dibuat, &jmlBerkas); err != nil {
			serverError(w, err)
			return
		}
		out = append(out, M{"id": id, "nomor": nomor, "tahun": tahun, "nama": nama, "nisn": nisn, "tempat_lahir": tempat, "tgl_lahir": tgl,
			"jenis_kelamin": jk, "alamat": alamat, "asal_sekolah": asal, "nama_ortu": ortu, "hp_ortu": hp, "status": status,
			"catatan": catatan, "id_siswa": nullableInt(idSiswa), "dibuat": dibuat.Format(time.RFC3339), "jumlah_berkas": jmlBerkas})
	}
	if err := rows.Err(); err != nil {
		serverError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, out)
}

// PUT /api/ppdb/{id} — admin: ubah status dan catatan (catatan tampil ke pendaftar saat cek status).
func (a *App) ppdbUbahStatus(w http.ResponseWriter, r *http.Request) {
	id, valid := pathID(r)
	if !valid {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	var in struct {
		Status  string `json:"status"`
		Catatan string `json:"catatan"`
		KirimWA bool   `json:"kirim_wa"`
	}
	if err := decodeJSON(r, &in); err != nil {
		fail(w, http.StatusBadRequest, "Permintaan tidak valid.")
		return
	}
	in.Status = strings.ToLower(strings.TrimSpace(in.Status))
	in.Catatan = stripTags(in.Catatan)
	v := newValidator()
	if !statusPpdb[in.Status] {
		v.add("status", "Status tidak valid.")
	}
	v.max("catatan", "Catatan", in.Catatan, 500)
	if v.bad() {
		v.respond(w)
		return
	}

	var lama, nama, nomor, hp string
	err := a.db.QueryRowContext(r.Context(), `SELECT status, nama, nomor, hp_ortu FROM ppdb_pendaftar WHERE id = $1`, id).Scan(&lama, &nama, &nomor, &hp)
	if errors.Is(err, sql.ErrNoRows) {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	if err != nil {
		serverError(w, err)
		return
	}
	if lama == "terdaftar" {
		fail(w, http.StatusUnprocessableEntity, "Pendaftar ini sudah dijadikan siswa dan statusnya tidak dapat diubah.")
		return
	}
	if _, err := a.db.ExecContext(r.Context(), `UPDATE ppdb_pendaftar SET status = $1, catatan = $2 WHERE id = $3`,
		in.Status, nullIfEmpty(in.Catatan), id); err != nil {
		serverError(w, err)
		return
	}
	a.catat(r, "ubah", "ppdb", nama+": "+lama+" → "+in.Status)
	if !in.KirimWA {
		ok(w, "Status pendaftar diperbarui", nil)
		return
	}
	pesan := pesanPpdbStatus(nama, nomor, in.Status, in.Catatan, a.namaSekolah(r.Context()), a.linkPpdb())
	ok(w, "Status pendaftar diperbarui", M{"wa": a.waHasil(r.Context(), "ppdb-status", nama, hp, pesan)})
}

// POST /api/ppdb/{id}/jadikan-siswa — admin: pendaftar berstatus "diterima" dimasukkan ke tabel siswa.
func (a *App) ppdbJadikanSiswa(w http.ResponseWriter, r *http.Request) {
	id, valid := pathID(r)
	if !valid {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	var in struct {
		IDKelas int64  `json:"id_kelas"`
		NISN    string `json:"nisn"`
		KirimWA bool   `json:"kirim_wa"`
	}
	if err := decodeJSON(r, &in); err != nil {
		fail(w, http.StatusBadRequest, "Permintaan tidak valid.")
		return
	}

	var nama, nisn, tgl, alamat, hp, status string
	err := a.db.QueryRowContext(r.Context(), `SELECT nama, COALESCE(nisn,''), to_char(tgl_lahir,'YYYY-MM-DD'), alamat, hp_ortu, status
		FROM ppdb_pendaftar WHERE id = $1`, id).Scan(&nama, &nisn, &tgl, &alamat, &hp, &status)
	if errors.Is(err, sql.ErrNoRows) {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	if err != nil {
		serverError(w, err)
		return
	}
	if status != "diterima" {
		fail(w, http.StatusUnprocessableEntity, "Hanya pendaftar berstatus \"diterima\" yang dapat dijadikan siswa.")
		return
	}

	if n := strings.TrimSpace(in.NISN); n != "" {
		nisn = n
	}
	v := newValidator()
	f := siswaForm{NISN: nisn, Nama: nama, Tanggal: tgl, Alamat: alamat, NoHP: hp, IDKelas: in.IDKelas}
	if f.NISN == "" {
		v.add("nisn", "NISN wajib diisi untuk menjadikan siswa.")
	}
	v.max("nisn", "NISN", f.NISN, 20)
	if in.IDKelas <= 0 {
		v.add("id_kelas", "Kelas wajib dipilih.")
	}
	if len([]rune(f.NoHP)) > 15 {
		f.NoHP = string([]rune(f.NoHP)[:15])
	}
	if err := a.siswaChecks(r, v, f, 0); err != nil {
		serverError(w, err)
		return
	}
	if v.bad() {
		v.respond(w)
		return
	}

	tx, err := a.db.BeginTx(r.Context(), nil)
	if err != nil {
		serverError(w, err)
		return
	}
	defer tx.Rollback()
	var idSiswa int64
	if err := tx.QueryRowContext(r.Context(), `INSERT INTO siswa (nisn, nama_siswa, tgll_siswa, alamat, nohp_ortu, foto_siswa, id_kelas)
		VALUES ($1,$2,$3::date,$4,$5,NULL,$6) RETURNING id_siswa`, f.NISN, f.Nama, f.Tanggal, f.Alamat, f.NoHP, f.IDKelas).Scan(&idSiswa); err != nil {
		serverError(w, err)
		return
	}
	if _, err := tx.ExecContext(r.Context(), `UPDATE ppdb_pendaftar SET status = 'terdaftar', id_siswa = $1, nisn = $2 WHERE id = $3`,
		idSiswa, f.NISN, id); err != nil {
		serverError(w, err)
		return
	}
	if err := tx.Commit(); err != nil {
		serverError(w, err)
		return
	}
	a.cache.Flush("siswa")
	a.catat(r, "tambah", "siswa", nama+" (dari PPDB)")
	extra := M{"id_siswa": idSiswa}
	if in.KirimWA {
		var kelas string
		_ = a.db.QueryRowContext(r.Context(), `SELECT COALESCE(nama_kelas,'') FROM kelas WHERE id_kelas = $1`, f.IDKelas).Scan(&kelas)
		extra["wa"] = a.waHasil(r.Context(), "ppdb-siswa", nama, hp, pesanPpdbSiswa(nama, f.NISN, kelas, a.namaSekolah(r.Context())))
	}
	ok(w, "Pendaftar berhasil dijadikan siswa", extra)
}

// DELETE /api/ppdb/{id} — admin.
func (a *App) ppdbDelete(w http.ResponseWriter, r *http.Request) {
	id, valid := pathID(r)
	if !valid {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	if _, err := a.db.ExecContext(r.Context(), `DELETE FROM ppdb_berkas WHERE id_pendaftar = $1`, id); err != nil {
		serverError(w, err)
		return
	}
	var nama string
	err := a.db.QueryRowContext(r.Context(), `DELETE FROM ppdb_pendaftar WHERE id = $1 RETURNING nama`, id).Scan(&nama)
	if errors.Is(err, sql.ErrNoRows) {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	if err != nil {
		serverError(w, err)
		return
	}
	a.catat(r, "hapus", "ppdb", nama)
	ok(w, "Data pendaftar dihapus", nil)
}

// POST /api/ppdb/pengaturan — admin: buka/tutup pendaftaran, tahun, dan informasi.
func (a *App) ppdbPengaturan(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Buka  bool   `json:"buka"`
		Tahun string `json:"tahun"`
		Info  string `json:"info"`
	}
	if err := decodeJSON(r, &in); err != nil {
		fail(w, http.StatusBadRequest, "Permintaan tidak valid.")
		return
	}
	in.Tahun = strings.TrimSpace(in.Tahun)
	in.Info = stripTags(in.Info)
	v := newValidator()
	if len(in.Tahun) < 4 || len(in.Tahun) > 9 {
		v.add("tahun", "Tahun/periode tidak valid (contoh: 2027 atau 2027/2028).")
	}
	v.max("info", "Informasi", in.Info, 2000)
	if v.bad() {
		v.respond(w)
		return
	}
	buka := "0"
	if in.Buka {
		buka = "1"
	}
	for k, val := range map[string]string{"ppdb_buka": buka, "ppdb_tahun": in.Tahun, "ppdb_info": in.Info} {
		if err := a.setPengaturan(r.Context(), k, val); err != nil {
			serverError(w, err)
			return
		}
	}
	a.catat(r, "ubah", "ppdb", "pendaftaran "+map[bool]string{true: "dibuka", false: "ditutup"}[in.Buka]+" ("+in.Tahun+")")
	ok(w, "Pengaturan PPDB disimpan", nil)
}
