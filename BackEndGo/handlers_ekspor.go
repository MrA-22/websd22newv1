package main

import (
	"encoding/csv"
	"net/http"
	"strings"
	"time"
)

// csvAman mencegah "CSV injection": sel yang diawali = + - @ dibaca Excel sebagai rumus.
func csvAman(s string) string {
	if s != "" && strings.ContainsRune("=+-@\t\r", rune(s[0])) {
		return "'" + s
	}
	return s
}

// GET /api/ekspor/{jenis} — unduh CSV (siswa, guru, nilai, absensi?bulan=YYYY-MM, ppdb, log). Admin.
func (a *App) ekspor(w http.ResponseWriter, r *http.Request) {
	jenis := r.PathValue("jenis")
	var header []string
	var query string
	var args []any

	switch jenis {
	case "siswa":
		header = []string{"NISN", "Nama", "Tanggal Lahir", "Kelas", "Alamat", "No HP Orang Tua"}
		query = `SELECT COALESCE(s.nisn::text,''), COALESCE(s.nama_siswa,''), COALESCE(s.tgll_siswa::text,''), COALESCE(k.nama_kelas,''), COALESCE(s.alamat,''), COALESCE(s.nohp_ortu,'')
			FROM siswa s LEFT JOIN kelas k ON k.id_kelas = s.id_kelas ORDER BY k.nama_kelas, s.nama_siswa`
	case "guru":
		header = []string{"NUPTK", "Nama", "Tanggal Lahir", "Mengajar", "Jabatan", "Alamat", "No HP"}
		query = `SELECT COALESCE(nuptk::text,''), COALESCE(nama_guru,''), COALESCE(tgll_guru::text,''), COALESCE(mengajar,''), COALESCE(jabatan,''), COALESCE(alamat_guru,''), COALESCE(nohp_guru,'')
			FROM guru ORDER BY nama_guru`
	case "nilai":
		header = []string{"NISN", "Nama", "Kelas", "Mata Pelajaran", "Tugas", "UTS", "UAS", "Nilai Akhir"}
		query = `SELECT COALESCE(s.nisn::text,''), COALESCE(s.nama_siswa,''), COALESCE(k.nama_kelas,''), COALESCE(m.mapel,''),
			COALESCE(n.nilai_tugas::text,''), COALESCE(n.nilai_uts::text,''), COALESCE(n.nilai_uas::text,''), COALESCE(n.nilai::text,'')
			FROM rekap_nilai n LEFT JOIN siswa s ON s.id_siswa = n.id_siswa LEFT JOIN kelas k ON k.id_kelas = n.id_kelas LEFT JOIN mapel m ON m.id_mapel = n.id_mapel
			ORDER BY k.nama_kelas, s.nama_siswa, m.mapel`
	case "absensi":
		bulan := r.URL.Query().Get("bulan")
		if bulan == "" {
			bulan = time.Now().In(a.loc).Format("2006-01")
		}
		awal, akhir, valid := bulanRentang(bulan)
		if !valid {
			fail(w, http.StatusUnprocessableEntity, "Bulan tidak valid.")
			return
		}
		header = []string{"Tanggal", "NISN", "Nama", "Kelas", "Status", "Keterangan"}
		query = `SELECT h.tanggal::text, COALESCE(s.nisn::text,''), COALESCE(s.nama_siswa,''), COALESCE(k.nama_kelas,''), h.status, COALESCE(h.keterangan,'')
			FROM absensi_harian h LEFT JOIN siswa s ON s.id_siswa = h.id_siswa LEFT JOIN kelas k ON k.id_kelas = h.id_kelas
			WHERE h.tanggal >= $1::date AND h.tanggal < $2::date ORDER BY h.tanggal, k.nama_kelas, s.nama_siswa`
		args = []any{awal, akhir}
		jenis = "absensi_" + bulan
	case "ppdb":
		header = []string{"No Pendaftaran", "Nama", "Tempat Lahir", "Tanggal Lahir", "JK", "Alamat", "Asal Sekolah", "Nama Orang Tua", "No HP", "Email", "Status", "Catatan", "Waktu Daftar"}
		query = `SELECT COALESCE(no_daftar,''), nama, COALESCE(tempat_lahir,''), tanggal_lahir::text, COALESCE(jenis_kelamin,''), COALESCE(alamat,''), COALESCE(asal_sekolah,''),
			COALESCE(nama_ortu,''), COALESCE(nohp_ortu,''), COALESCE(email,''), status, COALESCE(catatan,''), to_char(dibuat AT TIME ZONE 'Asia/Makassar','YYYY-MM-DD HH24:MI')
			FROM ppdb_pendaftar ORDER BY id`
	case "log":
		header = []string{"Waktu", "Pengguna", "Peran", "Aksi", "Objek", "Keterangan", "IP"}
		query = `SELECT to_char(waktu AT TIME ZONE 'Asia/Makassar','YYYY-MM-DD HH24:MI:SS'), COALESCE(pengguna,''), peran, aksi, COALESCE(objek,''), COALESCE(keterangan,''), COALESCE(ip,'')
			FROM log_aktivitas ORDER BY id DESC LIMIT 5000`
	default:
		fail(w, http.StatusNotFound, "Jenis data tidak dikenal.")
		return
	}

	rows, err := a.db.QueryContext(r.Context(), query, args...)
	if err != nil {
		serverError(w, err)
		return
	}
	defer rows.Close()

	w.Header().Set("Content-Type", "text/csv; charset=utf-8")
	w.Header().Set("Content-Disposition", `attachment; filename="`+jenis+"_"+a.hariIni()+`.csv"`)
	w.Header().Set("Cache-Control", "no-store")
	_, _ = w.Write([]byte("\xEF\xBB\xBF")) // BOM agar Excel membaca UTF-8 dengan benar
	cw := csv.NewWriter(w)
	_ = cw.Write(header)

	n := len(header)
	for rows.Next() {
		vals := make([]string, n)
		ptrs := make([]any, n)
		for i := range vals {
			ptrs[i] = &vals[i]
		}
		if err := rows.Scan(ptrs...); err != nil {
			break
		}
		for i := range vals {
			vals[i] = csvAman(vals[i])
		}
		_ = cw.Write(vals)
	}
	cw.Flush()
	a.catat(r, "ekspor", "data", jenis)
}
