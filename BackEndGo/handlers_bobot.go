package main

import (
	"context"
	"math"
	"net/http"
	"strconv"
)

// Bobot komponen nilai (persen). Default 30/30/40.
type Bobot struct {
	Tugas int `json:"tugas"`
	UTS   int `json:"uts"`
	UAS   int `json:"uas"`
}

func (a *App) ambilBobot(ctx context.Context) (Bobot, error) {
	b := Bobot{Tugas: 30, UTS: 30, UAS: 40}
	rows, err := a.db.QueryContext(ctx, `SELECT kunci, nilai FROM pengaturan WHERE kunci IN ('bobot_tugas','bobot_uts','bobot_uas')`)
	if err != nil {
		return b, err
	}
	defer rows.Close()
	for rows.Next() {
		var k, v string
		if err := rows.Scan(&k, &v); err != nil {
			return b, err
		}
		n, convErr := strconv.Atoi(v)
		if convErr != nil {
			continue
		}
		switch k {
		case "bobot_tugas":
			b.Tugas = n
		case "bobot_uts":
			b.UTS = n
		case "bobot_uas":
			b.UAS = n
		}
	}
	return b, rows.Err()
}

// hitungAkhir: nilai akhir berbobot. Komponen yang kosong diabaikan (bobot disesuaikan otomatis).
func hitungAkhir(b Bobot, tugas, uts, uas *int) int {
	var sum, w float64
	add := func(v *int, wt int) {
		if v != nil {
			sum += float64(*v) * float64(wt)
			w += float64(wt)
		}
	}
	add(tugas, b.Tugas)
	add(uts, b.UTS)
	add(uas, b.UAS)
	if w == 0 { // semua bobot komponen terisi bernilai 0 → rata-rata biasa
		var cnt float64
		for _, v := range []*int{tugas, uts, uas} {
			if v != nil {
				sum += float64(*v)
				cnt++
			}
		}
		if cnt == 0 {
			return 0
		}
		return int(math.Round(sum / cnt))
	}
	return int(math.Round(sum / w))
}

// GET /api/bobot-nilai
func (a *App) bobotGet(w http.ResponseWriter, r *http.Request) {
	b, err := a.ambilBobot(r.Context())
	if err != nil {
		serverError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, b)
}

// POST /api/bobot-nilai — admin. Jumlah bobot harus 100. Nilai yang sudah tersimpan TIDAK dihitung ulang otomatis.
func (a *App) bobotSimpan(w http.ResponseWriter, r *http.Request) {
	var in Bobot
	if err := decodeJSON(r, &in); err != nil {
		fail(w, http.StatusBadRequest, "Permintaan tidak valid.")
		return
	}
	for _, v := range []int{in.Tugas, in.UTS, in.UAS} {
		if v < 0 || v > 100 {
			fail(w, http.StatusUnprocessableEntity, "Setiap bobot harus antara 0 sampai 100.")
			return
		}
	}
	if in.Tugas+in.UTS+in.UAS != 100 {
		fail(w, http.StatusUnprocessableEntity, "Jumlah bobot harus tepat 100%.")
		return
	}
	tx, err := a.db.BeginTx(r.Context(), nil)
	if err != nil {
		serverError(w, err)
		return
	}
	defer tx.Rollback()
	for k, v := range map[string]int{"bobot_tugas": in.Tugas, "bobot_uts": in.UTS, "bobot_uas": in.UAS} {
		if _, err := tx.ExecContext(r.Context(), `INSERT INTO pengaturan (kunci, nilai) VALUES ($1, $2)
			ON CONFLICT (kunci) DO UPDATE SET nilai = EXCLUDED.nilai`, k, strconv.Itoa(v)); err != nil {
			serverError(w, err)
			return
		}
	}
	if err := tx.Commit(); err != nil {
		serverError(w, err)
		return
	}
	a.catat(r, "ubah", "bobot nilai", "Tugas "+strconv.Itoa(in.Tugas)+" / UTS "+strconv.Itoa(in.UTS)+" / UAS "+strconv.Itoa(in.UAS))
	ok(w, "Bobot nilai disimpan", M{"bobot": in})
}
