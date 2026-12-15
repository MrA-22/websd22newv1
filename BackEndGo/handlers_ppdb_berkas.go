package main

import (
	"bytes"
	"database/sql"
	"errors"
	"image"
	"image/color"
	"image/draw"
	"image/jpeg"
	"io"
	"math"
	"mime/multipart"
	"net/http"
	"path/filepath"
	"strings"
	"time"

	xdraw "golang.org/x/image/draw"
)

// Berkas PPDB (akta, KK, pas foto, ijazah). Berkas memuat data pribadi, jadi TIDAK disimpan di folder /uploads
// yang bisa dibuka siapa saja, melainkan di tabel ppdb_berkas dan hanya dapat dibaca admin lewat API (dengan token).
//   Pendaftar: POST /api/ppdb/berkas  (nomor + tanggal lahir + jenis + file)
//   Admin    : GET /api/ppdb/{id}/berkas  dan  GET /api/ppdb/{id}/berkas/{jenis}

const (
	maksBerkasMentah = 6 << 20 // ukuran file unggahan (foto/scan)
	maksBerkasPDF    = 2 << 20
	maksPikselBerkas = 30_000_000
)

type berkasDef struct {
	Kode, Label string
	Wajib       bool
}

var daftarBerkas = []berkasDef{
	{"akta", "Akta Kelahiran", true},
	{"kk", "Kartu Keluarga", true},
	{"foto", "Pas Foto 3x4", true},
	{"ijazah", "Ijazah / Surat Keterangan Lulus", false},
}

func berkasValid(kode string) bool {
	for _, b := range daftarBerkas {
		if b.Kode == kode {
			return true
		}
	}
	return false
}

func daftarBerkasJSON() []M {
	out := make([]M, 0, len(daftarBerkas))
	for _, b := range daftarBerkas {
		out = append(out, M{"kode": b.Kode, "label": b.Label, "wajib": b.Wajib})
	}
	return out
}

// Batasi pemrosesan gambar serentak agar memori server tidak melonjak.
var berkasSem = make(chan struct{}, 3)

// kompresBerkas memeriksa isi file (bukan sekadar ekstensi). Gambar dikecilkan dan dikodekan ulang sebagai JPEG
// (membuang metadata/EXIF dan muatan tersembunyi); PDF disimpan apa adanya setelah dicek tanda "%PDF-" dan ukurannya.
func kompresBerkas(fh *multipart.FileHeader) ([]byte, string, error) {
	f, err := fh.Open()
	if err != nil {
		return nil, "", err
	}
	defer f.Close()

	raw, err := io.ReadAll(io.LimitReader(f, maksBerkasMentah+1))
	if err != nil {
		return nil, "", err
	}
	if len(raw) == 0 {
		return nil, "", errors.New("File kosong.")
	}
	if len(raw) > maksBerkasMentah {
		return nil, "", errors.New("Ukuran file maksimal 6 MB.")
	}

	if bytes.HasPrefix(raw, []byte("%PDF-")) {
		if len(raw) > maksBerkasPDF {
			return nil, "", errors.New("Ukuran PDF maksimal 2 MB.")
		}
		return raw, "application/pdf", nil
	}

	bad := errors.New("File harus berupa foto/scan (JPG, PNG, WebP) atau PDF.")
	cfg, _, err := image.DecodeConfig(bytes.NewReader(raw))
	if err != nil || cfg.Width <= 0 || cfg.Height <= 0 || cfg.Width*cfg.Height > maksPikselBerkas {
		return nil, "", bad
	}
	src, _, err := image.Decode(bytes.NewReader(raw))
	if err != nil {
		return nil, "", bad
	}

	const sisiMaks = 1600
	b := src.Bounds()
	scale := math.Min(1, float64(sisiMaks)/float64(max(b.Dx(), b.Dy())))
	nw := max(1, int(math.Round(float64(b.Dx())*scale)))
	nh := max(1, int(math.Round(float64(b.Dy())*scale)))
	dst := image.NewRGBA(image.Rect(0, 0, nw, nh))
	draw.Draw(dst, dst.Bounds(), image.NewUniform(color.White), image.Point{}, draw.Src)
	xdraw.CatmullRom.Scale(dst, dst.Bounds(), src, b, xdraw.Over, nil)

	var out bytes.Buffer
	if err := jpeg.Encode(&out, dst, &jpeg.Options{Quality: 78}); err != nil {
		return nil, "", err
	}
	return out.Bytes(), "image/jpeg", nil
}

// daftarBerkasPendaftar: metadata berkas yang sudah diunggah (tanpa isi file).
func (a *App) daftarBerkasPendaftar(r *http.Request, id int64) ([]M, error) {
	rows, err := a.db.QueryContext(r.Context(), `SELECT jenis, COALESCE(nama_asli,''), mime, ukuran, dibuat FROM ppdb_berkas WHERE id_pendaftar = $1 ORDER BY jenis`, id)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []M{}
	for rows.Next() {
		var jenis, nama, tipe string
		var ukuran int
		var dibuat time.Time
		if err := rows.Scan(&jenis, &nama, &tipe, &ukuran, &dibuat); err != nil {
			return nil, err
		}
		out = append(out, M{"jenis": jenis, "nama_asli": nama, "mime": tipe, "ukuran": ukuran, "dibuat": dibuat.Format(time.RFC3339)})
	}
	return out, rows.Err()
}

// POST /api/ppdb/berkas — publik (multipart: nomor, tgl_lahir, jenis, berkas).
func (a *App) ppdbBerkasUnggah(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, 7<<20)
	if err := r.ParseMultipartForm(7 << 20); err != nil {
		fail(w, http.StatusBadRequest, "Form tidak valid atau file terlalu besar (maks. 6 MB).")
		return
	}
	defer r.MultipartForm.RemoveAll()

	nomor := strings.ToUpper(strings.TrimSpace(r.FormValue("nomor")))
	tgl := strings.TrimSpace(r.FormValue("tgl_lahir"))
	jenis := strings.ToLower(strings.TrimSpace(r.FormValue("jenis")))
	if _, err := time.Parse("2006-01-02", tgl); err != nil || nomor == "" {
		fail(w, http.StatusUnprocessableEntity, "Nomor pendaftaran dan tanggal lahir wajib diisi.")
		return
	}
	if !berkasValid(jenis) {
		fail(w, http.StatusUnprocessableEntity, "Jenis berkas tidak valid.")
		return
	}
	files := r.MultipartForm.File["berkas"]
	if len(files) != 1 {
		fail(w, http.StatusUnprocessableEntity, "Pilih satu file.")
		return
	}
	if a.ppdbTerkunci(w, r, nomor) {
		return
	}

	var id int64
	var nama, status string
	err := a.db.QueryRowContext(r.Context(), `SELECT id, nama, status FROM ppdb_pendaftar WHERE nomor = $1 AND tgl_lahir = $2::date`, nomor, tgl).Scan(&id, &nama, &status)
	if errors.Is(err, sql.ErrNoRows) {
		a.ppdbGagal(r, nomor)
		fail(w, http.StatusNotFound, "Data tidak ditemukan. Periksa kembali nomor pendaftaran dan tanggal lahir.")
		return
	}
	if err != nil {
		serverError(w, err)
		return
	}
	if status == "ditolak" || status == "terdaftar" {
		fail(w, http.StatusForbidden, "Berkas tidak dapat diubah pada status pendaftaran ini.")
		return
	}

	select {
	case berkasSem <- struct{}{}:
		defer func() { <-berkasSem }()
	default:
		fail(w, http.StatusServiceUnavailable, "Server sedang sibuk. Coba lagi sebentar lagi.")
		return
	}
	data, tipe, err := kompresBerkas(files[0])
	if err != nil {
		fail(w, http.StatusUnprocessableEntity, err.Error())
		return
	}

	namaAsli := stripTags(filepath.Base(files[0].Filename))
	if rs := []rune(namaAsli); len(rs) > 100 {
		namaAsli = string(rs[:100])
	}
	if _, err := a.db.ExecContext(r.Context(), `INSERT INTO ppdb_berkas (id_pendaftar, jenis, nama_asli, mime, ukuran, data)
		VALUES ($1,$2,$3,$4,$5,$6)
		ON CONFLICT (id_pendaftar, jenis) DO UPDATE SET nama_asli = EXCLUDED.nama_asli, mime = EXCLUDED.mime,
			ukuran = EXCLUDED.ukuran, data = EXCLUDED.data, dibuat = NOW()`, id, jenis, namaAsli, tipe, len(data), data); err != nil {
		serverError(w, err)
		return
	}
	a.catatSebagai("publik", nama, r, "unggah", "berkas ppdb", nomor+" · "+jenis)

	daftar, err := a.daftarBerkasPendaftar(r, id)
	if err != nil {
		serverError(w, err)
		return
	}
	ok(w, "Berkas berhasil diunggah", M{"berkas": daftar})
}

// GET /api/ppdb/{id}/berkas — admin: daftar berkas satu pendaftar.
func (a *App) ppdbBerkasList(w http.ResponseWriter, r *http.Request) {
	id, valid := pathID(r)
	if !valid {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	daftar, err := a.daftarBerkasPendaftar(r, id)
	if err != nil {
		serverError(w, err)
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, http.StatusOK, M{"daftar_berkas": daftarBerkasJSON(), "berkas": daftar})
}

// GET /api/ppdb/{id}/berkas/{jenis} — admin: isi berkas. Pembukaan berkas dicatat di log aktivitas.
func (a *App) ppdbBerkasLihat(w http.ResponseWriter, r *http.Request) {
	id, valid := pathID(r)
	jenis := r.PathValue("jenis")
	if !valid || !berkasValid(jenis) {
		fail(w, http.StatusNotFound, "Berkas tidak ditemukan")
		return
	}
	var data []byte
	var tipe, nama, nomor string
	err := a.db.QueryRowContext(r.Context(), `SELECT b.data, b.mime, p.nama, p.nomor FROM ppdb_berkas b
		JOIN ppdb_pendaftar p ON p.id = b.id_pendaftar WHERE b.id_pendaftar = $1 AND b.jenis = $2`, id, jenis).Scan(&data, &tipe, &nama, &nomor)
	if errors.Is(err, sql.ErrNoRows) {
		fail(w, http.StatusNotFound, "Berkas belum diunggah")
		return
	}
	if err != nil {
		serverError(w, err)
		return
	}
	a.catat(r, "lihat", "berkas ppdb", nama+" · "+jenis)

	h := w.Header()
	h.Set("Content-Type", tipe)
	h.Set("X-Content-Type-Options", "nosniff")
	h.Set("Cache-Control", "private, no-store")
	if tipe == "application/pdf" {
		h.Set("Content-Disposition", `attachment; filename="`+jenis+"-"+nomor+`.pdf"`)
	}
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(data)
}
