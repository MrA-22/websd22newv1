package main

import (
	"database/sql"
	"errors"
	"fmt"
	"net/http"
	"regexp"
	"strconv"
	"strings"
	"time"
)

var timeRe = regexp.MustCompile(`^\d{2}:\d{2}(:\d{2})?$`)

var hariList = []string{"Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"}

// ---------------- dashboard ----------------

func (a *App) dashboard(w http.ResponseWriter, r *http.Request) {
	data, err := a.cache.Remember("dashboard", 2*time.Minute, func() (any, error) {
		var s, g, k, m, ex, dok, art, ppdbM int
		if err := a.db.QueryRowContext(r.Context(), `SELECT (SELECT COUNT(*) FROM siswa), (SELECT COUNT(*) FROM guru),
			(SELECT COUNT(*) FROM kelas), (SELECT COUNT(*) FROM mapel),
			(SELECT COUNT(*) FROM ekstrakurikuler), (SELECT COUNT(*) FROM dokumen_unduhan),
			(SELECT COUNT(*) FROM artikel), (SELECT COUNT(*) FROM ppdb_pendaftar WHERE status = 'menunggu')`).
			Scan(&s, &g, &k, &m, &ex, &dok, &art, &ppdbM); err != nil {
			return nil, err
		}
		chart, err := a.siswaPerKelas(r)
		if err != nil {
			return nil, err
		}
		return M{
			"status": "success",
			"data": M{
				"total_siswa":   s,
				"total_guru":    g,
				"total_kelas":   k,
				"total_mapel":   m,
				"total_ekskul":  ex,
				"total_dokumen": dok,
				"total_artikel": art,
				"ppdb_menunggu": ppdbM,
			},
			"chart": chart,
		}, nil
	})
	if err != nil {
		serverError(w, err)
		return
	}
	writeRaw(w, http.StatusOK, data)
}

// ---------------- kelas ----------------

func (a *App) kelasList(w http.ResponseWriter, r *http.Request) {
	data, err := a.cache.Remember("kelas", 5*time.Minute, func() (any, error) {
		rows, err := a.db.QueryContext(r.Context(), `SELECT k.id_kelas, k.nama_kelas, COALESCE(k.wali_kelas,''), COUNT(s.id_siswa)
			FROM kelas k LEFT JOIN siswa s ON s.id_kelas = k.id_kelas
			GROUP BY k.id_kelas, k.nama_kelas, k.wali_kelas ORDER BY k.nama_kelas`)
		if err != nil {
			return nil, err
		}
		defer rows.Close()
		out := []M{}
		for rows.Next() {
			var id int64
			var n, wali string
			var cnt int
			if err := rows.Scan(&id, &n, &wali, &cnt); err != nil {
				return nil, err
			}
			out = append(out, M{"id_kelas": id, "nama_kelas": n, "wali_kelas": nullIfEmpty(wali), "siswa_count": cnt})
		}
		return out, rows.Err()
	})
	if err != nil {
		serverError(w, err)
		return
	}
	writeRaw(w, http.StatusOK, data)
}

func (a *App) kelasStore(w http.ResponseWriter, r *http.Request) {
	var in struct {
		NamaKelas string `json:"nama_kelas"`
	}
	if err := decodeJSON(r, &in); err != nil {
		fail(w, http.StatusBadRequest, "Permintaan tidak valid.")
		return
	}
	v := newValidator()
	nama := v.required("nama_kelas", "Nama kelas", in.NamaKelas)
	v.max("nama_kelas", "Nama kelas", nama, 50)
	if !v.bad() {
		var taken bool
		if err := a.db.QueryRowContext(r.Context(), `SELECT EXISTS(SELECT 1 FROM kelas WHERE nama_kelas = $1)`, nama).Scan(&taken); err != nil {
			serverError(w, err)
			return
		}
		if taken {
			v.add("nama_kelas", "Nama kelas sudah terdaftar.")
		}
	}
	if v.bad() {
		v.respond(w)
		return
	}
	var id int64
	if err := a.db.QueryRowContext(r.Context(), `INSERT INTO kelas (nama_kelas) VALUES ($1) RETURNING id_kelas`, nama).Scan(&id); err != nil {
		serverError(w, err)
		return
	}
	a.cache.Flush("kelas")
	a.catat(r, "tambah", "kelas", nama)
	created(w, "Kelas berhasil ditambahkan", M{"data": M{"id_kelas": id, "nama_kelas": nama}})
}

func (a *App) kelasUpdate(w http.ResponseWriter, r *http.Request) {
	id, valid := pathID(r)
	if !valid {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	var in struct {
		NamaKelas *string `json:"nama_kelas"`
		WaliKelas *string `json:"wali_kelas"`
	}
	if err := decodeJSON(r, &in); err != nil {
		fail(w, http.StatusBadRequest, "Permintaan tidak valid.")
		return
	}

	var exists bool
	if err := a.db.QueryRowContext(r.Context(), `SELECT EXISTS(SELECT 1 FROM kelas WHERE id_kelas = $1)`, id).Scan(&exists); err != nil {
		serverError(w, err)
		return
	}
	if !exists {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}

	if in.NamaKelas != nil {
		v := newValidator()
		nama := v.required("nama_kelas", "Nama kelas", *in.NamaKelas)
		v.max("nama_kelas", "Nama kelas", nama, 50)
		if !v.bad() {
			var taken bool
			if err := a.db.QueryRowContext(r.Context(), `SELECT EXISTS(SELECT 1 FROM kelas WHERE nama_kelas = $1 AND id_kelas <> $2)`, nama, id).Scan(&taken); err != nil {
				serverError(w, err)
				return
			}
			if taken {
				v.add("nama_kelas", "Nama kelas sudah terdaftar.")
			}
		}
		if v.bad() {
			v.respond(w)
			return
		}
		if _, err := a.db.ExecContext(r.Context(), `UPDATE kelas SET nama_kelas = $1 WHERE id_kelas = $2`, nama, id); err != nil {
			serverError(w, err)
			return
		}
	}
	if in.WaliKelas != nil {
		if _, err := a.db.ExecContext(r.Context(), `UPDATE kelas SET wali_kelas = $1 WHERE id_kelas = $2`, nullIfEmpty(strings.TrimSpace(*in.WaliKelas)), id); err != nil {
			serverError(w, err)
			return
		}
	}
	a.cache.Flush("kelas")
	a.catat(r, "ubah", "kelas", "id "+strconv.FormatInt(id, 10))
	ok(w, "Kelas berhasil diperbarui", nil)
}

// ---------------- mapel ----------------

func (a *App) mapelList(w http.ResponseWriter, r *http.Request) {
	data, err := a.cache.Remember("mapel", 5*time.Minute, func() (any, error) {
		rows, err := a.db.QueryContext(r.Context(), `SELECT id_mapel, mapel FROM mapel ORDER BY mapel`)
		if err != nil {
			return nil, err
		}
		defer rows.Close()
		out := []M{}
		for rows.Next() {
			var id int64
			var n string
			if err := rows.Scan(&id, &n); err != nil {
				return nil, err
			}
			out = append(out, M{"id_mapel": id, "mapel": n})
		}
		return out, rows.Err()
	})
	if err != nil {
		serverError(w, err)
		return
	}
	writeRaw(w, http.StatusOK, data)
}

func (a *App) mapelStore(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Mapel string `json:"mapel"`
	}
	if err := decodeJSON(r, &in); err != nil {
		fail(w, http.StatusBadRequest, "Permintaan tidak valid.")
		return
	}
	v := newValidator()
	nama := v.required("mapel", "Nama mata pelajaran", in.Mapel)
	v.max("mapel", "Nama mata pelajaran", nama, 80)
	if !v.bad() {
		var taken bool
		if err := a.db.QueryRowContext(r.Context(), `SELECT EXISTS(SELECT 1 FROM mapel WHERE mapel = $1)`, nama).Scan(&taken); err != nil {
			serverError(w, err)
			return
		}
		if taken {
			v.add("mapel", "Nama mata pelajaran sudah terdaftar.")
		}
	}
	if v.bad() {
		v.respond(w)
		return
	}
	var id int64
	if err := a.db.QueryRowContext(r.Context(), `INSERT INTO mapel (mapel) VALUES ($1) RETURNING id_mapel`, nama).Scan(&id); err != nil {
		serverError(w, err)
		return
	}
	a.cache.Flush("mapel")
	a.catat(r, "tambah", "mapel", nama)
	created(w, "Mata pelajaran berhasil ditambahkan", M{"data": M{"id_mapel": id, "mapel": nama}})
}

// ---------------- nilai ----------------

// GET /api/nilai — ringan: 1 query dengan JOIN. Guru hanya menerima nilai kelas yang diampu.
func (a *App) nilaiList(w http.ResponseWriter, r *http.Request) {
	c := claimsOf(r)
	q := `SELECT n.id, n.id_siswa, n.id_kelas, n.id_mapel, n.nilai, COALESCE(s.nama_siswa,''), COALESCE(k.nama_kelas,''), COALESCE(k.wali_kelas,''), COALESCE(m.mapel,''),
		n.nilai_tugas, n.nilai_uts, n.nilai_uas
		FROM rekap_nilai n
		LEFT JOIN siswa s ON s.id_siswa = n.id_siswa
		LEFT JOIN kelas k ON k.id_kelas = n.id_kelas
		LEFT JOIN mapel m ON m.id_mapel = n.id_mapel`
	var args []any
	where := []string{}

	if c.Role == "guru" {
		ids, err := a.waliKelasIDs(r, c)
		if err != nil {
			serverError(w, err)
			return
		}
		cond, a2 := inClause("n.id_kelas", len(args)+1, ids)
		where = append(where, cond)
		args = append(args, a2...)
	}
	if kid := r.URL.Query().Get("kelas_id"); kid != "" {
		if n, err := strconv.ParseInt(kid, 10, 64); err == nil {
			args = append(args, n)
			where = append(where, "n.id_kelas = $"+strconv.Itoa(len(args)))
		}
	}
	if len(where) > 0 {
		q += " WHERE " + strings.Join(where, " AND ")
	}
	q += " ORDER BY n.id"

	rows, err := a.db.QueryContext(r.Context(), q, args...)
	if err != nil {
		serverError(w, err)
		return
	}
	defer rows.Close()

	out := []M{}
	for rows.Next() {
		var id, sid, mid int64
		var kid sql.NullInt64
		var nilai int
		var sn, kn, kw, mn string
		var sidN, midN sql.NullInt64
		_ = sid
		_ = mid
		var nt, nu, na sql.NullInt64
		if err := rows.Scan(&id, &sidN, &kid, &midN, &nilai, &sn, &kn, &kw, &mn, &nt, &nu, &na); err != nil {
			serverError(w, err)
			return
		}
		row := M{"id": id, "id_siswa": sidN.Int64, "id_kelas": kid.Int64, "id_mapel": midN.Int64, "nilai": nilai,
			"tugas": nullableInt(nt), "uts": nullableInt(nu), "uas": nullableInt(na),
			"siswa": M{"id_siswa": sidN.Int64, "nama_siswa": sn},
			"kelas": M{"id_kelas": kid.Int64, "nama_kelas": kn, "wali_kelas": kw},
			"mapel": M{"id_mapel": midN.Int64, "mapel": mn}}
		if !sidN.Valid {
			row["siswa"] = nil
		}
		if !midN.Valid {
			row["mapel"] = nil
		}
		out = append(out, row)
	}
	if err := rows.Err(); err != nil {
		serverError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, out)
}

// kelasBolehDiakses: admin bebas; guru hanya kelas yang ia ampu.
func (a *App) kelasBolehDiakses(r *http.Request, kelasID int64) (bool, error) {
	c := claimsOf(r)
	if c.Role != "guru" {
		return true, nil
	}
	ids, err := a.waliKelasIDs(r, c)
	if err != nil {
		return false, err
	}
	return containsID(ids, kelasID), nil
}

// angkaNilai: nil bila kosong; error bila bukan bilangan bulat 0..100.
func angkaNilai(v any) (*int, string) {
	switch x := v.(type) {
	case nil:
		return nil, ""
	case float64:
		n := int(x)
		if float64(n) != x {
			return nil, "Nilai harus berupa angka bulat."
		}
		if n < 0 || n > 100 {
			return nil, "Nilai harus antara 0 sampai 100."
		}
		return &n, ""
	case string:
		t := strings.TrimSpace(x)
		if t == "" {
			return nil, ""
		}
		n, err := strconv.Atoi(t)
		if err != nil {
			return nil, "Nilai harus berupa angka bulat."
		}
		if n < 0 || n > 100 {
			return nil, "Nilai harus antara 0 sampai 100."
		}
		return &n, ""
	}
	return nil, ""
}

func ptrAny(p *int) any {
	if p == nil {
		return nil
	}
	return *p
}

func (a *App) nilaiStore(w http.ResponseWriter, r *http.Request) {
	var in struct {
		IDSiswa   int64 `json:"id_siswa"`
		NilaiList []struct {
			IDMapel int64 `json:"id_mapel"`
			Nilai   any   `json:"nilai"`
			Tugas   any   `json:"tugas"`
			UTS     any   `json:"uts"`
			UAS     any   `json:"uas"`
		} `json:"nilaiList"`
	}
	if err := decodeJSON(r, &in); err != nil {
		fail(w, http.StatusBadRequest, "Permintaan tidak valid.")
		return
	}
	if in.IDSiswa <= 0 || len(in.NilaiList) == 0 {
		fail(w, http.StatusUnprocessableEntity, "Siswa dan daftar nilai wajib diisi.")
		return
	}

	var kelasID sql.NullInt64
	err := a.db.QueryRowContext(r.Context(), `SELECT id_kelas FROM siswa WHERE id_siswa = $1`, in.IDSiswa).Scan(&kelasID)
	if errors.Is(err, sql.ErrNoRows) {
		fail(w, http.StatusUnprocessableEntity, "Siswa tidak valid.")
		return
	}
	if err != nil {
		serverError(w, err)
		return
	}
	allowed, err := a.kelasBolehDiakses(r, kelasID.Int64)
	if err != nil {
		serverError(w, err)
		return
	}
	if !kelasID.Valid || !allowed {
		fail(w, http.StatusForbidden, "Anda hanya dapat menginput nilai siswa di kelas yang Anda ampu.")
		return
	}

	bobot, err := a.ambilBobot(r.Context())
	if err != nil {
		serverError(w, err)
		return
	}

	existing := map[int64]bool{}
	rows, err := a.db.QueryContext(r.Context(), `SELECT id_mapel FROM rekap_nilai WHERE id_siswa = $1`, in.IDSiswa)
	if err != nil {
		serverError(w, err)
		return
	}
	for rows.Next() {
		var mid sql.NullInt64
		if err := rows.Scan(&mid); err == nil && mid.Valid {
			existing[mid.Int64] = true
		}
	}
	rows.Close()

	type item struct {
		mapel            int64
		akhir            int
		tugas, uts, uas  *int
	}
	toInsert := []item{}
	skipped := []M{}
	seen := map[int64]bool{}

	for _, it := range in.NilaiList {
		if it.IDMapel <= 0 {
			continue
		}
		n, e1 := angkaNilai(it.Nilai)
		t, e2 := angkaNilai(it.Tugas)
		u, e3 := angkaNilai(it.UTS)
		s2, e4 := angkaNilai(it.UAS)
		for _, e := range []string{e1, e2, e3, e4} {
			if e != "" {
				fail(w, http.StatusUnprocessableEntity, e)
				return
			}
		}
		var akhir int
		switch {
		case t != nil || u != nil || s2 != nil:
			akhir = hitungAkhir(bobot, t, u, s2) // nilai akhir dihitung dari komponen berbobot
		case n != nil:
			akhir = *n
		default:
			continue
		}
		if existing[it.IDMapel] || seen[it.IDMapel] {
			skipped = append(skipped, M{"id_mapel": it.IDMapel, "message": "Sudah ada"})
			continue
		}
		seen[it.IDMapel] = true
		toInsert = append(toInsert, item{mapel: it.IDMapel, akhir: akhir, tugas: t, uts: u, uas: s2})
	}

	if len(toInsert) > 0 {
		var sb strings.Builder
		sb.WriteString(`INSERT INTO rekap_nilai (id_siswa, id_kelas, id_mapel, nilai, nilai_tugas, nilai_uts, nilai_uas, created_at, updated_at) VALUES `)
		args := make([]any, 0, len(toInsert)*7)
		for i, it := range toInsert {
			if i > 0 {
				sb.WriteString(",")
			}
			b := i * 7
			sb.WriteString("(")
			for j := 1; j <= 7; j++ {
				if j > 1 {
					sb.WriteString(",")
				}
				sb.WriteString("$" + strconv.Itoa(b+j))
			}
			sb.WriteString(",NOW(),NOW())")
			args = append(args, in.IDSiswa, kelasID.Int64, it.mapel, it.akhir, ptrAny(it.tugas), ptrAny(it.uts), ptrAny(it.uas))
		}
		if _, err := a.db.ExecContext(r.Context(), sb.String(), args...); err != nil {
			serverError(w, err)
			return
		}
	}
	a.catat(r, "tambah", "nilai", "siswa id "+strconv.FormatInt(in.IDSiswa, 10)+", "+strconv.Itoa(len(toInsert))+" mapel")
	ok(w, "Proses selesai", M{"saved": len(toInsert), "skipped": skipped})
}

// PUT /api/nilai/{id}
//   {"rinci": true, "tugas": 80, "uts": 75, "uas": 90}  → nilai akhir dihitung dari bobot
//   {"nilai": 85}                                       → nilai akhir langsung (komponen dikosongkan)
func (a *App) nilaiUpdate(w http.ResponseWriter, r *http.Request) {
	id, valid := pathID(r)
	if !valid {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	var in struct {
		Nilai any  `json:"nilai"`
		Tugas any  `json:"tugas"`
		UTS   any  `json:"uts"`
		UAS   any  `json:"uas"`
		Rinci bool `json:"rinci"`
	}
	if err := decodeJSON(r, &in); err != nil {
		fail(w, http.StatusBadRequest, "Permintaan tidak valid.")
		return
	}

	var akhir int
	var tugas, uts, uas *int
	if in.Rinci {
		var e1, e2, e3 string
		tugas, e1 = angkaNilai(in.Tugas)
		uts, e2 = angkaNilai(in.UTS)
		uas, e3 = angkaNilai(in.UAS)
		for _, e := range []string{e1, e2, e3} {
			if e != "" {
				fail(w, http.StatusUnprocessableEntity, e)
				return
			}
		}
		if tugas == nil && uts == nil && uas == nil {
			fail(w, http.StatusUnprocessableEntity, "Isi minimal satu komponen nilai (tugas, UTS, atau UAS).")
			return
		}
		bobot, err := a.ambilBobot(r.Context())
		if err != nil {
			serverError(w, err)
			return
		}
		akhir = hitungAkhir(bobot, tugas, uts, uas)
	} else {
		n, e := angkaNilai(in.Nilai)
		if e != "" || n == nil {
			if e == "" {
				e = "Nilai wajib diisi dengan angka bulat."
			}
			fail(w, http.StatusUnprocessableEntity, e)
			return
		}
		akhir = *n
	}

	var kelasID sql.NullInt64
	err := a.db.QueryRowContext(r.Context(), `SELECT id_kelas FROM rekap_nilai WHERE id = $1`, id).Scan(&kelasID)
	if errors.Is(err, sql.ErrNoRows) {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	if err != nil {
		serverError(w, err)
		return
	}
	allowed, err := a.kelasBolehDiakses(r, kelasID.Int64)
	if err != nil {
		serverError(w, err)
		return
	}
	if !allowed {
		fail(w, http.StatusForbidden, "Anda tidak memiliki akses ke kelas ini.")
		return
	}
	if _, err := a.db.ExecContext(r.Context(), `UPDATE rekap_nilai SET nilai = $1, nilai_tugas = $2, nilai_uts = $3, nilai_uas = $4, updated_at = NOW() WHERE id = $5`,
		akhir, ptrAny(tugas), ptrAny(uts), ptrAny(uas), id); err != nil {
		serverError(w, err)
		return
	}
	a.catat(r, "ubah", "nilai", "id nilai "+strconv.FormatInt(id, 10)+" → "+strconv.Itoa(akhir))
	ok(w, "Nilai berhasil diperbarui", M{"nilai": akhir, "tugas": ptrAny(tugas), "uts": ptrAny(uts), "uas": ptrAny(uas)})
}

func (a *App) nilaiDelete(w http.ResponseWriter, r *http.Request) {
	id, valid := pathID(r)
	if !valid {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	res, err := a.db.ExecContext(r.Context(), `DELETE FROM rekap_nilai WHERE id = $1`, id)
	if err != nil {
		serverError(w, err)
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	a.catat(r, "hapus", "nilai", "id nilai "+strconv.FormatInt(id, 10))
	ok(w, "Nilai berhasil dihapus", nil)
}

func (a *App) nilaiResetKelas(w http.ResponseWriter, r *http.Request) {
	id, valid := pathID(r)
	if !valid {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	res, err := a.db.ExecContext(r.Context(), `DELETE FROM rekap_nilai WHERE id_kelas = $1`, id)
	if err != nil {
		serverError(w, err)
		return
	}
	n, _ := res.RowsAffected()
	a.catat(r, "hapus semua", "nilai", "kelas id "+strconv.FormatInt(id, 10))
	ok(w, "Semua nilai kelas berhasil dihapus", M{"deleted": n})
}

func (a *App) rekapKelas(w http.ResponseWriter, r *http.Request) {
	c := claimsOf(r)
	q := `SELECT k.nama_kelas, COUNT(DISTINCT n.id_siswa) FROM rekap_nilai n JOIN kelas k ON k.id_kelas = n.id_kelas`
	var args []any
	if c.Role == "guru" {
		ids, err := a.waliKelasIDs(r, c)
		if err != nil {
			serverError(w, err)
			return
		}
		cond, a2 := inClause("n.id_kelas", 1, ids)
		q += " WHERE " + cond
		args = a2
	}
	q += " GROUP BY k.id_kelas, k.nama_kelas ORDER BY k.nama_kelas"

	rows, err := a.db.QueryContext(r.Context(), q, args...)
	if err != nil {
		serverError(w, err)
		return
	}
	defer rows.Close()
	out := []M{}
	for rows.Next() {
		var n string
		var t int
		if err := rows.Scan(&n, &t); err != nil {
			serverError(w, err)
			return
		}
		out = append(out, M{"kelas": n, "total": t})
	}
	writeJSON(w, http.StatusOK, out)
}

// Rata-rata nilai per siswa per mapel — dihitung di database.
func (a *App) rekapSiswa(w http.ResponseWriter, r *http.Request) {
	c := claimsOf(r)
	q := `SELECT n.id_siswa, s.nama_siswa, m.mapel, COALESCE(k.nama_kelas,'-'), ROUND(AVG(n.nilai)::numeric, 1)
		FROM rekap_nilai n JOIN siswa s ON s.id_siswa = n.id_siswa JOIN mapel m ON m.id_mapel = n.id_mapel
		LEFT JOIN kelas k ON k.id_kelas = n.id_kelas`
	var args []any
	if c.Role == "guru" {
		ids, err := a.waliKelasIDs(r, c)
		if err != nil {
			serverError(w, err)
			return
		}
		cond, a2 := inClause("n.id_kelas", 1, ids)
		q += " WHERE " + cond
		args = a2
	}
	q += " GROUP BY n.id_siswa, s.nama_siswa, m.mapel, k.nama_kelas ORDER BY s.nama_siswa"

	rows, err := a.db.QueryContext(r.Context(), q, args...)
	if err != nil {
		serverError(w, err)
		return
	}
	defer rows.Close()
	out := []M{}
	for rows.Next() {
		var sid int64
		var sn, mp, kn string
		var avg float64
		if err := rows.Scan(&sid, &sn, &mp, &kn, &avg); err != nil {
			serverError(w, err)
			return
		}
		out = append(out, M{"id_siswa": sid, "nama_siswa": sn, "mata_pelajaran": mp, "kelas": kn, "nilai": avg})
	}
	writeJSON(w, http.StatusOK, out)
}

// ---------------- jadwal ----------------

const jadwalSelect = `SELECT j.id, j.kelas_id, j.mapel_id, j.guru_id, j.hari, j.jam_mulai::text, j.jam_selesai::text,
	COALESCE(m.mapel,''), COALESCE(g.nama_guru,''), COALESCE(k.nama_kelas,'')
	FROM jadwal j LEFT JOIN mapel m ON m.id_mapel = j.mapel_id LEFT JOIN guru g ON g.id_guru = j.guru_id LEFT JOIN kelas k ON k.id_kelas = j.kelas_id`

func scanJadwal(rows *sql.Rows, withKelas bool) (M, error) {
	var id, kelasID int64
	var mid, gid sql.NullInt64
	var hari, mulai, selesai, mn, gn, kn string
	if err := rows.Scan(&id, &kelasID, &mid, &gid, &hari, &mulai, &selesai, &mn, &gn, &kn); err != nil {
		return nil, err
	}
	row := M{"id": id, "kelas_id": kelasID, "mapel_id": nullableInt(mid), "guru_id": nullableInt(gid), "hari": hari,
		"jam_mulai": mulai, "jam_selesai": selesai, "istirahat": nil}
	if mid.Valid {
		row["mapel"] = M{"id_mapel": mid.Int64, "mapel": mn}
	} else {
		row["mapel"] = nil
	}
	if gid.Valid {
		row["guru"] = M{"id_guru": gid.Int64, "nama_guru": gn}
	} else {
		row["guru"] = nil
	}
	if withKelas {
		row["kelas"] = M{"id_kelas": kelasID, "nama_kelas": kn}
	}
	return row, nil
}

func nullableInt(n sql.NullInt64) any {
	if n.Valid {
		return n.Int64
	}
	return nil
}

func (a *App) jadwalList(w http.ResponseWriter, r *http.Request) {
	data, err := a.cache.Remember("jadwal", 5*time.Minute, func() (any, error) {
		rows, err := a.db.QueryContext(r.Context(), jadwalSelect+` ORDER BY j.kelas_id, j.jam_mulai`)
		if err != nil {
			return nil, err
		}
		defer rows.Close()
		out := []M{}
		for rows.Next() {
			row, err := scanJadwal(rows, false)
			if err != nil {
				return nil, err
			}
			out = append(out, row)
		}
		return out, rows.Err()
	})
	if err != nil {
		serverError(w, err)
		return
	}
	writeRaw(w, http.StatusOK, data)
}

func (a *App) jadwalHariIni(w http.ResponseWriter, r *http.Request) {
	// Zona waktu sekolah (WITA), bukan UTC server
	now := time.Now().In(a.loc)
	hari := hariList[(int(now.Weekday())+6)%7] // Weekday: Minggu=0 → indeks Senin=0

	q := jadwalSelect + ` WHERE j.hari = $1`
	args := []any{hari}
	if c := claimsOf(r); r.URL.Query().Get("mine") != "" && c.Role == "guru" {
		q += ` AND j.guru_id = $2`
		args = append(args, c.ID)
	}
	q += ` ORDER BY j.jam_mulai`

	rows, err := a.db.QueryContext(r.Context(), q, args...)
	if err != nil {
		serverError(w, err)
		return
	}
	defer rows.Close()
	out := []M{}
	for rows.Next() {
		row, err := scanJadwal(rows, true)
		if err != nil {
			serverError(w, err)
			return
		}
		out = append(out, row)
	}
	writeJSON(w, http.StatusOK, M{"hari": hari, "data": out})
}

func normTime(t string) string {
	if len(t) == 5 {
		return t + ":00"
	}
	return t
}

func (a *App) jadwalStore(w http.ResponseWriter, r *http.Request) {
	var in struct {
		KelasID    int64  `json:"kelas_id"`
		Hari       string `json:"hari"`
		MapelID    int64  `json:"mapel_id"`
		GuruID     int64  `json:"guru_id"`
		JamMulai   string `json:"jam_mulai"`
		JamSelesai string `json:"jam_selesai"`
	}
	if err := decodeJSON(r, &in); err != nil {
		fail(w, http.StatusBadRequest, "Permintaan tidak valid.")
		return
	}

	v := newValidator()
	if in.KelasID <= 0 {
		v.add("kelas_id", "Kelas wajib diisi.")
	}
	if in.MapelID <= 0 {
		v.add("mapel_id", "Mata pelajaran wajib diisi.")
	}
	if in.GuruID <= 0 {
		v.add("guru_id", "Guru wajib diisi.")
	}
	okHari := false
	for _, h := range hariList {
		if h == in.Hari {
			okHari = true
		}
	}
	if !okHari {
		v.add("hari", "Hari tidak valid.")
	}
	if !timeRe.MatchString(in.JamMulai) || !timeRe.MatchString(in.JamSelesai) {
		v.add("jam_mulai", "Format jam tidak valid.")
	}
	if v.bad() {
		v.respond(w)
		return
	}
	mulai, selesai := normTime(in.JamMulai), normTime(in.JamSelesai)
	if selesai <= mulai {
		fail(w, http.StatusUnprocessableEntity, "Jam selesai harus setelah jam mulai.")
		return
	}

	// Cek + simpan dalam SATU transaksi dengan kunci penasihat (advisory lock), supaya dua admin yang
	// menyimpan bersamaan tidak bisa sama-sama lolos dan membuat jadwal bentrok.
	tx, err := a.db.BeginTx(r.Context(), nil)
	if err != nil {
		serverError(w, err)
		return
	}
	defer tx.Rollback()
	if _, err = tx.ExecContext(r.Context(), `SELECT pg_advisory_xact_lock(7022)`); err != nil {
		serverError(w, err)
		return
	}

	var kOK, mOK, gOK bool
	var namaGuru, namaMapel string
	if err = tx.QueryRowContext(r.Context(), `SELECT EXISTS(SELECT 1 FROM kelas WHERE id_kelas=$1), EXISTS(SELECT 1 FROM mapel WHERE id_mapel=$2),
		EXISTS(SELECT 1 FROM guru WHERE id_guru=$3), COALESCE((SELECT nama_guru FROM guru WHERE id_guru=$3),''),
		COALESCE((SELECT mapel FROM mapel WHERE id_mapel=$2),'')`, in.KelasID, in.MapelID, in.GuruID).Scan(&kOK, &mOK, &gOK, &namaGuru, &namaMapel); err != nil {
		serverError(w, err)
		return
	}
	if !kOK || !mOK || !gOK {
		fail(w, http.StatusUnprocessableEntity, "Kelas, mata pelajaran, atau guru tidak valid.")
		return
	}

	// 1) Kelas yang sama tidak boleh punya dua pelajaran yang jamnya beririsan
	var cMapel, cGuru, cMulai, cSelesai string
	err = tx.QueryRowContext(r.Context(), `SELECT COALESCE(m.mapel,''), COALESCE(g.nama_guru,''), j.jam_mulai::text, j.jam_selesai::text
		FROM jadwal j LEFT JOIN mapel m ON m.id_mapel = j.mapel_id LEFT JOIN guru g ON g.id_guru = j.guru_id
		WHERE j.kelas_id = $1 AND j.hari = $2 AND j.jam_mulai < $4::time AND j.jam_selesai > $3::time LIMIT 1`,
		in.KelasID, in.Hari, mulai, selesai).Scan(&cMapel, &cGuru, &cMulai, &cSelesai)
	if err == nil {
		fail(w, http.StatusUnprocessableEntity, fmt.Sprintf("Jam ini sudah terisi di kelas tersebut: %s (%s) pada %s %s–%s.",
			cMapel, cGuru, in.Hari, hhmm(cMulai), hhmm(cSelesai)))
		return
	}
	if !errors.Is(err, sql.ErrNoRows) {
		serverError(w, err)
		return
	}

	// 2) Satu guru tidak bisa mengajar di dua kelas pada jam yang beririsan
	var gKelas, gMapel, gMulai, gSelesai string
	err = tx.QueryRowContext(r.Context(), `SELECT COALESCE(k.nama_kelas,''), COALESCE(m.mapel,''), j.jam_mulai::text, j.jam_selesai::text
		FROM jadwal j LEFT JOIN kelas k ON k.id_kelas = j.kelas_id LEFT JOIN mapel m ON m.id_mapel = j.mapel_id
		WHERE j.guru_id = $1 AND j.hari = $2 AND j.jam_mulai < $4::time AND j.jam_selesai > $3::time LIMIT 1`,
		in.GuruID, in.Hari, mulai, selesai).Scan(&gKelas, &gMapel, &gMulai, &gSelesai)
	if err == nil {
		fail(w, http.StatusUnprocessableEntity, fmt.Sprintf("%s sudah mengajar %s di kelas %s pada %s %s–%s.",
			namaGuru, gMapel, gKelas, in.Hari, hhmm(gMulai), hhmm(gSelesai)))
		return
	}
	if !errors.Is(err, sql.ErrNoRows) {
		serverError(w, err)
		return
	}
	_ = namaMapel

	var id int64
	if err = tx.QueryRowContext(r.Context(), `INSERT INTO jadwal (kelas_id, hari, mapel_id, guru_id, jam_mulai, jam_selesai, created_at, updated_at)
		VALUES ($1,$2,$3,$4,$5::time,$6::time,NOW(),NOW()) RETURNING id`, in.KelasID, in.Hari, in.MapelID, in.GuruID, mulai, selesai).Scan(&id); err != nil {
		serverError(w, err)
		return
	}
	if err = tx.Commit(); err != nil {
		serverError(w, err)
		return
	}
	a.cache.Flush("jadwal")
	a.catat(r, "tambah", "jadwal", namaGuru+" · "+in.Hari+" "+hhmm(mulai))
	created(w, "Jadwal berhasil ditambahkan", M{"data": M{"id": id}})
}

// hhmm: "07:30:00" → "07:30"
func hhmm(t string) string {
	if len(t) >= 5 {
		return t[:5]
	}
	return t
}

func (a *App) jadwalDelete(w http.ResponseWriter, r *http.Request) {
	id, valid := pathID(r)
	if !valid {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	res, err := a.db.ExecContext(r.Context(), `DELETE FROM jadwal WHERE id = $1`, id)
	if err != nil {
		serverError(w, err)
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	a.cache.Flush("jadwal")
	a.catat(r, "hapus", "jadwal", "id "+strconv.FormatInt(id, 10))
	ok(w, "Jadwal berhasil dihapus", nil)
}

func (a *App) jadwalReset(w http.ResponseWriter, r *http.Request) {
	var in struct {
		KelasID int64 `json:"kelas_id"`
	}
	if err := decodeJSON(r, &in); err != nil || in.KelasID <= 0 {
		fail(w, http.StatusUnprocessableEntity, "Kelas wajib diisi.")
		return
	}
	if _, err := a.db.ExecContext(r.Context(), `DELETE FROM jadwal WHERE kelas_id = $1`, in.KelasID); err != nil {
		serverError(w, err)
		return
	}
	a.cache.Flush("jadwal")
	a.catat(r, "reset", "jadwal", "kelas id "+strconv.FormatInt(in.KelasID, 10))
	ok(w, "Jadwal kelas berhasil direset", nil)
}
