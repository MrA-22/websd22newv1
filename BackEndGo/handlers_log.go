package main

import (
	"context"
	"log"
	"net/http"
	"strconv"
	"strings"
	"time"
)

// catat menulis log aktivitas di latar belakang (kegagalan hanya dicatat, tidak mengganggu respons).
func (a *App) catat(r *http.Request, aksi, objek, keterangan string) {
	peran, nama := "-", "-"
	if c := claimsOf(r); c != nil {
		peran, nama = c.Role, c.Name
	}
	a.catatSebagai(peran, nama, r, aksi, objek, keterangan)
}

func (a *App) catatSebagai(peran, nama string, r *http.Request, aksi, objek, keterangan string) {
	ip := clientIP(r)
	if len([]rune(keterangan)) > 300 {
		keterangan = string([]rune(keterangan)[:300])
	}
	go func() {
		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		if _, err := a.db.ExecContext(ctx, `INSERT INTO log_aktivitas (peran, pengguna, aksi, objek, keterangan, ip) VALUES ($1,$2,$3,$4,$5,$6)`,
			peran, nama, aksi, objek, keterangan, ip); err != nil {
			log.Printf("catat log: %v", err)
		}
	}()
}

// GET /api/log-aktivitas?objek=&aksi=&q=&limit= — admin.
func (a *App) logList(w http.ResponseWriter, r *http.Request) {
	q := `SELECT id, waktu, peran, COALESCE(pengguna,''), aksi, COALESCE(objek,''), COALESCE(keterangan,''), COALESCE(ip,'') FROM log_aktivitas`
	var args []any
	var where []string
	add := func(cond string, v any) {
		args = append(args, v)
		where = append(where, strings.Replace(cond, "?", "$"+strconv.Itoa(len(args)), 1))
	}
	if v := r.URL.Query().Get("objek"); v != "" {
		add("objek = ?", v)
	}
	if v := r.URL.Query().Get("aksi"); v != "" {
		add("aksi = ?", v)
	}
	if v := strings.TrimSpace(r.URL.Query().Get("q")); v != "" {
		add("(pengguna ILIKE ? OR keterangan ILIKE ?)", "%"+v+"%")
		// placeholder kedua memakai nomor yang sama
		where[len(where)-1] = strings.Replace(where[len(where)-1], "ILIKE ?", "ILIKE $"+strconv.Itoa(len(args)), 1)
	}
	if len(where) > 0 {
		q += " WHERE " + strings.Join(where, " AND ")
	}
	limit := int(queryInt(r, "limit"))
	if limit <= 0 || limit > 500 {
		limit = 200
	}
	q += " ORDER BY id DESC LIMIT " + strconv.Itoa(limit)

	rows, err := a.db.QueryContext(r.Context(), q, args...)
	if err != nil {
		serverError(w, err)
		return
	}
	defer rows.Close()

	out := []M{}
	for rows.Next() {
		var id int64
		var waktu time.Time
		var peran, pengguna, aksi, objek, ket, ip string
		if err := rows.Scan(&id, &waktu, &peran, &pengguna, &aksi, &objek, &ket, &ip); err != nil {
			serverError(w, err)
			return
		}
		out = append(out, M{"id": id, "waktu": waktu.Format(time.RFC3339), "peran": peran, "pengguna": pengguna,
			"aksi": aksi, "objek": objek, "keterangan": ket, "ip": ip})
	}
	if err := rows.Err(); err != nil {
		serverError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, out)
}
