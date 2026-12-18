package main

import (
	"net/http"
	"strconv"
	"strings"
	"time"
)

var statusAbsen = map[string]bool{"hadir": true, "izin": true, "sakit": true, "alfa": true}

func (a *App) hariIni() string { return time.Now().In(a.loc).Format("2006-01-02") }

// bolehKelas: admin bebas; guru hanya kelas yang ia ajar (wali kelas / punya jadwal di kelas itu).
func (a *App) bolehKelas(r *http.Request, kelasID int64) (bool, error) {
	c := claimsOf(r)
	if c == nil || c.Role != "guru" {
		return true, nil
	}
	ids, err := a.kelasDiajarIDs(r, c)
	if err != nil {
		return false, err
	}
	return containsID(ids, kelasID), nil
}

func queryInt(r *http.Request, key string) int64 {
	n, _ := strconv.ParseInt(r.URL.Query().Get(key), 10, 64)
	return n
}

// GET /api/absensi?kelas_id=&tanggal=YYYY-MM-DD — daftar siswa kelas + status hari itu.
func (a *App) absensiGet(w http.ResponseWriter, r *http.Request) {
	kelasID := queryInt(r, "kelas_id")
	tgl := r.URL.Query().Get("tanggal")
	if tgl == "" {
		tgl = a.hariIni()
	}
	if _, err := time.Parse("2006-01-02", tgl); err != nil || kelasID <= 0 {
		fail(w, http.StatusUnprocessableEntity, "Kelas dan tanggal wajib diisi dengan benar.")
		return
	}
	allowed, err := a.bolehKelas(r, kelasID)
	if err != nil {
		serverError(w, err)
		return
	}
	if !allowed {
		fail(w, http.StatusForbidden, "Anda hanya dapat mengelola absensi kelas yang Anda ajar.")
		return
	}

	rows, err := a.db.QueryContext(r.Context(), `SELECT s.id_siswa, s.nama_siswa, COALESCE(s.nisn::text,''), COALESCE(h.status,''), COALESCE(h.keterangan,'')
		FROM siswa s LEFT JOIN absensi_harian h ON h.id_siswa = s.id_siswa AND h.tanggal = $2::date
		WHERE s.id_kelas = $1 ORDER BY s.nama_siswa`, kelasID, tgl)
	if err != nil {
		serverError(w, err)
		return
	}
	defer rows.Close()

	out := []M{}
	terisi := 0
	for rows.Next() {
		var id int64
		var nama, nisn, st, ket string
		if err := rows.Scan(&id, &nama, &nisn, &st, &ket); err != nil {
			serverError(w, err)
			return
		}
		if st != "" {
			terisi++
		}
		out = append(out, M{"id_siswa": id, "nama_siswa": nama, "nisn": nisn, "status": st, "keterangan": ket})
	}
	if err := rows.Err(); err != nil {
		serverError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, M{"tanggal": tgl, "kelas_id": kelasID, "sudah_diisi": terisi > 0, "data": out})
}

// POST /api/absensi — simpan (upsert) absensi satu kelas untuk satu tanggal.
func (a *App) absensiSimpan(w http.ResponseWriter, r *http.Request) {
	var in struct {
		KelasID int64  `json:"kelas_id"`
		Tanggal string `json:"tanggal"`
		Items   []struct {
			IDSiswa    int64  `json:"id_siswa"`
			Status     string `json:"status"`
			Keterangan string `json:"keterangan"`
		} `json:"items"`
	}
	if err := decodeJSON(r, &in); err != nil {
		fail(w, http.StatusBadRequest, "Permintaan tidak valid.")
		return
	}
	tgl, err := time.Parse("2006-01-02", in.Tanggal)
	if err != nil || in.KelasID <= 0 || len(in.Items) == 0 {
		fail(w, http.StatusUnprocessableEntity, "Kelas, tanggal, dan data absensi wajib diisi.")
		return
	}
	if in.Tanggal > a.hariIni() {
		fail(w, http.StatusUnprocessableEntity, "Tidak dapat mengisi absensi untuk tanggal yang belum tiba.")
		return
	}
	if len(in.Items) > 300 {
		fail(w, http.StatusUnprocessableEntity, "Terlalu banyak data dalam satu permintaan.")
		return
	}
	_ = tgl

	allowed, err := a.bolehKelas(r, in.KelasID)
	if err != nil {
		serverError(w, err)
		return
	}
	if !allowed {
		fail(w, http.StatusForbidden, "Anda hanya dapat mengelola absensi kelas yang Anda ajar.")
		return
	}

	// Hanya siswa yang benar-benar ada di kelas tersebut yang boleh disimpan
	valid := map[int64]bool{}
	srows, err := a.db.QueryContext(r.Context(), `SELECT id_siswa FROM siswa WHERE id_kelas = $1`, in.KelasID)
	if err != nil {
		serverError(w, err)
		return
	}
	for srows.Next() {
		var id int64
		if err := srows.Scan(&id); err != nil {
			srows.Close()
			serverError(w, err)
			return
		}
		valid[id] = true
	}
	if err := srows.Err(); err != nil {
		srows.Close()
		serverError(w, err)
		return
	}
	srows.Close()

	oleh := ""
	if c := claimsOf(r); c != nil {
		oleh = c.Name
	}

	// Siswa yang SUDAH alfa sebelumnya tidak dikabari lagi saat absensi disimpan ulang.
	sudahAlfa := map[int64]bool{}
	if prows, err := a.db.QueryContext(r.Context(), `SELECT ab.id_siswa FROM absensi_harian ab JOIN siswa s ON s.id_siswa = ab.id_siswa
		WHERE s.id_kelas = $1 AND ab.tanggal = $2::date AND ab.status = 'alfa'`, in.KelasID, in.Tanggal); err == nil {
		for prows.Next() {
			var id int64
			if prows.Scan(&id) == nil {
				sudahAlfa[id] = true
			}
		}
		prows.Close()
	}

	type barisAbsen struct {
		idSiswa int64
		status  string
		ket     any
	}
	seen := map[int64]bool{}
	var baruAlfa []int64
	batch := make([]barisAbsen, 0, len(in.Items))

	for _, it := range in.Items {
		st := strings.ToLower(strings.TrimSpace(it.Status))
		if !statusAbsen[st] {
			fail(w, http.StatusUnprocessableEntity, "Status absensi tidak valid.")
			return
		}
		if !valid[it.IDSiswa] {
			fail(w, http.StatusUnprocessableEntity, "Ada siswa yang bukan anggota kelas ini.")
			return
		}
		if seen[it.IDSiswa] {
			continue
		}
		seen[it.IDSiswa] = true
		if st == "alfa" && !sudahAlfa[it.IDSiswa] {
			baruAlfa = append(baruAlfa, it.IDSiswa)
		}
		ket := strings.TrimSpace(it.Keterangan)
		if len([]rune(ket)) > 300 {
			ket = string([]rune(ket)[:300])
		}
		batch = append(batch, barisAbsen{
			idSiswa: it.IDSiswa,
			status:  st,
			ket:     nullIfEmpty(ket),
		})
	}

	if len(batch) == 0 {
		fail(w, http.StatusUnprocessableEntity, "Tidak ada data absensi valid untuk disimpan.")
		return
	}

	tx, err := a.db.BeginTx(r.Context(), nil)
	if err != nil {
		serverError(w, err)
		return
	}
	defer tx.Rollback()

	const upsertSQL = `INSERT INTO absensi_harian (id_siswa, id_kelas, tanggal, status, keterangan, dicatat_oleh, diperbarui)
		VALUES ($1, $2, $3::date, $4, $5, $6, NOW())
		ON CONFLICT (id_siswa, tanggal) DO UPDATE SET
			status = EXCLUDED.status,
			keterangan = EXCLUDED.keterangan,
			id_kelas = EXCLUDED.id_kelas,
			dicatat_oleh = EXCLUDED.dicatat_oleh,
			diperbarui = NOW()`

	stmt, err := tx.PrepareContext(r.Context(), upsertSQL)
	if err != nil {
		serverError(w, err)
		return
	}
	defer stmt.Close()

	for _, b := range batch {
		if _, err := stmt.ExecContext(r.Context(), b.idSiswa, in.KelasID, in.Tanggal, b.status, b.ket, oleh); err != nil {
			serverError(w, err)
			return
		}
	}
	if err := tx.Commit(); err != nil {
		serverError(w, err)
		return
	}

	n := len(batch)
	a.catat(r, "simpan", "absensi", in.Tanggal+" · kelas id "+strconv.FormatInt(in.KelasID, 10)+" · "+strconv.Itoa(n)+" siswa")

	// Hanya untuk absensi hari ini (mengisi ulang hari lampau tidak memicu pesan ke orang tua).
	dikabari := 0
	if len(baruAlfa) > 0 && in.Tanggal == a.hariIni() && a.waSiap(r.Context()) && !a.pengaturanMati(r.Context(), "wa_absensi") {
		go a.waAlfa(in.Tanggal, baruAlfa)
		dikabari = len(baruAlfa)
	}
	ok(w, "Absensi berhasil disimpan", M{"disimpan": n, "wa_dijadwalkan": dikabari})
}

func bulanRentang(bulan string) (string, string, bool) {
	t, err := time.Parse("2006-01", bulan)
	if err != nil {
		return "", "", false
	}
	return t.Format("2006-01-02"), t.AddDate(0, 1, 0).Format("2006-01-02"), true
}

// GET /api/absensi/rekap?kelas_id=&bulan=YYYY-MM — rekap per siswa.
func (a *App) absensiRekap(w http.ResponseWriter, r *http.Request) {
	kelasID := queryInt(r, "kelas_id")
	bulan := r.URL.Query().Get("bulan")
	if bulan == "" {
		bulan = time.Now().In(a.loc).Format("2006-01")
	}
	awal, akhir, valid := bulanRentang(bulan)
	if !valid || kelasID <= 0 {
		fail(w, http.StatusUnprocessableEntity, "Kelas dan bulan wajib diisi dengan benar.")
		return
	}
	allowed, err := a.bolehKelas(r, kelasID)
	if err != nil {
		serverError(w, err)
		return
	}
	if !allowed {
		fail(w, http.StatusForbidden, "Anda hanya dapat melihat absensi kelas yang Anda ajar.")
		return
	}
	// periode=semester: pakai tanggal semester dari Profil Sekolah (bukan satu bulan)
	periode := "bulan"
	if r.URL.Query().Get("periode") == "semester" {
		sem, okSem := a.ambilSemester(r.Context())
		if !okSem {
			fail(w, http.StatusUnprocessableEntity, "Tanggal mulai dan akhir semester belum diisi (menu Profil Sekolah → Pengaturan Akademik).")
			return
		}
		awal, akhir, periode = sem.Mulai, sem.AkhirEksklusif, "semester"
	}

	rows, err := a.db.QueryContext(r.Context(), `SELECT s.id_siswa, s.nama_siswa, COALESCE(s.nisn::text,''),
		COUNT(*) FILTER (WHERE h.status = 'hadir'), COUNT(*) FILTER (WHERE h.status = 'izin'),
		COUNT(*) FILTER (WHERE h.status = 'sakit'), COUNT(*) FILTER (WHERE h.status = 'alfa')
		FROM siswa s LEFT JOIN absensi_harian h ON h.id_siswa = s.id_siswa AND h.tanggal >= $2::date AND h.tanggal < $3::date
		WHERE s.id_kelas = $1 GROUP BY s.id_siswa, s.nama_siswa, s.nisn ORDER BY s.nama_siswa`, kelasID, awal, akhir)
	if err != nil {
		serverError(w, err)
		return
	}
	defer rows.Close()

	out := []M{}
	for rows.Next() {
		var id int64
		var nama, nisn string
		var h, i, s, al int
		if err := rows.Scan(&id, &nama, &nisn, &h, &i, &s, &al); err != nil {
			serverError(w, err)
			return
		}
		total := h + i + s + al
		persen := 0.0
		if total > 0 {
			persen = float64(int(float64(h)/float64(total)*1000+0.5)) / 10
		}
		out = append(out, M{"id_siswa": id, "nama_siswa": nama, "nisn": nisn, "hadir": h, "izin": i, "sakit": s, "alfa": al, "persen": persen})
	}
	if err := rows.Err(); err != nil {
		serverError(w, err)
		return
	}

	var hariEfektif int
	_ = a.db.QueryRowContext(r.Context(), `SELECT COUNT(DISTINCT tanggal) FROM absensi_harian WHERE id_kelas = $1 AND tanggal >= $2::date AND tanggal < $3::date`,
		kelasID, awal, akhir).Scan(&hariEfektif)

	writeJSON(w, http.StatusOK, M{"bulan": bulan, "periode": periode, "dari": awal, "sampai": hariSebelum(akhir), "hari_tercatat": hariEfektif, "data": out})
}

// GET /api/absensi-saya?bulan=YYYY-MM — portal orang tua: kehadiran anak sendiri.
func (a *App) absensiSaya(w http.ResponseWriter, r *http.Request) {
	c := claimsOf(r)
	bulan := r.URL.Query().Get("bulan")
	if bulan == "" {
		bulan = time.Now().In(a.loc).Format("2006-01")
	}
	awal, akhir, valid := bulanRentang(bulan)
	if !valid {
		fail(w, http.StatusUnprocessableEntity, "Bulan tidak valid.")
		return
	}
	rows, err := a.db.QueryContext(r.Context(), `SELECT tanggal::text, status, COALESCE(keterangan,'') FROM absensi_harian
		WHERE id_siswa = $1 AND tanggal >= $2::date AND tanggal < $3::date ORDER BY tanggal DESC`, c.ID, awal, akhir)
	if err != nil {
		serverError(w, err)
		return
	}
	defer rows.Close()

	list := []M{}
	sum := M{"hadir": 0, "izin": 0, "sakit": 0, "alfa": 0}
	for rows.Next() {
		var tgl, st, ket string
		if err := rows.Scan(&tgl, &st, &ket); err != nil {
			serverError(w, err)
			return
		}
		list = append(list, M{"tanggal": tgl[:10], "status": st, "keterangan": ket})
		if v, found := sum[st].(int); found {
			sum[st] = v + 1
		}
	}
	if err := rows.Err(); err != nil {
		serverError(w, err)
		return
	}
	// Ringkasan satu semester (bila tanggal semester sudah diisi admin)
	var semester any
	if sem, okSem := a.ambilSemester(r.Context()); okSem {
		ring := map[string]int{"hadir": 0, "izin": 0, "sakit": 0, "alfa": 0}
		if srows, err := a.db.QueryContext(r.Context(), `SELECT status, COUNT(*) FROM absensi_harian
			WHERE id_siswa = $1 AND tanggal >= $2::date AND tanggal < $3::date GROUP BY status`, c.ID, sem.Mulai, sem.AkhirEksklusif); err == nil {
			for srows.Next() {
				var st string
				var n int
				if srows.Scan(&st, &n) == nil {
					ring[st] = n
				}
			}
			srows.Close()
		}
		total := ring["hadir"] + ring["izin"] + ring["sakit"] + ring["alfa"]
		semester = M{"dari": sem.Mulai, "sampai": sem.AkhirInklusif, "ringkasan": ring, "total": total, "persen_hadir": persenHadir(ring["hadir"], total)}
	}
	writeJSON(w, http.StatusOK, M{"bulan": bulan, "ringkasan": sum, "semester": semester, "data": list})
}

// hariSebelum: tanggal (YYYY-MM-DD) sehari sebelum d; dipakai untuk menampilkan batas akhir yang inklusif.
func hariSebelum(d string) string {
	t, err := time.Parse("2006-01-02", d)
	if err != nil {
		return d
	}
	return t.AddDate(0, 0, -1).Format("2006-01-02")
}