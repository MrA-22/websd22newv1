package main

import (
	"net/http"
	"strconv"
	"strings"
	"time"
)

type importRow struct {
	NISN         string `json:"nisn"`
	Nama         string `json:"nama"`
	TanggalLahir string `json:"tanggal_lahir"`
	Kelas        string `json:"kelas"`
	Alamat       string `json:"alamat"`
	NoHP         string `json:"nohp"`
}

var layoutTanggal = []string{"2006-01-02", "02/01/2006", "2/1/2006", "02-01-2006", "2-1-2006", "02.01.2006", "2.1.2006"}

// tanggalFleksibel: menerima YYYY-MM-DD maupun DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY → "YYYY-MM-DD".
func tanggalFleksibel(s string) (string, bool) {
	s = strings.TrimSpace(s)
	for _, l := range layoutTanggal {
		if t, err := time.Parse(l, s); err == nil && t.Year() >= 1990 && t.Year() <= time.Now().Year() {
			return t.Format("2006-01-02"), true
		}
	}
	return "", false
}

// POST /api/siswa/import — admin. dry_run=true hanya memeriksa; false menyimpan baris yang valid (satu transaksi).
func (a *App) siswaImport(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Rows   []importRow `json:"rows"`
		DryRun bool        `json:"dry_run"`
	}
	r.Body = http.MaxBytesReader(w, r.Body, 2<<20)
	if err := decodeJSON(r, &in); err != nil {
		fail(w, http.StatusBadRequest, "Permintaan tidak valid.")
		return
	}
	if len(in.Rows) == 0 {
		fail(w, http.StatusUnprocessableEntity, "Tidak ada data untuk diimpor.")
		return
	}
	if len(in.Rows) > 500 {
		fail(w, http.StatusUnprocessableEntity, "Maksimal 500 baris per impor. Pecah file menjadi beberapa bagian.")
		return
	}

	// nama kelas → id (tidak peka huruf besar/kecil)
	kelas := map[string]int64{}
	krows, err := a.db.QueryContext(r.Context(), `SELECT id_kelas, nama_kelas FROM kelas`)
	if err != nil {
		serverError(w, err)
		return
	}
	for krows.Next() {
		var id int64
		var n string
		if err := krows.Scan(&id, &n); err == nil {
			kelas[strings.ToLower(strings.TrimSpace(n))] = id
		}
	}
	krows.Close()

	// NISN yang sudah ada di database
	ada := map[string]bool{}
	nisns := make([]int64, 0)
	_ = nisns
	ph := make([]string, 0, len(in.Rows))
	args := make([]any, 0, len(in.Rows))
	for _, row := range in.Rows {
		if n := strings.TrimSpace(row.NISN); n != "" {
			args = append(args, n)
			ph = append(ph, "$"+strconv.Itoa(len(args)))
		}
	}
	if len(args) > 0 {
		erows, err := a.db.QueryContext(r.Context(), `SELECT nisn::text FROM siswa WHERE nisn::text IN (`+strings.Join(ph, ",")+`)`, args...)
		if err != nil {
			serverError(w, err)
			return
		}
		for erows.Next() {
			var n string
			if err := erows.Scan(&n); err == nil {
				ada[n] = true
			}
		}
		erows.Close()
	}

	type valid struct {
		row     importRow
		tanggal string
		kelasID int64
	}
	hasil := make([]M, 0, len(in.Rows))
	oke := []valid{}
	dalamFile := map[string]int{}

	for i, row := range in.Rows {
		nisn := strings.TrimSpace(row.NISN)
		nama := strings.TrimSpace(row.Nama)
		pesan := ""
		var tgl string
		var kid int64

		switch {
		case nisn == "":
			pesan = "NISN kosong"
		case len([]rune(nisn)) > 20:
			pesan = "NISN terlalu panjang (maks 20)"
		case ada[nisn]:
			pesan = "NISN sudah terdaftar di database"
		case dalamFile[nisn] > 0:
			pesan = "NISN ganda di file (sama dengan baris " + strconv.Itoa(dalamFile[nisn]) + ")"
		case nama == "":
			pesan = "Nama kosong"
		case len([]rune(nama)) > 100:
			pesan = "Nama terlalu panjang (maks 100)"
		}
		if pesan == "" {
			t, okTgl := tanggalFleksibel(row.TanggalLahir)
			if !okTgl {
				pesan = "Tanggal lahir tidak valid (pakai YYYY-MM-DD atau DD/MM/YYYY)"
			}
			tgl = t
		}
		if pesan == "" {
			id, found := kelas[strings.ToLower(strings.TrimSpace(row.Kelas))]
			if !found {
				pesan = "Kelas \"" + strings.TrimSpace(row.Kelas) + "\" tidak ditemukan"
			}
			kid = id
		}

		if nisn != "" && dalamFile[nisn] == 0 {
			dalamFile[nisn] = i + 1
		}
		item := M{"baris": i + 1, "nisn": nisn, "nama": nama, "kelas": strings.TrimSpace(row.Kelas)}
		if pesan == "" {
			item["status"] = "ok"
			oke = append(oke, valid{row: row, tanggal: tgl, kelasID: kid})
		} else {
			item["status"] = "error"
			item["pesan"] = pesan
		}
		hasil = append(hasil, item)
	}

	dibuat := 0
	if !in.DryRun && len(oke) > 0 {
		var sb strings.Builder
		sb.WriteString(`INSERT INTO siswa (nisn, nama_siswa, tgll_siswa, alamat, nohp_ortu, foto_siswa, id_kelas) VALUES `)
		vals := make([]any, 0, len(oke)*6)
		for i, v := range oke {
			if i > 0 {
				sb.WriteString(",")
			}
			b := i * 6
			sb.WriteString("($" + strconv.Itoa(b+1) + ",$" + strconv.Itoa(b+2) + ",$" + strconv.Itoa(b+3) + "::date,$" + strconv.Itoa(b+4) + ",$" + strconv.Itoa(b+5) + ",NULL,$" + strconv.Itoa(b+6) + ")")
			alamat := strings.TrimSpace(v.row.Alamat)
			if alamat == "" {
				alamat = "-"
			}
			hp := strings.TrimSpace(v.row.NoHP)
			if hp == "" {
				hp = "-"
			}
			if len([]rune(hp)) > 15 {
				hp = string([]rune(hp)[:15])
			}
			vals = append(vals, strings.TrimSpace(v.row.NISN), strings.TrimSpace(v.row.Nama), v.tanggal, alamat, hp, v.kelasID)
		}
		tx, err := a.db.BeginTx(r.Context(), nil)
		if err != nil {
			serverError(w, err)
			return
		}
		defer tx.Rollback()
		if _, err := tx.ExecContext(r.Context(), sb.String(), vals...); err != nil {
			serverError(w, err)
			return
		}
		if err := tx.Commit(); err != nil {
			serverError(w, err)
			return
		}
		dibuat = len(oke)
		a.cache.Flush("siswa")
		a.catat(r, "impor", "siswa", strconv.Itoa(dibuat)+" siswa dari file")
	}

	writeJSON(w, http.StatusOK, M{"status": "success", "dry_run": in.DryRun, "total": len(in.Rows), "valid": len(oke),
		"error": len(in.Rows) - len(oke), "dibuat": dibuat, "hasil": hasil})
}

type importGuruRow struct {
	NUPTK        string `json:"nuptk"`
	Nama         string `json:"nama"`
	TanggalLahir string `json:"tanggal_lahir"`
	Mengajar     string `json:"mengajar"`
	Jabatan      string `json:"jabatan"`
	Alamat       string `json:"alamat"`
	NoHP         string `json:"nohp"`
}

func tanggalFleksibelGuru(s string) (string, bool) {
	s = strings.TrimSpace(s)
	for _, l := range layoutTanggal {
		if t, err := time.Parse(l, s); err == nil && t.Year() >= 1940 && t.Year() <= time.Now().Year() {
			return t.Format("2006-01-02"), true
		}
	}
	return "", false
}

// POST /api/guru/import — admin. dry_run=true hanya memeriksa; false menyimpan baris valid dalam satu transaksi.
func (a *App) guruImport(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Rows   []importGuruRow `json:"rows"`
		DryRun bool            `json:"dry_run"`
	}
	r.Body = http.MaxBytesReader(w, r.Body, 2<<20)
	if err := decodeJSON(r, &in); err != nil {
		fail(w, http.StatusBadRequest, "Permintaan tidak valid.")
		return
	}
	if len(in.Rows) == 0 {
		fail(w, http.StatusUnprocessableEntity, "Tidak ada data untuk diimpor.")
		return
	}
	if len(in.Rows) > 500 {
		fail(w, http.StatusUnprocessableEntity, "Maksimal 500 baris per impor.")
		return
	}

	ada := map[string]bool{}
	ph := make([]string, 0, len(in.Rows))
	args := make([]any, 0, len(in.Rows))
	for _, row := range in.Rows {
		if n := strings.TrimSpace(row.NUPTK); n != "" {
			args = append(args, n)
			ph = append(ph, "$"+strconv.Itoa(len(args)))
		}
	}
	if len(args) > 0 {
		erows, err := a.db.QueryContext(r.Context(), `SELECT nuptk::text FROM guru WHERE nuptk::text IN (`+strings.Join(ph, ",")+`)`, args...)
		if err != nil {
			serverError(w, err)
			return
		}
		for erows.Next() {
			var n string
			if erows.Scan(&n) == nil {
				ada[n] = true
			}
		}
		erows.Close()
	}

	type valid struct {
		row     importGuruRow
		tanggal string
		jabatan string
	}
	hasil := make([]M, 0, len(in.Rows))
	oke := []valid{}
	dalamFile := map[string]int{}

	for i, row := range in.Rows {
		nuptk := strings.TrimSpace(row.NUPTK)
		nama := strings.TrimSpace(row.Nama)
		jabatan := strings.TrimSpace(row.Jabatan)
		if jabatan == "" {
			jabatan = "Guru"
		}
		pesan := ""
		tgl := ""
		switch {
		case nuptk == "":
			pesan = "NUPTK kosong"
		case len([]rune(nuptk)) > 30:
			pesan = "NUPTK terlalu panjang (maks 30)"
		case ada[nuptk]:
			pesan = "NUPTK sudah terdaftar di database"
		case dalamFile[nuptk] > 0:
			pesan = "NUPTK ganda di file (baris " + strconv.Itoa(dalamFile[nuptk]) + ")"
		case nama == "":
			pesan = "Nama guru kosong"
		case len([]rune(nama)) > 100:
			pesan = "Nama terlalu panjang (maks 100)"
		}
		if pesan == "" {
			if strings.TrimSpace(row.TanggalLahir) != "" {
				t, okTgl := tanggalFleksibelGuru(row.TanggalLahir)
				if !okTgl {
					pesan = "Tanggal lahir tidak valid (pakai YYYY-MM-DD atau DD/MM/YYYY)"
				}
				tgl = t
			} else {
				tgl = "1990-01-01"
			}
		}
		if nuptk != "" && dalamFile[nuptk] == 0 {
			dalamFile[nuptk] = i + 1
		}
		item := M{"baris": i + 1, "nuptk": nuptk, "nama": nama, "mengajar": strings.TrimSpace(row.Mengajar)}
		if pesan == "" {
			item["status"] = "ok"
			oke = append(oke, valid{row: row, tanggal: tgl, jabatan: jabatan})
		} else {
			item["status"] = "error"
			item["pesan"] = pesan
		}
		hasil = append(hasil, item)
	}

	dibuat := 0
	if !in.DryRun && len(oke) > 0 {
		tx, err := a.db.BeginTx(r.Context(), nil)
		if err != nil {
			serverError(w, err)
			return
		}
		defer tx.Rollback()
		for _, v := range oke {
			mengajar := strings.TrimSpace(v.row.Mengajar)
			if mengajar == "" {
				mengajar = "-"
			}
			alamat := strings.TrimSpace(v.row.Alamat)
			if alamat == "" {
				alamat = "-"
			}
			hp := strings.TrimSpace(v.row.NoHP)
			if hp == "" {
				hp = "-"
			}
			if rs := []rune(hp); len(rs) > 20 {
				hp = string(rs[:20])
			}
			if _, err := tx.ExecContext(r.Context(), `INSERT INTO guru (nuptk, nama_guru, tgll_guru, mengajar, alamat_guru, nohp_guru, foto_guru, jabatan)
				VALUES ($1, $2, $3::date, $4, $5, $6, NULL, $7)`,
				strings.TrimSpace(v.row.NUPTK), strings.TrimSpace(v.row.Nama), v.tanggal, mengajar, alamat, hp, v.jabatan); err != nil {
				serverError(w, err)
				return
			}
		}
		if err := tx.Commit(); err != nil {
			serverError(w, err)
			return
		}
		dibuat = len(oke)
		a.cache.Flush("guru")
		a.catat(r, "impor", "guru", strconv.Itoa(dibuat)+" guru dari file")
	}

	writeJSON(w, http.StatusOK, M{"status": "success", "dry_run": in.DryRun, "total": len(in.Rows), "valid": len(oke),
		"error": len(in.Rows) - len(oke), "dibuat": dibuat, "hasil": hasil})
}

type importNilaiRow struct {
	NISN  string `json:"nisn"`
	Mapel string `json:"mapel"`
	Tugas any    `json:"tugas"`
	UTS   any    `json:"uts"`
	UAS   any    `json:"uas"`
	Nilai any    `json:"nilai"`
}

// POST /api/nilai/import — admin. Cocokkan siswa lewat NISN dan mapel lewat nama (upsert nilai per siswa & mapel).
func (a *App) nilaiImport(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Rows   []importNilaiRow `json:"rows"`
		DryRun bool             `json:"dry_run"`
	}
	r.Body = http.MaxBytesReader(w, r.Body, 2<<20)
	if err := decodeJSON(r, &in); err != nil {
		fail(w, http.StatusBadRequest, "Permintaan tidak valid.")
		return
	}
	if len(in.Rows) == 0 {
		fail(w, http.StatusUnprocessableEntity, "Tidak ada data nilai untuk diimpor.")
		return
	}
	if len(in.Rows) > 500 {
		fail(w, http.StatusUnprocessableEntity, "Maksimal 500 baris per impor.")
		return
	}

	bobot, err := a.ambilBobot(r.Context())
	if err != nil {
		serverError(w, err)
		return
	}

	// mapel name (lower) -> id_mapel
	mapelMap := map[string]int64{}
	mrows, err := a.db.QueryContext(r.Context(), `SELECT id_mapel, mapel FROM mapel`)
	if err != nil {
		serverError(w, err)
		return
	}
	for mrows.Next() {
		var id int64
		var nm string
		if mrows.Scan(&id, &nm) == nil {
			mapelMap[strings.ToLower(strings.TrimSpace(nm))] = id
		}
	}
	mrows.Close()

	// siswa by nisn -> (id_siswa, id_kelas, nama_siswa)
	type sInfo struct {
		id      int64
		kelasID int64
		nama    string
	}
	siswaMap := map[string]sInfo{}
	srows, err := a.db.QueryContext(r.Context(), `SELECT id_siswa, COALESCE(id_kelas,0), COALESCE(nisn::text,''), nama_siswa FROM siswa`)
	if err != nil {
		serverError(w, err)
		return
	}
	for srows.Next() {
		var info sInfo
		var nisn string
		if srows.Scan(&info.id, &info.kelasID, &nisn, &info.nama) == nil && nisn != "" {
			siswaMap[strings.TrimSpace(nisn)] = info
		}
	}
	srows.Close()

	type valid struct {
		idSiswa         int64
		idKelas         int64
		idMapel         int64
		akhir           int
		tugas, uts, uas *int
	}
	hasil := make([]M, 0, len(in.Rows))
	oke := []valid{}
	for i, row := range in.Rows {
		nisn := strings.TrimSpace(row.NISN)
		mapelNama := strings.TrimSpace(row.Mapel)
		pesan := ""
		s, okSiswa := siswaMap[nisn]
		idMapel, okMapel := mapelMap[strings.ToLower(mapelNama)]
		var akhir int
		var t, u, s2 *int

		switch {
		case nisn == "":
			pesan = "NISN kosong"
		case !okSiswa:
			pesan = "Siswa dengan NISN \"" + nisn + "\" tidak ditemukan"
		case s.kelasID <= 0:
			pesan = "Siswa belum memiliki kelas"
		case mapelNama == "":
			pesan = "Nama mata pelajaran kosong"
		case !okMapel:
			pesan = "Mapel \"" + mapelNama + "\" tidak ditemukan"
		}
		if pesan == "" {
			var e1, e2, e3, e4 string
			var n *int
			t, e1 = angkaNilai(row.Tugas)
			u, e2 = angkaNilai(row.UTS)
			s2, e3 = angkaNilai(row.UAS)
			n, e4 = angkaNilai(row.Nilai)
			for _, e := range []string{e1, e2, e3, e4} {
				if e != "" {
					pesan = e
					break
				}
			}
			if pesan == "" {
				if t != nil || u != nil || s2 != nil {
					akhir = hitungAkhir(bobot, t, u, s2)
				} else if n != nil {
					akhir = *n
				} else {
					pesan = "Isi minimal salah satu kolom Tugas/UTS/UAS atau Nilai Akhir"
				}
			}
		}

		item := M{"baris": i + 1, "nisn": nisn, "nama": s.nama, "mapel": mapelNama, "nilai_akhir": akhir}
		if pesan == "" {
			item["status"] = "ok"
			oke = append(oke, valid{idSiswa: s.id, idKelas: s.kelasID, idMapel: idMapel, akhir: akhir, tugas: t, uts: u, uas: s2})
		} else {
			item["status"] = "error"
			item["pesan"] = pesan
		}
		hasil = append(hasil, item)
	}

	dibuat := 0
	if !in.DryRun && len(oke) > 0 {
		tx, err := a.db.BeginTx(r.Context(), nil)
		if err != nil {
			serverError(w, err)
			return
		}
		defer tx.Rollback()
		for _, v := range oke {
			var existID int64
			err := tx.QueryRowContext(r.Context(), `SELECT id FROM rekap_nilai WHERE id_siswa=$1 AND id_mapel=$2 LIMIT 1`, v.idSiswa, v.idMapel).Scan(&existID)
			if err == nil && existID > 0 {
				if _, err := tx.ExecContext(r.Context(), `UPDATE rekap_nilai SET id_kelas=$1, nilai=$2, nilai_tugas=$3, nilai_uts=$4, nilai_uas=$5, updated_at=NOW() WHERE id=$6`,
					v.idKelas, v.akhir, ptrAny(v.tugas), ptrAny(v.uts), ptrAny(v.uas), existID); err != nil {
					serverError(w, err)
					return
				}
			} else {
				if _, err := tx.ExecContext(r.Context(), `INSERT INTO rekap_nilai (id_siswa, id_kelas, id_mapel, nilai, nilai_tugas, nilai_uts, nilai_uas, created_at, updated_at)
					VALUES ($1,$2,$3,$4,$5,$6,$7,NOW(),NOW())`,
					v.idSiswa, v.idKelas, v.idMapel, v.akhir, ptrAny(v.tugas), ptrAny(v.uts), ptrAny(v.uas)); err != nil {
					serverError(w, err)
					return
				}
			}
		}
		if err := tx.Commit(); err != nil {
			serverError(w, err)
			return
		}
		dibuat = len(oke)
		a.catat(r, "impor", "nilai", strconv.Itoa(dibuat)+" baris nilai dari file")
	}

	writeJSON(w, http.StatusOK, M{"status": "success", "dry_run": in.DryRun, "total": len(in.Rows), "valid": len(oke),
		"error": len(in.Rows) - len(oke), "dibuat": dibuat, "hasil": hasil})
}
