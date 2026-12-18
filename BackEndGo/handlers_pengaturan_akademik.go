package main

import (
	"context"
	"database/sql"
	"errors"
	"net/http"
	"strconv"
	"strings"
	"time"
)

// Pengaturan akademik: skala predikat + deskripsi capaian, tanggal semester, dan catatan wali kelas.
// Dipakai rapor (portal orang tua), rekap absensi per semester, dan halaman Catatan Wali Kelas.

type Skala struct{ A, B, C int }

var deskripsiBawaan = map[string]string{
	"A": "Menunjukkan penguasaan yang sangat baik pada capaian pembelajaran.",
	"B": "Menunjukkan penguasaan yang baik; perlu sedikit peningkatan pada bagian tertentu.",
	"C": "Menunjukkan penguasaan yang cukup; perlu bimbingan dan latihan tambahan.",
	"D": "Belum menguasai capaian pembelajaran; memerlukan bimbingan intensif.",
}

func (s Skala) predikat(n int) string {
	switch {
	case n >= s.A:
		return "A"
	case n >= s.B:
		return "B"
	case n >= s.C:
		return "C"
	}
	return "D"
}

// ambilSkala membaca skala dan deskripsi; nilai yang belum diatur memakai bawaan (A ≥ 90, B ≥ 80, C ≥ 70, selebihnya D).
func (a *App) ambilSkala(ctx context.Context) (Skala, map[string]string, error) {
	s := Skala{A: 90, B: 80, C: 70}
	desk := map[string]string{}
	for k, v := range deskripsiBawaan {
		desk[k] = v
	}
	p, err := a.ambilPengaturan(ctx, "skala_a", "skala_b", "skala_c", "desk_a", "desk_b", "desk_c", "desk_d")
	if err != nil {
		return s, desk, err
	}
	if n, e := strconv.Atoi(p["skala_a"]); e == nil {
		s.A = n
	}
	if n, e := strconv.Atoi(p["skala_b"]); e == nil {
		s.B = n
	}
	if n, e := strconv.Atoi(p["skala_c"]); e == nil {
		s.C = n
	}
	for _, k := range []string{"A", "B", "C", "D"} {
		if v := strings.TrimSpace(p["desk_"+strings.ToLower(k)]); v != "" {
			desk[k] = v
		}
	}
	return s, desk, nil
}

type rentangSemester struct{ Mulai, AkhirInklusif, AkhirEksklusif string }

// ambilSemester membaca tanggal semester; ok=false bila belum diisi lengkap.
func (a *App) ambilSemester(ctx context.Context) (rentangSemester, bool) {
	p, err := a.ambilPengaturan(ctx, "semester_mulai", "semester_akhir")
	if err != nil {
		return rentangSemester{}, false
	}
	m, e1 := time.Parse("2006-01-02", p["semester_mulai"])
	ak, e2 := time.Parse("2006-01-02", p["semester_akhir"])
	if e1 != nil || e2 != nil || ak.Before(m) {
		return rentangSemester{}, false
	}
	return rentangSemester{m.Format("2006-01-02"), ak.Format("2006-01-02"), ak.AddDate(0, 0, 1).Format("2006-01-02")}, true
}

// periodeAktif: tahun ajaran dan semester dari identitas sekolah (kunci catatan wali kelas).
func (a *App) periodeAktif(ctx context.Context) (string, string, error) {
	var ta, sm string
	err := a.db.QueryRowContext(ctx, `SELECT COALESCE(tahun_ajaran,''), COALESCE(semester,'') FROM identitas_sekolah ORDER BY id LIMIT 1`).Scan(&ta, &sm)
	if errors.Is(err, sql.ErrNoRows) {
		return "", "", nil
	}
	return ta, sm, err
}

func persenHadir(hadir, total int) float64 {
	if total <= 0 {
		return 0
	}
	return float64(int(float64(hadir)/float64(total)*1000+0.5)) / 10
}

// GET /api/akademik — admin.
func (a *App) akademikGet(w http.ResponseWriter, r *http.Request) {
	s, desk, err := a.ambilSkala(r.Context())
	if err != nil {
		serverError(w, err)
		return
	}
	p, err := a.ambilPengaturan(r.Context(), "semester_mulai", "semester_akhir")
	if err != nil {
		serverError(w, err)
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, http.StatusOK, M{
		"semester_mulai": p["semester_mulai"], "semester_akhir": p["semester_akhir"],
		"skala":     M{"a": s.A, "b": s.B, "c": s.C},
		"deskripsi": M{"a": desk["A"], "b": desk["B"], "c": desk["C"], "d": desk["D"]},
		"bawaan":    M{"a": deskripsiBawaan["A"], "b": deskripsiBawaan["B"], "c": deskripsiBawaan["C"], "d": deskripsiBawaan["D"]},
	})
}

// POST /api/akademik/semester — {"mulai":"YYYY-MM-DD","akhir":"YYYY-MM-DD"}; keduanya kosong = hapus.
func (a *App) akademikSemester(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Mulai string `json:"mulai"`
		Akhir string `json:"akhir"`
	}
	if err := decodeJSON(r, &in); err != nil {
		fail(w, http.StatusBadRequest, "Permintaan tidak valid.")
		return
	}
	in.Mulai, in.Akhir = strings.TrimSpace(in.Mulai), strings.TrimSpace(in.Akhir)
	v := newValidator()
	if (in.Mulai == "") != (in.Akhir == "") {
		v.add("mulai", "Isi tanggal mulai dan akhir semester, atau kosongkan keduanya.")
	} else if in.Mulai != "" {
		v.date("mulai", "Tanggal mulai", in.Mulai)
		v.date("akhir", "Tanggal akhir", in.Akhir)
		if !v.bad() && in.Akhir < in.Mulai {
			v.add("akhir", "Tanggal akhir tidak boleh sebelum tanggal mulai.")
		}
	}
	if v.bad() {
		v.respond(w)
		return
	}
	if err := a.setPengaturan(r.Context(), "semester_mulai", in.Mulai); err != nil {
		serverError(w, err)
		return
	}
	if err := a.setPengaturan(r.Context(), "semester_akhir", in.Akhir); err != nil {
		serverError(w, err)
		return
	}
	a.catat(r, "ubah", "pengaturan akademik", "semester "+in.Mulai+" s.d. "+in.Akhir)
	ok(w, "Tanggal semester disimpan", nil)
}

// POST /api/akademik/skala — batas nilai A/B/C dan deskripsi capaian per predikat.
func (a *App) akademikSkala(w http.ResponseWriter, r *http.Request) {
	var in struct {
		A         int               `json:"a"`
		B         int               `json:"b"`
		C         int               `json:"c"`
		Deskripsi map[string]string `json:"deskripsi"`
	}
	if err := decodeJSON(r, &in); err != nil {
		fail(w, http.StatusBadRequest, "Permintaan tidak valid.")
		return
	}
	v := newValidator()
	if in.A > 100 || in.C < 1 || !(in.A > in.B && in.B > in.C) {
		v.add("a", "Batas harus berurutan: A > B > C, antara 1 dan 100.")
	}
	clean := map[string]string{}
	for _, k := range []string{"a", "b", "c", "d"} {
		d := stripTags(in.Deskripsi[k])
		if len([]rune(d)) > 200 {
			v.add("deskripsi_"+k, "Deskripsi maksimal 200 karakter.")
		}
		clean[k] = d
	}
	if v.bad() {
		v.respond(w)
		return
	}
	set := map[string]string{"skala_a": strconv.Itoa(in.A), "skala_b": strconv.Itoa(in.B), "skala_c": strconv.Itoa(in.C),
		"desk_a": clean["a"], "desk_b": clean["b"], "desk_c": clean["c"], "desk_d": clean["d"]}
	for k, val := range set {
		if err := a.setPengaturan(r.Context(), k, val); err != nil {
			serverError(w, err)
			return
		}
	}
	a.catat(r, "ubah", "pengaturan akademik", "skala predikat A≥"+strconv.Itoa(in.A)+" B≥"+strconv.Itoa(in.B)+" C≥"+strconv.Itoa(in.C))
	ok(w, "Skala predikat disimpan", nil)
}

// ---------- catatan wali kelas ----------

// bolehWali: admin bebas; guru hanya kelas yang ia wali.
func (a *App) bolehWali(r *http.Request, kelasID int64) (bool, error) {
	c := claimsOf(r)
	if c == nil || c.Role != "guru" {
		return true, nil
	}
	ids, err := a.waliKelasIDs(r, c)
	if err != nil {
		return false, err
	}
	return containsID(ids, kelasID), nil
}

// GET /api/catatan-wali?kelas_id=
func (a *App) catatanWaliList(w http.ResponseWriter, r *http.Request) {
	kelasID := queryInt(r, "kelas_id")
	if kelasID <= 0 {
		fail(w, http.StatusUnprocessableEntity, "Kelas wajib dipilih.")
		return
	}
	boleh, err := a.bolehWali(r, kelasID)
	if err != nil {
		serverError(w, err)
		return
	}
	if !boleh {
		fail(w, http.StatusForbidden, "Catatan hanya dapat diisi oleh wali kelas yang bersangkutan.")
		return
	}
	ta, sm, err := a.periodeAktif(r.Context())
	if err != nil {
		serverError(w, err)
		return
	}
	rows, err := a.db.QueryContext(r.Context(), `SELECT s.id_siswa, s.nama_siswa, COALESCE(s.nisn::text,''), COALESCE(c.catatan,'')
		FROM siswa s LEFT JOIN catatan_wali c ON c.id_siswa = s.id_siswa AND c.tahun_ajaran = $2 AND c.semester = $3
		WHERE s.id_kelas = $1 ORDER BY s.nama_siswa`, kelasID, ta, sm)
	if err != nil {
		serverError(w, err)
		return
	}
	defer rows.Close()
	out := []M{}
	for rows.Next() {
		var id int64
		var nama, nisn, cat string
		if err := rows.Scan(&id, &nama, &nisn, &cat); err != nil {
			serverError(w, err)
			return
		}
		out = append(out, M{"id_siswa": id, "nama_siswa": nama, "nisn": nisn, "catatan": cat})
	}
	if err := rows.Err(); err != nil {
		serverError(w, err)
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, http.StatusOK, M{"periode": M{"tahun_ajaran": ta, "semester": sm}, "data": out})
}

// POST /api/catatan-wali — {"id_siswa":1,"catatan":"..."}; catatan kosong = hapus.
func (a *App) catatanWaliSimpan(w http.ResponseWriter, r *http.Request) {
	var in struct {
		IDSiswa int64  `json:"id_siswa"`
		Catatan string `json:"catatan"`
	}
	if err := decodeJSON(r, &in); err != nil || in.IDSiswa <= 0 {
		fail(w, http.StatusBadRequest, "Permintaan tidak valid.")
		return
	}
	var kid sql.NullInt64
	var nama string
	err := a.db.QueryRowContext(r.Context(), `SELECT id_kelas, nama_siswa FROM siswa WHERE id_siswa = $1`, in.IDSiswa).Scan(&kid, &nama)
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
	boleh, err := a.bolehWali(r, kid.Int64)
	if err != nil {
		serverError(w, err)
		return
	}
	if !boleh {
		fail(w, http.StatusForbidden, "Catatan hanya dapat diisi oleh wali kelas yang bersangkutan.")
		return
	}
	cat := stripTags(in.Catatan)
	if len([]rune(cat)) > 500 {
		fail(w, http.StatusUnprocessableEntity, "Catatan maksimal 500 karakter.")
		return
	}
	ta, sm, err := a.periodeAktif(r.Context())
	if err != nil {
		serverError(w, err)
		return
	}
	if strings.TrimSpace(cat) == "" {
		_, err = a.db.ExecContext(r.Context(), `DELETE FROM catatan_wali WHERE id_siswa = $1 AND tahun_ajaran = $2 AND semester = $3`, in.IDSiswa, ta, sm)
	} else {
		_, err = a.db.ExecContext(r.Context(), `INSERT INTO catatan_wali (id_siswa, tahun_ajaran, semester, catatan, dicatat_oleh, diubah)
			VALUES ($1,$2,$3,$4,$5,NOW())
			ON CONFLICT (id_siswa, tahun_ajaran, semester) DO UPDATE SET catatan = EXCLUDED.catatan,
				dicatat_oleh = EXCLUDED.dicatat_oleh, diubah = NOW()`, in.IDSiswa, ta, sm, cat, claimsOf(r).Name)
	}
	if err != nil {
		serverError(w, err)
		return
	}
	a.catat(r, "ubah", "catatan wali", nama)
	ok(w, "Catatan wali kelas disimpan", nil)
}

// ---------- jadwal pelajaran kelas anak (portal orang tua) ----------

// GET /api/jadwal-saya
func (a *App) jadwalSaya(w http.ResponseWriter, r *http.Request) {
	var kid sql.NullInt64
	var namaKelas string
	err := a.db.QueryRowContext(r.Context(), `SELECT s.id_kelas, COALESCE(k.nama_kelas,'') FROM siswa s
		LEFT JOIN kelas k ON k.id_kelas = s.id_kelas WHERE s.id_siswa = $1`, claimsOf(r).ID).Scan(&kid, &namaKelas)
	if err != nil && !errors.Is(err, sql.ErrNoRows) {
		serverError(w, err)
		return
	}
	out := []M{}
	if kid.Valid {
		rows, err := a.db.QueryContext(r.Context(), jadwalSelect+` WHERE j.kelas_id = $1 ORDER BY j.jam_mulai`, kid.Int64)
		if err != nil {
			serverError(w, err)
			return
		}
		defer rows.Close()
		for rows.Next() {
			row, err := scanJadwal(rows, false)
			if err != nil {
				serverError(w, err)
				return
			}
			out = append(out, row)
		}
		if err := rows.Err(); err != nil {
			serverError(w, err)
			return
		}
	}
	writeJSON(w, http.StatusOK, M{"kelas": namaKelas, "data": out})
}
