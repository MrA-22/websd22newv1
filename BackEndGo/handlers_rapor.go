package main

import (
	"context"
	"database/sql"
	"errors"
	"math"
	"net/http"
	"strconv"
	"strings"
)

// Rapor: menggabungkan nilai, rata-rata, peringkat, rekap absensi, dan catatan wali kelas.
// PDF dibuat di browser (jsPDF) dari JSON yang dikirim endpoint di bawah ini.
//   GET /api/rapor?kelas_id=      admin / wali kelas — rapor seluruh siswa satu kelas
//   PUT /api/rapor/catatan        admin / wali kelas — simpan catatan wali kelas satu siswa
//   GET /api/rapor-saya           orang tua — rapor anaknya sendiri

func persen(part, total int) float64 {
	if total <= 0 {
		return 0
	}
	return math.Round((float64(part)/float64(total))*1000) / 10
}

func (a *App) kelasAbsensi(w http.ResponseWriter, r *http.Request, kelasID int64) bool {
	if kelasID <= 0 {
		fail(w, http.StatusBadRequest, "ID kelas tidak valid.")
		return false
	}
	var exists int
	err := a.db.QueryRowContext(r.Context(), `SELECT 1 FROM kelas WHERE id_kelas = $1`, kelasID).Scan(&exists)
	if errors.Is(err, sql.ErrNoRows) {
		fail(w, http.StatusNotFound, "Kelas tidak ditemukan.")
		return false
	}
	if err != nil {
		serverError(w, err)
		return false
	}
	return true
}

// identitasRapor mengambil identitas sekolah beserta tahun ajaran & semester yang sedang aktif.
func (a *App) identitasRapor(ctx context.Context) (M, string, string, error) {
	var n, al, kp, nup, ta, sm string
	err := a.db.QueryRowContext(ctx, `SELECT COALESCE(nama_sekolah,''), COALESCE(alamat_sekolah,''), COALESCE(namakp_sekolah,''),
		COALESCE(nuptkkp::text,''), COALESCE(tahun_ajaran,''), COALESCE(semester,'')
		FROM identitas_sekolah ORDER BY id LIMIT 1`).Scan(&n, &al, &kp, &nup, &ta, &sm)
	if err != nil && !errors.Is(err, sql.ErrNoRows) {
		return nil, "", "", err
	}
	ident := M{"nama_sekolah": n, "alamat_sekolah": al, "kepala_sekolah": kp, "nuptk_kepala": nup, "tahun_ajaran": ta, "semester": sm}
	return ident, ta, sm, nil
}

// buildRapor menyusun satu rapor. Mengembalikan sql.ErrNoRows bila siswa tidak ada.
func (a *App) buildRapor(ctx context.Context, id int64, ident M, ta, sm string) (M, error) {
	var nama, nisn, lahir, kelasNama, wali string
	var kid sql.NullInt64
	err := a.db.QueryRowContext(ctx, `SELECT s.nama_siswa, COALESCE(s.nisn::text,''), COALESCE(s.tgll_siswa::text,''), s.id_kelas,
		COALESCE(k.nama_kelas,''), COALESCE(k.wali_kelas,'')
		FROM siswa s LEFT JOIN kelas k ON k.id_kelas = s.id_kelas WHERE s.id_siswa = $1`, id).Scan(&nama, &nisn, &lahir, &kid, &kelasNama, &wali)
	if err != nil {
		return nil, err
	}

	nrows, err := a.db.QueryContext(ctx, `SELECT m.mapel, n.nilai FROM rekap_nilai n JOIN mapel m ON m.id_mapel = n.id_mapel
		WHERE n.id_siswa = $1 ORDER BY m.mapel`, id)
	if err != nil {
		return nil, err
	}
	nilai := []M{}
	sum := 0
	for nrows.Next() {
		var mp string
		var nl int
		if err := nrows.Scan(&mp, &nl); err != nil {
			nrows.Close()
			return nil, err
		}
		sum += nl
		nilai = append(nilai, M{"mata_pelajaran": mp, "nilai": nl})
	}
	nrows.Close()
	if err := nrows.Err(); err != nil {
		return nil, err
	}

	var rata any
	if len(nilai) > 0 {
		rata = float64(int(float64(sum)/float64(len(nilai))*10+0.5)) / 10
	}

	// Peringkat memakai aturan yang sama dengan portal orang tua: rata-rata tertinggi, seri diurutkan id siswa.
	var peringkat any
	dinilai := 0
	if kid.Valid && len(nilai) > 0 {
		prow, err := a.db.QueryContext(ctx, `SELECT id_siswa FROM rekap_nilai WHERE id_kelas = $1
			GROUP BY id_siswa ORDER BY AVG(nilai) DESC, id_siswa`, kid.Int64)
		if err != nil {
			return nil, err
		}
		pos := 0
		for prow.Next() {
			var sid int64
			if err := prow.Scan(&sid); err != nil {
				prow.Close()
				return nil, err
			}
			pos++
			if sid == id {
				peringkat = pos
			}
		}
		prow.Close()
		if err := prow.Err(); err != nil {
			return nil, err
		}
		dinilai = pos
	}

	abs := map[string]int{"hadir": 0, "izin": 0, "sakit": 0, "alfa": 0}
	arows, err := a.db.QueryContext(ctx, `SELECT status, COUNT(*) FROM absensi_harian WHERE id_siswa = $1 GROUP BY status`, id)
	if err != nil {
		return nil, err
	}
	for arows.Next() {
		var st string
		var n int
		if err := arows.Scan(&st, &n); err != nil {
			arows.Close()
			return nil, err
		}
		abs[st] = n
	}
	arows.Close()
	if err := arows.Err(); err != nil {
		return nil, err
	}
	absTotal := abs["hadir"] + abs["izin"] + abs["sakit"] + abs["alfa"]

	var catatan string
	err = a.db.QueryRowContext(ctx, `SELECT COALESCE(catatan,'') FROM catatan_rapor
		WHERE id_siswa = $1 AND tahun_ajaran = $2 AND semester = $3`, id, ta, sm).Scan(&catatan)
	if err != nil && !errors.Is(err, sql.ErrNoRows) {
		return nil, err
	}

	return M{
		"sekolah":  ident,
		"siswa":    M{"id_siswa": id, "nama_siswa": nama, "nisn": nisn, "tgll_siswa": lahir, "id_kelas": nullableInt(kid), "nama_kelas": kelasNama, "wali_kelas": wali},
		"nilai":    nilai,
		"rata_rata": rata, "peringkat": peringkat, "jumlah_dinilai": dinilai,
		"absensi": M{"hadir": abs["hadir"], "izin": abs["izin"], "sakit": abs["sakit"], "alfa": abs["alfa"],
			"total": absTotal, "persen_hadir": persen(abs["hadir"], absTotal)},
		"catatan_wali": catatan,
	}, nil
}

// GET /api/rapor?kelas_id=1
func (a *App) raporKelas(w http.ResponseWriter, r *http.Request) {
	kelasID, _ := strconv.ParseInt(r.URL.Query().Get("kelas_id"), 10, 64)
	if !a.kelasAbsensi(w, r, kelasID) {
		return
	}
	ident, ta, sm, err := a.identitasRapor(r.Context())
	if err != nil {
		serverError(w, err)
		return
	}

	rows, err := a.db.QueryContext(r.Context(), `SELECT id_siswa FROM siswa WHERE id_kelas = $1 ORDER BY nama_siswa`, kelasID)
	if err != nil {
		serverError(w, err)
		return
	}
	ids := []int64{}
	for rows.Next() {
		var id int64
		if err := rows.Scan(&id); err != nil {
			rows.Close()
			serverError(w, err)
			return
		}
		ids = append(ids, id)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		serverError(w, err)
		return
	}

	out := make([]M, 0, len(ids))
	for _, id := range ids {
		rp, err := a.buildRapor(r.Context(), id, ident, ta, sm)
		if err != nil {
			serverError(w, err)
			return
		}
		out = append(out, rp)
	}
	writeJSON(w, http.StatusOK, M{"status": "success", "tahun_ajaran": ta, "semester": sm, "data": out})
}

// PUT /api/rapor/catatan — body: {"id_siswa": 1, "catatan": "..."}; catatan kosong = hapus.
func (a *App) raporCatatan(w http.ResponseWriter, r *http.Request) {
	var in struct {
		IDSiswa int64  `json:"id_siswa"`
		Catatan string `json:"catatan"`
	}
	if err := decodeJSON(r, &in); err != nil || in.IDSiswa <= 0 {
		fail(w, http.StatusBadRequest, "Permintaan tidak valid.")
		return
	}

	var kid sql.NullInt64
	err := a.db.QueryRowContext(r.Context(), `SELECT id_kelas FROM siswa WHERE id_siswa = $1`, in.IDSiswa).Scan(&kid)
	if errors.Is(err, sql.ErrNoRows) {
		fail(w, http.StatusNotFound, "Siswa tidak ditemukan.")
		return
	}
	if err != nil {
		serverError(w, err)
		return
	}
	if !kid.Valid {
		fail(w, http.StatusUnprocessableEntity, "Siswa belum memiliki kelas.")
		return
	}
	if !a.kelasAbsensi(w, r, kid.Int64) {
		return
	}

	cat := stripTags(in.Catatan)
	if len([]rune(cat)) > 500 {
		fail(w, http.StatusUnprocessableEntity, "Catatan maksimal 500 karakter.")
		return
	}
	_, ta, sm, err := a.identitasRapor(r.Context())
	if err != nil {
		serverError(w, err)
		return
	}

	if strings.TrimSpace(cat) == "" {
		_, err = a.db.ExecContext(r.Context(), `DELETE FROM catatan_rapor WHERE id_siswa = $1 AND tahun_ajaran = $2 AND semester = $3`, in.IDSiswa, ta, sm)
	} else {
		_, err = a.db.ExecContext(r.Context(), `INSERT INTO catatan_rapor (id_siswa, tahun_ajaran, semester, catatan, dicatat_oleh, diubah)
			VALUES ($1, $2, $3, $4, $5, NOW())
			ON CONFLICT (id_siswa, tahun_ajaran, semester) DO UPDATE SET catatan = EXCLUDED.catatan,
				dicatat_oleh = EXCLUDED.dicatat_oleh, diubah = NOW()`, in.IDSiswa, ta, sm, cat, claimsOf(r).Name)
	}
	if err != nil {
		serverError(w, err)
		return
	}
	ok(w, "Catatan wali kelas disimpan", nil)
}

// GET /api/rapor-saya — portal orang tua.
func (a *App) raporSaya(w http.ResponseWriter, r *http.Request) {
	ident, ta, sm, err := a.identitasRapor(r.Context())
	if err != nil {
		serverError(w, err)
		return
	}
	rp, err := a.buildRapor(r.Context(), claimsOf(r).ID, ident, ta, sm)
	if errors.Is(err, sql.ErrNoRows) {
		fail(w, http.StatusNotFound, "Data siswa tidak ditemukan")
		return
	}
	if err != nil {
		serverError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, M{"status": "success", "data": rp})
}