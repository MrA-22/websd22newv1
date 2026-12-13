package main

import (
	"net/http"
	"strconv"
	"strings"
	"time"
)

// POST /api/kenaikan-kelas — pindahkan siswa satu kelas ke kelas lain sekaligus (admin).
// arsipkan_nilai=true: nilai lama disalin ke arsip lalu dikosongkan (siap semester/tahun ajaran baru).
// arsipkan_nilai=false: nilai tetap ada dan ikut pindah ke kelas baru.
func (a *App) kenaikanKelas(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Dari    int64   `json:"dari_kelas_id"`
		Ke      int64   `json:"ke_kelas_id"`
		IDSiswa []int64 `json:"id_siswa"`
		Arsip   bool    `json:"arsipkan_nilai"`
	}
	if err := decodeJSON(r, &in); err != nil {
		fail(w, http.StatusBadRequest, "Permintaan tidak valid.")
		return
	}
	if in.Dari <= 0 || in.Ke <= 0 || in.Dari == in.Ke {
		fail(w, http.StatusUnprocessableEntity, "Pilih kelas asal dan kelas tujuan yang berbeda.")
		return
	}

	var namaDari, namaKe string
	err := a.db.QueryRowContext(r.Context(), `SELECT COALESCE((SELECT nama_kelas FROM kelas WHERE id_kelas = $1),''), COALESCE((SELECT nama_kelas FROM kelas WHERE id_kelas = $2),'')`,
		in.Dari, in.Ke).Scan(&namaDari, &namaKe)
	if err != nil {
		serverError(w, err)
		return
	}
	if namaDari == "" || namaKe == "" {
		fail(w, http.StatusUnprocessableEntity, "Kelas asal atau tujuan tidak valid.")
		return
	}

	tx, err := a.db.BeginTx(r.Context(), nil)
	if err != nil {
		serverError(w, err)
		return
	}
	defer tx.Rollback()

	// Daftar siswa yang dipindah (semua siswa kelas asal bila id_siswa kosong)
	q := `SELECT id_siswa FROM siswa WHERE id_kelas = $1`
	args := []any{in.Dari}
	if len(in.IDSiswa) > 0 {
		cond, a2 := inClause("id_siswa", 2, in.IDSiswa)
		q += " AND " + cond
		args = append(args, a2...)
	}
	srows, err := tx.QueryContext(r.Context(), q, args...)
	if err != nil {
		serverError(w, err)
		return
	}
	ids := []int64{}
	for srows.Next() {
		var id int64
		if err := srows.Scan(&id); err != nil {
			srows.Close()
			serverError(w, err)
			return
		}
		ids = append(ids, id)
	}
	srows.Close()

	if len(ids) == 0 {
		fail(w, http.StatusUnprocessableEntity, "Tidak ada siswa yang dipindahkan.")
		return
	}
	if len(in.IDSiswa) > 0 && len(ids) != len(in.IDSiswa) {
		fail(w, http.StatusUnprocessableEntity, "Ada siswa yang bukan anggota kelas asal.")
		return
	}

	cond, idArgs := inClause("n.id_siswa", 1, ids)
	arsip := 0
	if in.Arsip {
		var ta, sm string
		_ = tx.QueryRowContext(r.Context(), `SELECT COALESCE(tahun_ajaran,''), COALESCE(semester,'') FROM identitas_sekolah ORDER BY id LIMIT 1`).Scan(&ta, &sm)
		argsA := append([]any{ta, sm}, idArgs...)
		condA, _ := inClause("n.id_siswa", 3, ids)
		res, err := tx.ExecContext(r.Context(), `INSERT INTO arsip_nilai (id_siswa, nama_siswa, nama_kelas, mapel, nilai, tahun_ajaran, semester)
			SELECT n.id_siswa, COALESCE(s.nama_siswa,''), COALESCE(k.nama_kelas,''), COALESCE(m.mapel,''), n.nilai, $1, $2
			FROM rekap_nilai n LEFT JOIN siswa s ON s.id_siswa = n.id_siswa LEFT JOIN kelas k ON k.id_kelas = n.id_kelas
			LEFT JOIN mapel m ON m.id_mapel = n.id_mapel WHERE `+condA, argsA...)
		if err != nil {
			serverError(w, err)
			return
		}
		n, _ := res.RowsAffected()
		arsip = int(n)
		if _, err := tx.ExecContext(r.Context(), `DELETE FROM rekap_nilai n WHERE `+cond, idArgs...); err != nil {
			serverError(w, err)
			return
		}
	} else {
		argsU := append([]any{in.Ke}, idArgs...)
		condU, _ := inClause("id_siswa", 2, ids)
		if _, err := tx.ExecContext(r.Context(), `UPDATE rekap_nilai SET id_kelas = $1 WHERE `+condU, argsU...); err != nil {
			serverError(w, err)
			return
		}
	}

	argsS := append([]any{in.Ke}, idArgs...)
	condS, _ := inClause("id_siswa", 2, ids)
	if _, err := tx.ExecContext(r.Context(), `UPDATE siswa SET id_kelas = $1 WHERE `+condS, argsS...); err != nil {
		serverError(w, err)
		return
	}
	if err := tx.Commit(); err != nil {
		serverError(w, err)
		return
	}

	a.cache.Flush("siswa", "kelas")
	a.catat(r, "naik kelas", "siswa", strconv.Itoa(len(ids))+" siswa: "+namaDari+" → "+namaKe+func() string {
		if in.Arsip {
			return " (nilai diarsipkan)"
		}
		return ""
	}())
	ok(w, strconv.Itoa(len(ids))+" siswa dipindahkan ke kelas "+namaKe, M{"dipindahkan": len(ids), "nilai_diarsipkan": arsip})
}

// GET /api/kenaikan-kelas/riwayat — ringkasan arsip nilai per tahun ajaran/semester.
func (a *App) kenaikanRiwayat(w http.ResponseWriter, r *http.Request) {
	rows, err := a.db.QueryContext(r.Context(), `SELECT COALESCE(tahun_ajaran,''), COALESCE(semester,''), COUNT(DISTINCT id_siswa), COUNT(*), MAX(diarsipkan)
		FROM arsip_nilai GROUP BY tahun_ajaran, semester ORDER BY MAX(diarsipkan) DESC LIMIT 20`)
	if err != nil {
		serverError(w, err)
		return
	}
	defer rows.Close()
	out := []M{}
	for rows.Next() {
		var ta, sm string
		var siswa, baris int
		var kapan time.Time
		if err := rows.Scan(&ta, &sm, &siswa, &baris, &kapan); err != nil {
			serverError(w, err)
			return
		}
		out = append(out, M{"tahun_ajaran": strings.TrimSpace(ta), "semester": sm, "siswa": siswa, "nilai": baris, "diarsipkan": kapan.Format(time.RFC3339)})
	}
	if err := rows.Err(); err != nil {
		serverError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, out)
}
