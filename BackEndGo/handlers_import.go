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
