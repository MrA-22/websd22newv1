package main

import (
	"bytes"
	"context"
	"database/sql"
	"errors"
	"fmt"
	"io"
	"log"
	"net/http"
	"path/filepath"
	"strconv"
	"strings"
	"time"
)

// Ekstrakurikuler & Pusat Unduhan Dokumen Resmi Sekolah.

var kategoriEkskul = map[string]bool{
	"Kepanduan": true,
	"Olahraga":  true,
	"Seni":      true,
	"Akademik":  true,
	"Keagamaan": true,
	"Lainnya":   true,
}

var kategoriDokumen = map[string]bool{
	"Akademik":        true,
	"PPDB":            true,
	"Kesiswaan":       true,
	"Ekstrakurikuler": true,
	"Umum":            true,
}

var ekstensiDokumenAman = map[string]string{
	".pdf":  "application/pdf",
	".doc":  "application/msword",
	".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
	".xls":  "application/vnd.ms-excel",
	".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
	".ppt":  "application/vnd.ms-powerpoint",
	".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
	".jpg":  "image/jpeg",
	".jpeg": "image/jpeg",
	".png":  "image/png",
	".webp": "image/webp",
}

const maksDokumenUpload = 10 << 20 // 10 MB

func splitIsiDokumen(raw string) []string {
	if strings.TrimSpace(raw) == "" {
		return []string{}
	}
	lines := strings.Split(strings.ReplaceAll(raw, "\r\n", "\n"), "\n")
	out := make([]string, 0, len(lines))
	for _, l := range lines {
		l = strings.TrimSpace(l)
		if l != "" {
			out = append(out, l)
		}
	}
	return out
}

func formatUkuranBytes(n int) string {
	if n <= 0 {
		return "Dokumen Resmi"
	}
	if n < 1024 {
		return strconv.Itoa(n) + " B"
	}
	if n < 1024*1024 {
		return fmt.Sprintf("%d KB", (n+512)/1024)
	}
	return fmt.Sprintf("%.1f MB", float64(n)/(1024*1024))
}

func formatEkstensiDokumen(namaFile string) string {
	ext := strings.ToUpper(strings.TrimPrefix(filepath.Ext(namaFile), "."))
	if ext == "" {
		return "PDF"
	}
	return ext
}

// seedEkskulDokumen mengisi contoh awal hanya sekali apabila tabel masih kosong.
func (a *App) seedEkskulDokumen(ctx context.Context) {
	if res, err := a.db.ExecContext(ctx, `INSERT INTO pengaturan (kunci, nilai) VALUES ('seed_ekskul_v1', '1') ON CONFLICT DO NOTHING`); err == nil {
		if n, _ := res.RowsAffected(); n > 0 {
			var cnt int
			if err := a.db.QueryRowContext(ctx, `SELECT COUNT(*) FROM ekstrakurikuler`).Scan(&cnt); err == nil && cnt == 0 {
				seeds := []struct{ nama, kat, hari, jam, lok, pembina, desk string }{
					{"Pramuka", "Kepanduan", "Jumat", "14.30 – 16.30 WITA", "Lapangan Sekolah", "Pembina Pramuka", "Melatih kemandirian, kedisiplinan, kerja sama tim, dan kepemimpinan."},
					{"Futsal & Olahraga", "Olahraga", "Rabu & Sabtu", "15.00 – 17.00 WITA", "Lapangan Olahraga", "Guru PJOK", "Pembinaan kebugaran jasmani, sportivitas, dan persiapan turnamen antar sekolah."},
					{"Seni Tari & Paduan Suara", "Seni", "Kamis", "14.30 – 16.00 WITA", "Aula Sekolah", "Guru Seni Budaya", "Mengasah bakat seni suara, tari kreasi daerah, dan penampilan acara resmi sekolah."},
					{"Klub Sains & Matematika (OSN)", "Akademik", "Selasa", "14.00 – 15.30 WITA", "Perpustakaan", "Guru Pembimbing", "Pendalaman logika, eksperimen sains, dan persiapan olimpiade siswa."},
				}
				for _, s := range seeds {
					if _, err := a.db.ExecContext(ctx, `INSERT INTO ekstrakurikuler (nama, kategori, hari, jam, lokasi, pembina, deskripsi) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
						s.nama, s.kat, s.hari, s.jam, s.lok, s.pembina, s.desk); err != nil {
						log.Printf("seed ekskul: %v", err)
					}
				}
			}
		}
	}

	if res, err := a.db.ExecContext(ctx, `INSERT INTO pengaturan (kunci, nilai) VALUES ('seed_dokumen_v1', '1') ON CONFLICT DO NOTHING`); err == nil {
		if n, _ := res.RowsAffected(); n > 0 {
			var cnt int
			if err := a.db.QueryRowContext(ctx, `SELECT COUNT(*) FROM dokumen_unduhan`).Scan(&cnt); err == nil && cnt == 0 {
				seeds := []struct{ judul, kat, desk, isi string }{
					{
						"Kalender Pendidikan",
						"Akademik",
						"Jadwal hari efektif belajar, penilaian tengah/akhir semester, pembagian rapor, dan hari libur sekolah.",
						"1. Awal Semester Ganjil: Juli — Masa Pengenalan Lingkungan Sekolah (MPLS).\n2. Penilaian Tengah Semester (PTS) Ganjil: Pertengahan September.\n3. Penilaian Akhir Semester (PAS) Ganjil & Pembagian Rapor: Desember.\n4. Penilaian Akhir Tahun (PAT) & Kenaikan Kelas: Mei – Juni.",
					},
					{
						"Panduan & Persyaratan PPDB Online",
						"PPDB",
						"Alur pendaftaran peserta didik baru, daftar berkas persyaratan verifikasi, dan jadwal daftar ulang.",
						"1. Pendaftaran dilakukan secara online melalui menu PPDB pada website sekolah.\n2. Siapkan salinan Akta Kelahiran, Kartu Keluarga (KK), dan pas foto berwarna.\n3. Catat Nomor Pendaftaran untuk mengecek status seleksi secara berkala.",
					},
					{
						"Tata Tertib Peserta Didik",
						"Kesiswaan",
						"Aturan kehadiran, seragam sekolah, kedisiplinan belajar, dan etika pergaulan warga sekolah.",
						"1. Hadir di sekolah paling lambat 10 menit sebelum bel masuk berbunyi.\n2. Mengenakan seragam lengkap dan rapi sesuai jadwal.\n3. Menjaga kebersihan, ketertiban, serta merawat fasilitas sekolah.",
					},
				}
				for _, d := range seeds {
					if _, err := a.db.ExecContext(ctx, `INSERT INTO dokumen_unduhan (judul, kategori, deskripsi, isi) VALUES ($1,$2,$3,$4)`,
						d.judul, d.kat, d.desk, d.isi); err != nil {
						log.Printf("seed dokumen: %v", err)
					}
				}
			}
		}
	}
}

// ---------------- EKSTRAKURIKULER ----------------

type ekskulIn struct {
	Nama      string `json:"nama"`
	Kategori  string `json:"kategori"`
	Hari      string `json:"hari"`
	Jam       string `json:"jam"`
	Lokasi    string `json:"lokasi"`
	Pembina   string `json:"pembina"`
	Deskripsi string `json:"deskripsi"`
}

func validateEkskul(in *ekskulIn) *validator {
	v := newValidator()
	in.Nama = v.required("nama", "Nama ekstrakurikuler", stripTags(in.Nama))
	v.max("nama", "Nama ekstrakurikuler", in.Nama, 120)
	in.Kategori = strings.TrimSpace(in.Kategori)
	if in.Kategori == "" {
		in.Kategori = "Kepanduan"
	}
	if !kategoriEkskul[in.Kategori] {
		v.add("kategori", "Kategori ekstrakurikuler tidak valid.")
	}
	in.Hari = v.required("hari", "Hari latihan", stripTags(in.Hari))
	v.max("hari", "Hari latihan", in.Hari, 60)
	in.Jam = stripTags(in.Jam)
	v.max("jam", "Jam latihan", in.Jam, 60)
	in.Lokasi = stripTags(in.Lokasi)
	v.max("lokasi", "Lokasi", in.Lokasi, 100)
	in.Pembina = stripTags(in.Pembina)
	v.max("pembina", "Pembina", in.Pembina, 120)
	in.Deskripsi = stripTags(in.Deskripsi)
	v.max("deskripsi", "Deskripsi", in.Deskripsi, 1000)
	return v
}

func (a *App) ekskulList(w http.ResponseWriter, r *http.Request) {
	data, err := a.cache.Remember("ekskul", 5*time.Minute, func() (any, error) {
		rows, err := a.db.QueryContext(r.Context(), `SELECT id, nama, kategori, hari, COALESCE(jam,''), COALESCE(lokasi,''), COALESCE(pembina,''), COALESCE(deskripsi,'')
			FROM ekstrakurikuler ORDER BY id DESC`)
		if err != nil {
			return nil, err
		}
		defer rows.Close()
		out := []M{}
		for rows.Next() {
			var id int64
			var nama, kat, hari, jam, lok, pembina, desk string
			if err := rows.Scan(&id, &nama, &kat, &hari, &jam, &lok, &pembina, &desk); err != nil {
				return nil, err
			}
			out = append(out, M{
				"id":        id,
				"nama":      nama,
				"kategori":  kat,
				"hari":      hari,
				"jam":       jam,
				"lokasi":    lok,
				"pembina":   pembina,
				"deskripsi": desk,
			})
		}
		return out, rows.Err()
	})
	if err != nil {
		serverError(w, err)
		return
	}
	writeRaw(w, http.StatusOK, data)
}

func (a *App) ekskulStore(w http.ResponseWriter, r *http.Request) {
	var in ekskulIn
	if err := decodeJSON(r, &in); err != nil {
		fail(w, http.StatusBadRequest, "Permintaan tidak valid.")
		return
	}
	if v := validateEkskul(&in); v.bad() {
		v.respond(w)
		return
	}
	var id int64
	err := a.db.QueryRowContext(r.Context(), `INSERT INTO ekstrakurikuler (nama, kategori, hari, jam, lokasi, pembina, deskripsi)
		VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
		in.Nama, in.Kategori, in.Hari, nullIfEmpty(in.Jam), nullIfEmpty(in.Lokasi), nullIfEmpty(in.Pembina), nullIfEmpty(in.Deskripsi)).Scan(&id)
	if err != nil {
		serverError(w, err)
		return
	}
	a.cache.Flush("ekskul", "dashboard")
	a.catat(r, "tambah", "ekstrakurikuler", in.Nama)
	created(w, "Ekstrakurikuler berhasil ditambahkan", M{"data": M{"id": id}})
}

func (a *App) ekskulUpdate(w http.ResponseWriter, r *http.Request) {
	id, valid := pathID(r)
	if !valid {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	var in ekskulIn
	if err := decodeJSON(r, &in); err != nil {
		fail(w, http.StatusBadRequest, "Permintaan tidak valid.")
		return
	}
	if v := validateEkskul(&in); v.bad() {
		v.respond(w)
		return
	}
	res, err := a.db.ExecContext(r.Context(), `UPDATE ekstrakurikuler SET nama=$1, kategori=$2, hari=$3, jam=$4, lokasi=$5, pembina=$6, deskripsi=$7 WHERE id=$8`,
		in.Nama, in.Kategori, in.Hari, nullIfEmpty(in.Jam), nullIfEmpty(in.Lokasi), nullIfEmpty(in.Pembina), nullIfEmpty(in.Deskripsi), id)
	if err != nil {
		serverError(w, err)
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	a.cache.Flush("ekskul", "dashboard")
	a.catat(r, "ubah", "ekstrakurikuler", in.Nama)
	ok(w, "Ekstrakurikuler berhasil diperbarui", nil)
}

func (a *App) ekskulDelete(w http.ResponseWriter, r *http.Request) {
	id, valid := pathID(r)
	if !valid {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	var nama string
	err := a.db.QueryRowContext(r.Context(), `DELETE FROM ekstrakurikuler WHERE id = $1 RETURNING nama`, id).Scan(&nama)
	if errors.Is(err, sql.ErrNoRows) {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	if err != nil {
		serverError(w, err)
		return
	}
	a.cache.Flush("ekskul", "dashboard")
	a.catat(r, "hapus", "ekstrakurikuler", nama)
	ok(w, "Ekstrakurikuler berhasil dihapus", nil)
}

// ---------------- PUSAT UNDUHAN DOKUMEN ----------------

func readDokumenFile(r *http.Request) (data []byte, namaFile, mimeType string, uploaded bool, err error) {
	_, fh, ferr := r.FormFile("file")
	if ferr != nil {
		return nil, "", "", false, nil
	}
	f, err := fh.Open()
	if err != nil {
		return nil, "", "", false, err
	}
	defer f.Close()

	raw, err := io.ReadAll(io.LimitReader(f, maksDokumenUpload+1))
	if err != nil {
		return nil, "", "", false, err
	}
	if len(raw) == 0 {
		return nil, "", "", false, errors.New("File dokumen kosong.")
	}
	if len(raw) > maksDokumenUpload {
		return nil, "", "", false, errors.New("Ukuran file dokumen maksimal 10 MB.")
	}

	namaAsli := stripTags(filepath.Base(fh.Filename))
	ext := strings.ToLower(filepath.Ext(namaAsli))
	allowedMime, okExt := ekstensiDokumenAman[ext]
	if !okExt {
		return nil, "", "", false, errors.New("Format file harus PDF, Word (.doc/.docx), Excel (.xls/.xlsx), PowerPoint, atau gambar (JPG/PNG/WebP).")
	}
	if ext == ".pdf" && !bytes.HasPrefix(raw, []byte("%PDF-")) {
		return nil, "", "", false, errors.New("File PDF tidak valid.")
	}
	if rs := []rune(namaAsli); len(rs) > 140 {
		namaAsli = string(rs[:140])
	}
	return raw, namaAsli, allowedMime, true, nil
}

func (a *App) dokumenList(w http.ResponseWriter, r *http.Request) {
	data, err := a.cache.Remember("dokumen", 5*time.Minute, func() (any, error) {
		rows, err := a.db.QueryContext(r.Context(), `SELECT id, judul, kategori, COALESCE(deskripsi,''), COALESCE(isi,''),
			COALESCE(nama_file,''), ukuran, to_char(diperbarui,'YYYY-MM-DD')
			FROM dokumen_unduhan ORDER BY diperbarui DESC, id DESC`)
		if err != nil {
			return nil, err
		}
		defer rows.Close()
		out := []M{}
		for rows.Next() {
			var id int64
			var ukuran int
			var judul, kat, desk, isiRaw, namaFile, tgl string
			if err := rows.Scan(&id, &judul, &kat, &desk, &isiRaw, &namaFile, &ukuran, &tgl); err != nil {
				return nil, err
			}
			adaFile := namaFile != "" && ukuran > 0
			labelUkuran := "Dokumen Resmi"
			if adaFile {
				labelUkuran = formatUkuranBytes(ukuran)
			}
			out = append(out, M{
				"id":         strconv.FormatInt(id, 10),
				"judul":      judul,
				"kategori":   kat,
				"deskripsi":  desk,
				"isi_teks":   isiRaw,
				"isi":        splitIsiDokumen(isiRaw),
				"nama_file":  namaFile,
				"ada_file":   adaFile,
				"format":     formatEkstensiDokumen(namaFile),
				"ukuran":     labelUkuran,
				"diperbarui": tgl,
			})
		}
		return out, rows.Err()
	})
	if err != nil {
		serverError(w, err)
		return
	}
	writeRaw(w, http.StatusOK, data)
}

func (a *App) dokumenUnduh(w http.ResponseWriter, r *http.Request) {
	id, valid := pathID(r)
	if !valid {
		fail(w, http.StatusNotFound, "Dokumen tidak ditemukan")
		return
	}
	var data []byte
	var namaFile, mimeType string
	err := a.db.QueryRowContext(r.Context(), `SELECT data, COALESCE(nama_file,''), COALESCE(mime,'application/octet-stream')
		FROM dokumen_unduhan WHERE id = $1`, id).Scan(&data, &namaFile, &mimeType)
	if errors.Is(err, sql.ErrNoRows) || len(data) == 0 {
		fail(w, http.StatusNotFound, "File dokumen tidak ditemukan")
		return
	}
	if err != nil {
		serverError(w, err)
		return
	}
	if namaFile == "" {
		namaFile = "dokumen-" + strconv.FormatInt(id, 10) + ".pdf"
	}
	safeName := strings.ReplaceAll(filepath.Base(namaFile), `"`, "")
	h := w.Header()
	h.Set("Content-Type", mimeType)
	h.Set("X-Content-Type-Options", "nosniff")
	h.Set("Content-Disposition", `attachment; filename="`+safeName+`"`)
	h.Set("Cache-Control", "public, max-age=300")
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(data)
}

func (a *App) dokumenStore(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, 12<<20)
	if err := r.ParseMultipartForm(12 << 20); err != nil {
		fail(w, http.StatusBadRequest, "Form tidak valid atau file terlalu besar (maks 10 MB).")
		return
	}
	v := newValidator()
	judul := v.required("judul", "Judul dokumen", stripTags(r.FormValue("judul")))
	v.max("judul", "Judul dokumen", judul, 160)
	kat := strings.TrimSpace(r.FormValue("kategori"))
	if kat == "" {
		kat = "Akademik"
	}
	if !kategoriDokumen[kat] {
		v.add("kategori", "Kategori dokumen tidak valid.")
	}
	desk := stripTags(r.FormValue("deskripsi"))
	v.max("deskripsi", "Deskripsi", desk, 1000)
	isi := stripTags(r.FormValue("isi_teks"))
	v.max("isi_teks", "Isi dokumen", isi, 10000)

	fileData, namaFile, mimeType, uploaded, ferr := readDokumenFile(r)
	if ferr != nil {
		v.add("file", ferr.Error())
	}
	if !uploaded && isi == "" {
		v.add("isi_teks", "Isi ringkasan teks atau unggah file dokumen wajib diisi salah satunya.")
	}
	if v.bad() {
		v.respond(w)
		return
	}

	var id int64
	err := a.db.QueryRowContext(r.Context(), `INSERT INTO dokumen_unduhan (judul, kategori, deskripsi, isi, nama_file, mime, ukuran, data)
		VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
		judul, kat, nullIfEmpty(desk), nullIfEmpty(isi), nullIfEmpty(namaFile), nullIfEmpty(mimeType), len(fileData), fileData).Scan(&id)
	if err != nil {
		serverError(w, err)
		return
	}
	a.cache.Flush("dokumen", "dashboard")
	a.catat(r, "tambah", "dokumen unduhan", judul)
	created(w, "Dokumen berhasil ditambahkan", M{"data": M{"id": id}})
}

func (a *App) dokumenUpdate(w http.ResponseWriter, r *http.Request) {
	id, valid := pathID(r)
	if !valid {
		fail(w, http.StatusNotFound, "Dokumen tidak ditemukan")
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, 12<<20)
	if err := r.ParseMultipartForm(12 << 20); err != nil {
		fail(w, http.StatusBadRequest, "Form tidak valid atau file terlalu besar (maks 10 MB).")
		return
	}

	var oldData []byte
	var oldNama, oldMime string
	err := a.db.QueryRowContext(r.Context(), `SELECT data, COALESCE(nama_file,''), COALESCE(mime,'') FROM dokumen_unduhan WHERE id = $1`, id).
		Scan(&oldData, &oldNama, &oldMime)
	if errors.Is(err, sql.ErrNoRows) {
		fail(w, http.StatusNotFound, "Dokumen tidak ditemukan")
		return
	}
	if err != nil {
		serverError(w, err)
		return
	}

	v := newValidator()
	judul := v.required("judul", "Judul dokumen", stripTags(r.FormValue("judul")))
	v.max("judul", "Judul dokumen", judul, 160)
	kat := strings.TrimSpace(r.FormValue("kategori"))
	if kat == "" {
		kat = "Akademik"
	}
	if !kategoriDokumen[kat] {
		v.add("kategori", "Kategori dokumen tidak valid.")
	}
	desk := stripTags(r.FormValue("deskripsi"))
	v.max("deskripsi", "Deskripsi", desk, 1000)
	isi := stripTags(r.FormValue("isi_teks"))
	v.max("isi_teks", "Isi dokumen", isi, 10000)

	fileData, namaFile, mimeType, uploaded, ferr := readDokumenFile(r)
	if ferr != nil {
		v.add("file", ferr.Error())
	}
	hapusFile := r.FormValue("hapus_file") == "1"
	if !uploaded {
		if hapusFile {
			fileData, namaFile, mimeType = nil, "", ""
		} else {
			fileData, namaFile, mimeType = oldData, oldNama, oldMime
		}
	}
	if len(fileData) == 0 && isi == "" {
		v.add("isi_teks", "Isi ringkasan teks atau file dokumen wajib tersedia salah satunya.")
	}
	if v.bad() {
		v.respond(w)
		return
	}

	_, err = a.db.ExecContext(r.Context(), `UPDATE dokumen_unduhan SET judul=$1, kategori=$2, deskripsi=$3, isi=$4,
		nama_file=$5, mime=$6, ukuran=$7, data=$8, diperbarui=NOW() WHERE id=$9`,
		judul, kat, nullIfEmpty(desk), nullIfEmpty(isi), nullIfEmpty(namaFile), nullIfEmpty(mimeType), len(fileData), fileData, id)
	if err != nil {
		serverError(w, err)
		return
	}
	a.cache.Flush("dokumen", "dashboard")
	a.catat(r, "ubah", "dokumen unduhan", judul)
	ok(w, "Dokumen berhasil diperbarui", nil)
}

func (a *App) dokumenDelete(w http.ResponseWriter, r *http.Request) {
	id, valid := pathID(r)
	if !valid {
		fail(w, http.StatusNotFound, "Dokumen tidak ditemukan")
		return
	}
	var judul string
	err := a.db.QueryRowContext(r.Context(), `DELETE FROM dokumen_unduhan WHERE id = $1 RETURNING judul`, id).Scan(&judul)
	if errors.Is(err, sql.ErrNoRows) {
		fail(w, http.StatusNotFound, "Dokumen tidak ditemukan")
		return
	}
	if err != nil {
		serverError(w, err)
		return
	}
	a.cache.Flush("dokumen", "dashboard")
	a.catat(r, "hapus", "dokumen unduhan", judul)
	ok(w, "Dokumen berhasil dihapus", nil)
}
