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

var statusPPDB = map[string]bool{
	"baru":         true,
	"menunggu":     true,
	"diverifikasi": true,
	"diterima":     true,
	"ditolak":      true,
}

type ppdbInfo struct {
	Buka    bool   `json:"buka"`
	Tahun   string `json:"tahun"`
	Mulai   string `json:"mulai"`
	Selesai string `json:"selesai"`
	Info    string `json:"info"`
}

func (a *App) ambilPPDB(r *http.Request) (ppdbInfo, error) {
	kv, err := a.ambilPengaturan(r.Context(), "ppdb_buka", "ppdb_tahun", "ppdb_mulai", "ppdb_selesai", "ppdb_info")
	if err != nil {
		return ppdbInfo{}, err
	}
	return ppdbInfo{
		Buka:    kv["ppdb_buka"] == "1",
		Tahun:   kv["ppdb_tahun"],
		Mulai:   kv["ppdb_mulai"],
		Selesai: kv["ppdb_selesai"],
		Info:    kv["ppdb_info"],
	}, nil
}

// terbuka: saklar admin aktif DAN hari ini berada dalam periode (bila periode diisi).
func (a *App) ppdbTerbuka(p ppdbInfo) bool {
	if !p.Buka {
		return false
	}
	hari := a.hariIni()
	if p.Mulai != "" && hari < p.Mulai {
		return false
	}
	if p.Selesai != "" && hari > p.Selesai {
		return false
	}
	return true
}

// GET /api/ppdb/info — publik.
func (a *App) ppdbInfoGet(w http.ResponseWriter, r *http.Request) {
	p, err := a.ambilPPDB(r)
	if err != nil {
		serverError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, M{
		"buka":    p.Buka,
		"terbuka": a.ppdbTerbuka(p),
		"tahun":   p.Tahun,
		"mulai":   nullIfEmpty(p.Mulai),
		"selesai": nullIfEmpty(p.Selesai),
		"info":    p.Info,
	})
}

// POST /api/ppdb/pengaturan — admin.
func (a *App) ppdbPengaturanSimpan(w http.ResponseWriter, r *http.Request) {
	var in ppdbInfo
	if err := decodeJSON(r, &in); err != nil {
		fail(w, http.StatusBadRequest, "Permintaan tidak valid.")
		return
	}
	v := newValidator()
	in.Tahun = strings.TrimSpace(in.Tahun)
	in.Mulai = strings.TrimSpace(in.Mulai)
	in.Selesai = strings.TrimSpace(in.Selesai)
	v.max("tahun", "Tahun ajaran", in.Tahun, 20)
	v.max("info", "Informasi", in.Info, 3000)
	v.date("mulai", "Tanggal buka", in.Mulai)
	v.date("selesai", "Tanggal tutup", in.Selesai)
	if in.Mulai != "" && in.Selesai != "" && in.Selesai < in.Mulai {
		v.add("selesai", "Tanggal tutup tidak boleh sebelum tanggal buka.")
	}
	if v.bad() {
		v.respond(w)
		return
	}
	buka := "0"
	if in.Buka {
		buka = "1"
	}
	if err := a.simpanPengaturan(r.Context(), map[string]string{
		"ppdb_buka":    buka,
		"ppdb_tahun":   in.Tahun,
		"ppdb_mulai":   in.Mulai,
		"ppdb_selesai": in.Selesai,
		"ppdb_info":    strings.TrimSpace(in.Info),
	}); err != nil {
		serverError(w, err)
		return
	}
	a.catat(r, "ubah", "pengaturan ppdb", "buka="+buka)
	ok(w, "Pengaturan PPDB disimpan", nil)
}

type ppdbIn struct {
	Nama         string `json:"nama"`
	NISN         string `json:"nisn"`
	TempatLahir  string `json:"tempat_lahir"`
	TanggalLahir string `json:"tanggal_lahir"`
	JenisKelamin string `json:"jenis_kelamin"`
	Alamat       string `json:"alamat"`
	AsalSekolah  string `json:"asal_sekolah"`
	NamaOrtu     string `json:"nama_ortu"`
	NoHPOrtu     string `json:"nohp_ortu"`
}

// POST /api/ppdb/daftar — publik (dibatasi per IP).
func (a *App) ppdbDaftar(w http.ResponseWriter, r *http.Request) {
	p, err := a.ambilPPDB(r)
	if err != nil {
		serverError(w, err)
		return
	}
	if !a.ppdbTerbuka(p) {
		fail(w, http.StatusForbidden, "Pendaftaran PPDB sedang ditutup.")
		return
	}
	var in ppdbIn
	if err := decodeJSON(r, &in); err != nil {
		fail(w, http.StatusBadRequest, "Permintaan tidak valid.")
		return
	}

	v := newValidator()
	in.Nama = v.required("nama", "Nama lengkap", in.Nama)
	in.TempatLahir = v.required("tempat_lahir", "Tempat lahir", in.TempatLahir)
	in.TanggalLahir = v.required("tanggal_lahir", "Tanggal lahir", in.TanggalLahir)
	in.Alamat = v.required("alamat", "Alamat", in.Alamat)
	in.NamaOrtu = v.required("nama_ortu", "Nama orang tua/wali", in.NamaOrtu)
	in.NoHPOrtu = v.required("nohp_ortu", "No. HP orang tua/wali", in.NoHPOrtu)
	in.NISN = strings.TrimSpace(in.NISN)
	in.AsalSekolah = strings.TrimSpace(in.AsalSekolah)
	in.JenisKelamin = strings.ToUpper(strings.TrimSpace(in.JenisKelamin))
	v.max("nama", "Nama lengkap", in.Nama, 100)
	v.max("nisn", "NISN", in.NISN, 20)
	v.max("tempat_lahir", "Tempat lahir", in.TempatLahir, 60)
	v.max("alamat", "Alamat", in.Alamat, 500)
	v.max("asal_sekolah", "Asal sekolah", in.AsalSekolah, 100)
	v.max("nama_ortu", "Nama orang tua/wali", in.NamaOrtu, 100)
	v.max("nohp_ortu", "No. HP orang tua/wali", in.NoHPOrtu, 20)
	v.date("tanggal_lahir", "Tanggal lahir", in.TanggalLahir)
	if in.JenisKelamin != "L" && in.JenisKelamin != "P" {
		v.add("jenis_kelamin", "Jenis kelamin wajib dipilih.")
	}
	if !v.bad() {
		if t, err := time.Parse("2006-01-02", in.TanggalLahir); err == nil {
			umur := time.Now().In(a.loc).Year() - t.Year()
			if umur < 4 || umur > 15 {
				v.add("tanggal_lahir", "Tanggal lahir tidak wajar untuk calon siswa SD. Periksa kembali.")
			}
		}
	}
	if v.bad() {
		v.respond(w)
		return
	}

	// Cegah pendaftaran ganda (nama + tanggal lahir sama, yang belum ditolak)
	var dup bool
	if err := a.db.QueryRowContext(r.Context(), `SELECT EXISTS(SELECT 1 FROM ppdb_pendaftar WHERE LOWER(nama) = LOWER($1) AND tgl_lahir = $2::date AND status <> 'ditolak')`,
		in.Nama, in.TanggalLahir).Scan(&dup); err != nil {
		serverError(w, err)
		return
	}
	if dup {
		fail(w, http.StatusUnprocessableEntity, "Calon siswa ini sudah terdaftar. Gunakan menu Cek Status dengan nomor pendaftaran Anda.")
		return
	}

	tahun := strings.TrimSpace(p.Tahun)
	if tahun == "" {
		tahun = strconv.Itoa(time.Now().In(a.loc).Year())
	}
	tahunClean := strings.ReplaceAll(strings.ReplaceAll(tahun, "/", "-"), " ", "")

	tx, err := a.db.BeginTx(r.Context(), nil)
	if err != nil {
		serverError(w, err)
		return
	}
	defer tx.Rollback()
	var id int64
	if err = tx.QueryRowContext(r.Context(), `INSERT INTO ppdb_pendaftar (tahun, nama, nisn, tempat_lahir, tgl_lahir, jenis_kelamin, alamat, asal_sekolah, nama_ortu, hp_ortu, status)
		VALUES ($1,$2,$3,$4,$5::date,$6,$7,$8,$9,$10,'menunggu') RETURNING id`,
		tahun, in.Nama, nullIfEmpty(in.NISN), in.TempatLahir, in.TanggalLahir, in.JenisKelamin, in.Alamat, nullIfEmpty(in.AsalSekolah), in.NamaOrtu, in.NoHPOrtu).Scan(&id); err != nil {
		serverError(w, err)
		return
	}
	noDaftar := fmt.Sprintf("PPDB-%s-%04d", tahunClean, id)
	if _, err = tx.ExecContext(r.Context(), `UPDATE ppdb_pendaftar SET nomor = $1 WHERE id = $2`, noDaftar, id); err != nil {
		serverError(w, err)
		return
	}
	if err = tx.Commit(); err != nil {
		serverError(w, err)
		return
	}
	a.catatSebagai("publik", in.Nama, r, "daftar", "ppdb", noDaftar)
	created(w, "Pendaftaran berhasil dikirim", M{"no_daftar": noDaftar, "nomor": noDaftar, "nama": in.Nama})
}

// POST /api/ppdb/status {no_daftar, tanggal_lahir} — publik (dibatasi per IP).
func (a *App) ppdbStatus(w http.ResponseWriter, r *http.Request) {
	var in struct {
		NoDaftar     string `json:"no_daftar"`
		Nomor        string `json:"nomor"`
		TanggalLahir string `json:"tanggal_lahir"`
	}
	if err := decodeJSON(r, &in); err != nil {
		fail(w, http.StatusBadRequest, "Permintaan tidak valid.")
		return
	}
	kode := strings.TrimSpace(in.NoDaftar)
	if kode == "" {
		kode = strings.TrimSpace(in.Nomor)
	}
	var nama, status, catatan string
	err := a.db.QueryRowContext(r.Context(), `SELECT nama, status, COALESCE(catatan,'') FROM ppdb_pendaftar
		WHERE UPPER(nomor) = UPPER($1) AND tgl_lahir::text = $2`, kode, strings.TrimSpace(in.TanggalLahir)).Scan(&nama, &status, &catatan)
	if errors.Is(err, sql.ErrNoRows) {
		fail(w, http.StatusNotFound, "Data tidak ditemukan. Periksa nomor pendaftaran dan tanggal lahir.")
		return
	}
	if err != nil {
		serverError(w, err)
		return
	}
	if status == "didaftarkan" {
		status = "diterima"
	}
	writeJSON(w, http.StatusOK, M{"status": "success", "nama": nama, "hasil": status, "catatan": catatan})
}

// GET /api/ppdb/pendaftar?status= — admin.
func (a *App) ppdbList(w http.ResponseWriter, r *http.Request) {
	q := `SELECT id, COALESCE(nomor,''), COALESCE(tahun,''), nama, COALESCE(nisn,''), COALESCE(tempat_lahir,''), COALESCE(tgl_lahir::text,''), COALESCE(jenis_kelamin,''), COALESCE(alamat,''),
		COALESCE(asal_sekolah,''), COALESCE(nama_ortu,''), COALESCE(hp_ortu,''), status, COALESCE(catatan,''), COALESCE(id_siswa,0), dibuat
		FROM ppdb_pendaftar`
	var args []any
	if s := r.URL.Query().Get("status"); s != "" {
		q += " WHERE status = $1"
		args = append(args, s)
	}
	q += " ORDER BY id DESC LIMIT 500"
	rows, err := a.db.QueryContext(r.Context(), q, args...)
	if err != nil {
		serverError(w, err)
		return
	}
	defer rows.Close()
	out := []M{}
	for rows.Next() {
		var id, idSiswa int64
		var no, tahun, nama, nisn, tempat, tgl, jk, alamat, asal, ortu, hp, status, catatan string
		var dibuat time.Time
		if err := rows.Scan(&id, &no, &tahun, &nama, &nisn, &tempat, &tgl, &jk, &alamat, &asal, &ortu, &hp, &status, &catatan, &idSiswa, &dibuat); err != nil {
			serverError(w, err)
			return
		}
		if len(tgl) >= 10 {
			tgl = tgl[:10]
		}
		out = append(out, M{
			"id":            id,
			"no_daftar":     no,
			"nomor":         no,
			"tahun":         tahun,
			"nama":          nama,
			"nisn":          nisn,
			"tempat_lahir":  tempat,
			"tanggal_lahir": tgl,
			"jenis_kelamin": jk,
			"alamat":        alamat,
			"asal_sekolah":  asal,
			"nama_ortu":     ortu,
			"nohp_ortu":     hp,
			"hp_ortu":       hp,
			"email":         "",
			"status":        status,
			"catatan":       catatan,
			"id_siswa":      nullableID(idSiswa),
			"dibuat":        dibuat.Format(time.RFC3339),
		})
	}
	if err := rows.Err(); err != nil {
		serverError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, out)
}

func nullableID(id int64) any {
	if id == 0 {
		return nil
	}
	return id
}

// PUT /api/ppdb/pendaftar/{id} {status, catatan} — admin.
func (a *App) ppdbUbah(w http.ResponseWriter, r *http.Request) {
	id, valid := pathID(r)
	if !valid {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	var in struct {
		Status  string `json:"status"`
		Catatan string `json:"catatan"`
	}
	if err := decodeJSON(r, &in); err != nil {
		fail(w, http.StatusBadRequest, "Permintaan tidak valid.")
		return
	}
	in.Status = strings.ToLower(strings.TrimSpace(in.Status))
	if !statusPPDB[in.Status] {
		fail(w, http.StatusUnprocessableEntity, "Status tidak valid.")
		return
	}
	if len([]rune(in.Catatan)) > 500 {
		fail(w, http.StatusUnprocessableEntity, "Catatan maksimal 500 karakter.")
		return
	}
	res, err := a.db.ExecContext(r.Context(), `UPDATE ppdb_pendaftar SET status = $1, catatan = $2 WHERE id = $3 AND status <> 'didaftarkan'`,
		in.Status, nullIfEmpty(strings.TrimSpace(in.Catatan)), id)
	if err != nil {
		serverError(w, err)
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		fail(w, http.StatusNotFound, "Data tidak ditemukan atau sudah dijadikan siswa.")
		return
	}
	a.catat(r, in.Status, "ppdb", "pendaftar id "+strconv.FormatInt(id, 10))
	ok(w, "Status pendaftar diperbarui", nil)
}

func (a *App) ppdbHapus(w http.ResponseWriter, r *http.Request) {
	id, valid := pathID(r)
	if !valid {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	res, err := a.db.ExecContext(r.Context(), `DELETE FROM ppdb_pendaftar WHERE id = $1`, id)
	if err != nil {
		serverError(w, err)
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	a.catat(r, "hapus", "ppdb", "pendaftar id "+strconv.FormatInt(id, 10))
	ok(w, "Data pendaftar dihapus", nil)
}

// POST /api/ppdb/pendaftar/{id}/jadikan-siswa {nisn, id_kelas} — pendaftar yang diterima menjadi siswa.
func (a *App) ppdbJadikanSiswa(w http.ResponseWriter, r *http.Request) {
	id, valid := pathID(r)
	if !valid {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	var in struct {
		NISN    string `json:"nisn"`
		IDKelas int64  `json:"id_kelas"`
	}
	if err := decodeJSON(r, &in); err != nil {
		fail(w, http.StatusBadRequest, "Permintaan tidak valid.")
		return
	}
	v := newValidator()
	in.NISN = v.required("nisn", "NISN", in.NISN)
	v.max("nisn", "NISN", in.NISN, 20)
	if in.IDKelas <= 0 {
		v.add("id_kelas", "Kelas wajib dipilih.")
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

	var nama, tgl, alamat, hp, status, no string
	err = tx.QueryRowContext(r.Context(), `SELECT nama, COALESCE(tgl_lahir::text,''), COALESCE(alamat,'-'), COALESCE(hp_ortu,'-'), status, COALESCE(nomor,'')
		FROM ppdb_pendaftar WHERE id = $1 FOR UPDATE`, id).Scan(&nama, &tgl, &alamat, &hp, &status, &no)
	if errors.Is(err, sql.ErrNoRows) {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	if err != nil {
		serverError(w, err)
		return
	}
	if status != "diterima" {
		fail(w, http.StatusUnprocessableEntity, "Hanya pendaftar berstatus “diterima” yang dapat dijadikan siswa.")
		return
	}

	var nisnAda, kelasAda bool
	if err = tx.QueryRowContext(r.Context(), `SELECT EXISTS(SELECT 1 FROM siswa WHERE nisn::text = $1), EXISTS(SELECT 1 FROM kelas WHERE id_kelas = $2)`,
		in.NISN, in.IDKelas).Scan(&nisnAda, &kelasAda); err != nil {
		serverError(w, err)
		return
	}
	if nisnAda {
		v.add("nisn", "NISN sudah terdaftar.")
	}
	if !kelasAda {
		v.add("id_kelas", "Kelas tidak valid.")
	}
	if v.bad() {
		v.respond(w)
		return
	}

	if len([]rune(hp)) > 15 {
		hp = string([]rune(hp)[:15])
	}
	if len(tgl) >= 10 {
		tgl = tgl[:10]
	}
	var sid int64
	if err = tx.QueryRowContext(r.Context(), `INSERT INTO siswa (nisn, nama_siswa, tgll_siswa, alamat, nohp_ortu, foto_siswa, id_kelas)
		VALUES ($1,$2,$3::date,$4,$5,NULL,$6) RETURNING id_siswa`, in.NISN, nama, tgl, alamat, hp, in.IDKelas).Scan(&sid); err != nil {
		serverError(w, err)
		return
	}
	if _, err = tx.ExecContext(r.Context(), `UPDATE ppdb_pendaftar SET status = 'didaftarkan', id_siswa = $1 WHERE id = $2`, sid, id); err != nil {
		serverError(w, err)
		return
	}
	if err = tx.Commit(); err != nil {
		serverError(w, err)
		return
	}
	a.cache.Flush("siswa")
	a.catat(r, "jadikan siswa", "ppdb", no+" → "+nama)
	ok(w, nama+" sekarang tercatat sebagai siswa", M{"id_siswa": sid})
}