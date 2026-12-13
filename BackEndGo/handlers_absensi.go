package main

import (
	"database/sql"
	"net/http"
	"strconv"
	"strings"
	"time"
)

// Absensi harian siswa. Tabel `absensi_harian` dibuat otomatis saat API start (lihat ensureSchema).
// Hak akses: admin semua kelas; guru hanya kelas yang ia wali (sama seperti nilai).

var statusAbsensi = map[string]bool{"hadir": true, "izin": true, "sakit": true, "alfa": true}

// hariIni = tanggal hari ini menurut zona waktu sekolah (SCHOOL_TIMEZONE), format YYYY-MM-DD.
func (a *App) hariIni() string {
	return time.Now().In(a.loc).Format("2006-01-02")
}

// awalBulan membaca "YYYY-MM"; kosong = bulan berjalan. Hasil: tanggal 1 bulan itu (UTC).
func (a *App) awalBulan(s string) (time.Time, bool) {
	s = strings.TrimSpace(s)
	if s == "" {
		n := time.Now().In(a.loc)
		return time.Date(n.Year(), n.Month(), 1, 0, 0, 0, 0, time.UTC), true
	}
	t, err := time.Parse("2006-01", s)
	if err != nil {
		return time.Time{}, false
	}
	return t, true
}

func persen(hadir, total int) float64 {
	if total <= 0 {
		return 0
	}
	return float64(int(float64(hadir)/float64(total)*1000+0.5)) / 10
}

// kelasAbsensi memvalidasi kelas_id dan hak akses. Mengembalikan false bila respons error sudah dikirim.
func (a *App) kelasAbsensi(w http.ResponseWriter, r *http.Request, kelasID int64) bool {
	if kelasID <= 0 {
		fail(w, http.StatusUnprocessableEntity, "Kelas wajib dipilih.")
		return false
	}
	var ada bool
	if err := a.db.QueryRowContext(r.Context(), `SELECT EXISTS(SELECT 1 FROM kelas WHERE id_kelas = $1)`, kelasID).Scan(&ada); err != nil {
		serverError(w, err)
		return false
	}
	if !ada {
		fail(w, http.StatusNotFound, "Kelas tidak ditemukan.")
		return false
	}
	boleh, err := a.kelasBolehDiakses(r, kelasID)
	if err != nil {
		serverError(w, err)
		return false
	}
	if !boleh {
		fail(w, http.StatusForbidden, "Anda hanya dapat mengakses kelas yang Anda ampu.")
		return false
	}
	return true
}

// GET /api/absensi?kelas_id=1&tanggal=2026-12-14 — daftar siswa satu kelas beserta status hari itu.
func (a *App) absensiList(w http.ResponseWriter, r *http.Request) {
	kelasID, _ := strconv.ParseInt(r.URL.Query().Get("kelas_id"), 10, 64)
	if !a.kelasAbsensi(w, r, kelasID) {
		return
	}
	tanggal := strings.TrimSpace(r.URL.Query().Get("tanggal"))
	if tanggal == "" {
		tanggal = a.hariIni()
	}
	tgl, err := time.Parse("2006-01-02", tanggal)
	if err != nil {
		fail(w, http.StatusUnprocessableEntity, "Tanggal tidak valid.")
		return
	}

	rows, err := a.db.QueryContext(r.Context(), `SELECT s.id_siswa, s.nama_siswa, COALESCE(s.nisn::text,''),
		COALESCE(ab.status,''), COALESCE(ab.keterangan,''), COALESCE(s.nohp_ortu,'')
		FROM siswa s
		LEFT JOIN absensi_harian ab ON ab.id_siswa = s.id_siswa AND ab.tanggal = $2
		WHERE s.id_kelas = $1
		ORDER BY s.nama_siswa`, kelasID, tgl)
	if err != nil {
		serverError(w, err)
		return
	}
	defer rows.Close()

	out := []M{}
	sudah := false
	for rows.Next() {
		var id int64
		var nama, nisn, status, ket, hp string
		if err := rows.Scan(&id, &nama, &nisn, &status, &ket, &hp); err != nil {
			serverError(w, err)
			return
		}
		if status != "" {
			sudah = true
		}
		out = append(out, M{"id_siswa": id, "nama_siswa": nama, "nisn": nisn, "status": status, "keterangan": ket, "nohp_ortu": hp})
	}
	if err := rows.Err(); err != nil {
		serverError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, M{"status": "success", "tanggal": tanggal, "sudah_diisi": sudah, "data": out})
}

// POST /api/absensi — simpan absensi satu kelas untuk satu tanggal (boleh diulang: data lama diperbarui).
func (a *App) absensiStore(w http.ResponseWriter, r *http.Request) {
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
	if !a.kelasAbsensi(w, r, in.KelasID) {
		return
	}
	tgl, err := time.Parse("2006-01-02", strings.TrimSpace(in.Tanggal))
	if err != nil {
		fail(w, http.StatusUnprocessableEntity, "Tanggal tidak valid.")
		return
	}
	if tgl.Format("2006-01-02") > a.hariIni() {
		fail(w, http.StatusUnprocessableEntity, "Absensi tidak dapat diisi untuk tanggal yang belum tiba.")
		return
	}
	if len(in.Items) == 0 || len(in.Items) > 200 {
		fail(w, http.StatusUnprocessableEntity, "Daftar absensi kosong atau terlalu banyak.")
		return
	}

	// Hanya siswa yang memang berada di kelas ini yang boleh disimpan.
	srows, err := a.db.QueryContext(r.Context(), `SELECT id_siswa FROM siswa WHERE id_kelas = $1`, in.KelasID)
	if err != nil {
		serverError(w, err)
		return
	}
	valid := map[int64]bool{}
	for srows.Next() {
		var id int64
		if err := srows.Scan(&id); err != nil {
			srows.Close()
			serverError(w, err)
			return
		}
		valid[id] = true
	}
	srows.Close()
	if err := srows.Err(); err != nil {
		serverError(w, err)
		return
	}

	pencatat := claimsOf(r).Name
	tx, err := a.db.BeginTx(r.Context(), nil)
	if err != nil {
		serverError(w, err)
		return
	}
	defer tx.Rollback()

	seen := map[int64]bool{}
	for _, it := range in.Items {
		st := strings.ToLower(strings.TrimSpace(it.Status))
		if !valid[it.IDSiswa] {
			fail(w, http.StatusUnprocessableEntity, "Ada siswa yang bukan anggota kelas ini.")
			return
		}
		if !statusAbsensi[st] {
			fail(w, http.StatusUnprocessableEntity, "Status absensi harus hadir, izin, sakit, atau alfa.")
			return
		}
		if seen[it.IDSiswa] {
			continue
		}
		seen[it.IDSiswa] = true
		ket := stripTags(it.Keterangan)
		if rs := []rune(ket); len(rs) > 200 {
			ket = string(rs[:200])
		}
		if _, err := tx.ExecContext(r.Context(), `INSERT INTO absensi_harian (id_siswa, id_kelas, tanggal, status, keterangan, dicatat_oleh, diubah)
			VALUES ($1, $2, $3, $4, $5, $6, NOW())
			ON CONFLICT (id_siswa, tanggal) DO UPDATE SET id_kelas = EXCLUDED.id_kelas, status = EXCLUDED.status,
				keterangan = EXCLUDED.keterangan, dicatat_oleh = EXCLUDED.dicatat_oleh, diubah = NOW()`,
			it.IDSiswa, in.KelasID, tgl, st, ket, pencatat); err != nil {
			serverError(w, err)
			return
		}
	}
	if err := tx.Commit(); err != nil {
		serverError(w, err)
		return
	}
	ok(w, "Absensi berhasil disimpan", M{"jumlah": len(seen)})
}

// GET /api/absensi/rekap?kelas_id=1&bulan=2026-12 — rekap per siswa untuk satu bulan.
func (a *App) absensiRekap(w http.ResponseWriter, r *http.Request) {
	kelasID, _ := strconv.ParseInt(r.URL.Query().Get("kelas_id"), 10, 64)
	if !a.kelasAbsensi(w, r, kelasID) {
		return
	}
	awal, valid := a.awalBulan(r.URL.Query().Get("bulan"))
	if !valid {
		fail(w, http.StatusUnprocessableEntity, "Bulan tidak valid (format YYYY-MM).")
		return
	}
	akhir := awal.AddDate(0, 1, 0)

	rows, err := a.db.QueryContext(r.Context(), `SELECT s.id_siswa, s.nama_siswa, COALESCE(s.nohp_ortu,''),
		COUNT(*) FILTER (WHERE ab.status = 'hadir'),
		COUNT(*) FILTER (WHERE ab.status = 'izin'),
		COUNT(*) FILTER (WHERE ab.status = 'sakit'),
		COUNT(*) FILTER (WHERE ab.status = 'alfa')
		FROM siswa s
		LEFT JOIN absensi_harian ab ON ab.id_siswa = s.id_siswa AND ab.tanggal >= $2 AND ab.tanggal < $3
		WHERE s.id_kelas = $1
		GROUP BY s.id_siswa, s.nama_siswa, s.nohp_ortu
		ORDER BY s.nama_siswa`, kelasID, awal, akhir)
	if err != nil {
		serverError(w, err)
		return
	}
	defer rows.Close()

	out := []M{}
	for rows.Next() {
		var id int64
		var nama, hp string
		var h, i, s, al int
		if err := rows.Scan(&id, &nama, &hp, &h, &i, &s, &al); err != nil {
			serverError(w, err)
			return
		}
		out = append(out, M{"id_siswa": id, "nama_siswa": nama, "nohp_ortu": hp, "hadir": h, "izin": i, "sakit": s, "alfa": al,
			"persen_hadir": persen(h, h+i+s+al)})
	}
	if err := rows.Err(); err != nil {
		serverError(w, err)
		return
	}

	var hari int
	if err := a.db.QueryRowContext(r.Context(), `SELECT COUNT(DISTINCT tanggal) FROM absensi_harian
		WHERE id_kelas = $1 AND tanggal >= $2 AND tanggal < $3`, kelasID, awal, akhir).Scan(&hari); err != nil {
		serverError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, M{"status": "success", "bulan": awal.Format("2006-01"), "hari_tercatat": hari, "data": out})
}

// GET /api/absensi-saya?bulan=2026-12 — portal orang tua: kehadiran anaknya sendiri.
func (a *App) absensiSaya(w http.ResponseWriter, r *http.Request) {
	c := claimsOf(r)
	awal, valid := a.awalBulan(r.URL.Query().Get("bulan"))
	if !valid {
		fail(w, http.StatusUnprocessableEntity, "Bulan tidak valid (format YYYY-MM).")
		return
	}
	akhir := awal.AddDate(0, 1, 0)

	rows, err := a.db.QueryContext(r.Context(), `SELECT to_char(tanggal, 'YYYY-MM-DD'), status, COALESCE(keterangan,'')
		FROM absensi_harian WHERE id_siswa = $1 AND tanggal >= $2 AND tanggal < $3
		ORDER BY tanggal DESC`, c.ID, awal, akhir)
	if err != nil {
		serverError(w, err)
		return
	}
	defer rows.Close()

	catatan := []M{}
	bulanIni := map[string]int{"hadir": 0, "izin": 0, "sakit": 0, "alfa": 0}
	for rows.Next() {
		var tgl, st, ket string
		if err := rows.Scan(&tgl, &st, &ket); err != nil {
			serverError(w, err)
			return
		}
		bulanIni[st]++
		catatan = append(catatan, M{"tanggal": tgl, "status": st, "keterangan": ket})
	}
	if err := rows.Err(); err != nil {
		serverError(w, err)
		return
	}

	// Total keseluruhan (semua tanggal tercatat)
	semua := map[string]int{"hadir": 0, "izin": 0, "sakit": 0, "alfa": 0}
	trows, err := a.db.QueryContext(r.Context(), `SELECT status, COUNT(*) FROM absensi_harian WHERE id_siswa = $1 GROUP BY status`, c.ID)
	if err != nil {
		serverError(w, err)
		return
	}
	defer trows.Close()
	for trows.Next() {
		var st string
		var n int
		if err := trows.Scan(&st, &n); err != nil {
			serverError(w, err)
			return
		}
		semua[st] = n
	}
	if err := trows.Err(); err != nil {
		serverError(w, err)
		return
	}

	totBulan := bulanIni["hadir"] + bulanIni["izin"] + bulanIni["sakit"] + bulanIni["alfa"]
	totSemua := semua["hadir"] + semua["izin"] + semua["sakit"] + semua["alfa"]
	writeJSON(w, http.StatusOK, M{
		"status": "success", "bulan": awal.Format("2006-01"),
		"bulan_ini": M{"hadir": bulanIni["hadir"], "izin": bulanIni["izin"], "sakit": bulanIni["sakit"], "alfa": bulanIni["alfa"],
			"total": totBulan, "persen_hadir": persen(bulanIni["hadir"], totBulan)},
		"keseluruhan": M{"hadir": semua["hadir"], "izin": semua["izin"], "sakit": semua["sakit"], "alfa": semua["alfa"],
			"total": totSemua, "persen_hadir": persen(semua["hadir"], totSemua)},
		"catatan": catatan,
	})
}

// hapusAbsensiSiswa dipakai saat siswa dihapus agar absensi dan catatan rapornya tidak menjadi data yatim.
func hapusAbsensiSiswa(tx *sql.Tx, r *http.Request, idSiswa int64) error {
	if _, err := tx.ExecContext(r.Context(), `DELETE FROM absensi_harian WHERE id_siswa = $1`, idSiswa); err != nil {
		return err
	}
	_, err := tx.ExecContext(r.Context(), `DELETE FROM catatan_rapor WHERE id_siswa = $1`, idSiswa)
	return err
}
