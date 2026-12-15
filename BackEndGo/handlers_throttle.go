package main

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"log"
	"math"
	"net/http"
	"strconv"
	"strings"
	"time"
)

// Pembatas percobaan login PER AKUN (melengkapi pembatas per IP di middleware).
// Gagal batasGagalAkun kali berturut-turut dalam jendelaGagal → akun dikunci lamaKunciAkun.
// Percobaan saat terkunci tidak dihitung dan tidak memperpanjang kunci. Login berhasil mereset hitungan.
// Hitungan berdasarkan nama yang diketik (ada atau tidaknya akun tidak terlihat dari luar).

const (
	batasGagalAkun   = 8
	jendelaGagal     = 15 * time.Minute
	lamaKunciAkun    = 15 * time.Minute
	ambangPeringatan = 3 // gagal sebanyak ini mulai tampil sebagai peringatan di panel admin
)

func kunciAkun(portal, username string) string {
	u := strings.ToLower(strings.TrimSpace(username))
	if rs := []rune(u); len(rs) > 100 {
		u = string(rs[:100])
	}
	return portal + ":" + u
}

// akunTerkunci mengembalikan sisa waktu kunci (0 bila tidak terkunci).
func (a *App) akunTerkunci(ctx context.Context, kunci string) (time.Duration, error) {
	var detik int64
	err := a.db.QueryRowContext(ctx, `SELECT GREATEST(CEIL(EXTRACT(EPOCH FROM (terkunci_sampai - NOW()))), 0)::bigint
		FROM percobaan_login WHERE kunci = $1 AND terkunci_sampai > NOW()`, kunci).Scan(&detik)
	if errors.Is(err, sql.ErrNoRows) {
		return 0, nil
	}
	if err != nil {
		return 0, err
	}
	return time.Duration(detik) * time.Second, nil
}

// catatGagalLogin menambah hitungan gagal dan mengunci akun bila sudah mencapai batas.
func (a *App) catatGagalLogin(ctx context.Context, kunci string) (gagal int, terkunci bool, err error) {
	err = a.db.QueryRowContext(ctx, `INSERT INTO percobaan_login (kunci, gagal, terakhir) VALUES ($1, 1, NOW())
		ON CONFLICT (kunci) DO UPDATE SET
			gagal = CASE WHEN percobaan_login.terakhir < NOW() - $2::int * INTERVAL '1 second' THEN 1 ELSE percobaan_login.gagal + 1 END,
			terakhir = NOW()
		RETURNING gagal`, kunci, int(jendelaGagal.Seconds())).Scan(&gagal)
	if err != nil {
		return 0, false, err
	}
	if gagal >= batasGagalAkun {
		_, err = a.db.ExecContext(ctx, `UPDATE percobaan_login SET terkunci_sampai = NOW() + $2::int * INTERVAL '1 second', gagal = 0 WHERE kunci = $1`,
			kunci, int(lamaKunciAkun.Seconds()))
		return gagal, true, err
	}
	if time.Now().UnixNano()%100 == 0 { // pembersihan baris lama secara oportunistik
		go func() {
			c, cancel := context.WithTimeout(context.Background(), 5*time.Second)
			defer cancel()
			_, _ = a.db.ExecContext(c, `DELETE FROM percobaan_login WHERE terakhir < NOW() - INTERVAL '1 day'`)
		}()
	}
	return gagal, false, nil
}

func (a *App) resetGagalLogin(ctx context.Context, kunci string) {
	if _, err := a.db.ExecContext(ctx, `DELETE FROM percobaan_login WHERE kunci = $1`, kunci); err != nil {
		log.Printf("reset gagal login: %v", err)
	}
}

func kirimTerkunci(w http.ResponseWriter, sisa time.Duration) {
	menit := int(math.Ceil(sisa.Minutes()))
	if menit < 1 {
		menit = 1
	}
	w.Header().Set("Retry-After", strconv.Itoa(int(sisa.Seconds())+1))
	fail(w, http.StatusTooManyRequests, "Terlalu banyak percobaan masuk yang gagal. Akun dikunci sementara, coba lagi dalam "+strconv.Itoa(menit)+" menit.")
}

// gagalLogin mencatat satu kegagalan login lalu membalas klien (401, atau 429 bila akun baru saja terkunci).
func (a *App) gagalLogin(w http.ResponseWriter, r *http.Request, kunci, username, pesan string) {
	gagal, terkunci, err := a.catatGagalLogin(r.Context(), kunci)
	if err != nil {
		log.Printf("catat gagal login: %v", err)
	}
	a.catatSebagai("-", username, r, "login gagal", "akun", "")
	if terkunci {
		a.catatSebagai("sistem", username, r, "kunci akun", "akun",
			fmt.Sprintf("%d kali gagal berturut-turut; dikunci %d menit", batasGagalAkun, int(lamaKunciAkun.Minutes())))
		kirimTerkunci(w, lamaKunciAkun)
		return
	}
	if sisa := batasGagalAkun - gagal; err == nil && sisa > 0 && sisa <= 3 {
		pesan += " Sisa percobaan: " + strconv.Itoa(sisa) + "."
	}
	fail(w, http.StatusUnauthorized, pesan)
}

// GET /api/akun-terkunci — admin: akun yang sedang dikunci atau mulai banyak gagal.
func (a *App) akunTerkunciList(w http.ResponseWriter, r *http.Request) {
	rows, err := a.db.QueryContext(r.Context(), `SELECT kunci, gagal, terakhir,
		COALESCE(GREATEST(CEIL(EXTRACT(EPOCH FROM (terkunci_sampai - NOW()))), 0), 0)::bigint
		FROM percobaan_login
		WHERE terkunci_sampai > NOW() OR (gagal >= $1 AND terakhir > NOW() - $2::int * INTERVAL '1 second')
		ORDER BY terakhir DESC LIMIT 100`, ambangPeringatan, int(jendelaGagal.Seconds()))
	if err != nil {
		serverError(w, err)
		return
	}
	defer rows.Close()

	out := []M{}
	for rows.Next() {
		var kunci string
		var gagal int
		var terakhir time.Time
		var sisa int64
		if err := rows.Scan(&kunci, &gagal, &terakhir, &sisa); err != nil {
			serverError(w, err)
			return
		}
		portal, pengguna, _ := strings.Cut(kunci, ":")
		label := "Staf / guru"
		if portal == "ortu" {
			label = "Orang tua"
		} else if portal == "ppdb" {
			label = "PPDB"
		}
		out = append(out, M{"kunci": kunci, "portal": label, "pengguna": pengguna, "gagal": gagal,
			"terkunci": sisa > 0, "sisa_detik": sisa, "terakhir": terakhir.Format(time.RFC3339)})
	}
	if err := rows.Err(); err != nil {
		serverError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, out)
}

// POST /api/akun-terkunci/buka — admin: buka kunci / reset hitungan satu akun.
func (a *App) akunBukaKunci(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Kunci string `json:"kunci"`
	}
	if err := decodeJSON(r, &in); err != nil || strings.TrimSpace(in.Kunci) == "" {
		fail(w, http.StatusBadRequest, "Permintaan tidak valid.")
		return
	}
	res, err := a.db.ExecContext(r.Context(), `DELETE FROM percobaan_login WHERE kunci = $1`, in.Kunci)
	if err != nil {
		serverError(w, err)
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		fail(w, http.StatusNotFound, "Data tidak ditemukan atau sudah terbuka.")
		return
	}
	a.catat(r, "buka kunci", "akun", in.Kunci)
	ok(w, "Kunci akun dibuka", nil)
}

// --- PPDB: pembatas tebak tanggal lahir per nomor pendaftaran (dipakai cek status & unggah berkas) ---

// ppdbTerkunci memeriksa kunci per nomor; true berarti respons 429 sudah dikirim.
func (a *App) ppdbTerkunci(w http.ResponseWriter, r *http.Request, nomor string) bool {
	sisa, err := a.akunTerkunci(r.Context(), "ppdb:"+nomor)
	if err != nil {
		serverError(w, err)
		return true
	}
	if sisa > 0 {
		w.Header().Set("Retry-After", strconv.Itoa(int(sisa.Seconds())+1))
		fail(w, http.StatusTooManyRequests, "Terlalu banyak percobaan yang tidak cocok untuk nomor ini. Coba lagi dalam beberapa menit.")
		return true
	}
	return false
}

func (a *App) ppdbGagal(r *http.Request, nomor string) {
	if _, _, err := a.catatGagalLogin(r.Context(), "ppdb:"+nomor); err != nil {
		log.Printf("catat gagal ppdb: %v", err)
	}
}
