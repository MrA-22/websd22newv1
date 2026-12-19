package main

import (
	"bytes"
	"database/sql"
	"errors"
	"io"
	"net/http"
	"path/filepath"
	"strconv"
	"strings"
	"time"
)

// Pengajuan izin / sakit online oleh orang tua (disimpan privat di database seperti berkas PPDB).
// Saat disetujui guru wali kelas / admin, status otomatis dicatat ke tabel absensi_harian.

const maksLampiranIzin = 4 << 20 // 4 MB

var ekstensiLampiranIzin = map[string]string{
	".pdf":  "application/pdf",
	".jpg":  "image/jpeg",
	".jpeg": "image/jpeg",
	".png":  "image/png",
	".webp": "image/webp",
}

func bacaLampiranIzin(r *http.Request) (data []byte, nama, mime string, ada bool, err error) {
	if r.MultipartForm == nil {
		return nil, "", "", false, nil
	}
	files := r.MultipartForm.File["lampiran"]
	if len(files) == 0 {
		return nil, "", "", false, nil
	}
	fh := files[0]
	f, err := fh.Open()
	if err != nil {
		return nil, "", "", false, err
	}
	defer f.Close()

	raw, err := io.ReadAll(io.LimitReader(f, maksLampiranIzin+1))
	if err != nil {
		return nil, "", "", false, err
	}
	if len(raw) == 0 {
		return nil, "", "", false, errors.New("File lampiran kosong.")
	}
	if len(raw) > maksLampiranIzin {
		return nil, "", "", false, errors.New("Ukuran lampiran maksimal 4 MB.")
	}
	namaAsli := stripTags(filepath.Base(fh.Filename))
	ext := strings.ToLower(filepath.Ext(namaAsli))
	allowed, ok := ekstensiLampiranIzin[ext]
	if !ok {
		return nil, "", "", false, errors.New("Lampiran harus berupa JPG, PNG, WebP, atau PDF.")
	}
	if ext == ".pdf" && !bytes.HasPrefix(raw, []byte("%PDF-")) {
		return nil, "", "", false, errors.New("File PDF tidak valid.")
	}
	if ext != ".pdf" {
		detected := http.DetectContentType(raw)
		if !strings.HasPrefix(detected, "image/") {
			return nil, "", "", false, errors.New("File gambar tidak valid.")
		}
	}
	if rs := []rune(namaAsli); len(rs) > 120 {
		namaAsli = string(rs[:120])
	}
	return raw, namaAsli, allowed, true, nil
}

// POST /api/izin-saya — orang tua mengajukan izin/sakit (mendukung multipart maupun JSON).
func (a *App) izinSayaStore(w http.ResponseWriter, r *http.Request) {
	c := claimsOf(r)
	var idKelas sql.NullInt64
	var namaSiswa string
	err := a.db.QueryRowContext(r.Context(), `SELECT nama_siswa, id_kelas FROM siswa WHERE id_siswa = $1`, c.ID).Scan(&namaSiswa, &idKelas)
	if errors.Is(err, sql.ErrNoRows) {
		fail(w, http.StatusNotFound, "Data siswa tidak ditemukan.")
		return
	}
	if err != nil {
		serverError(w, err)
		return
	}

	var jenis, tglMulai, tglSelesai, alasan string
	var lampData []byte
	var lampNama, lampMime string

	ct := r.Header.Get("Content-Type")
	if strings.Contains(ct, "multipart/form-data") {
		r.Body = http.MaxBytesReader(w, r.Body, 6<<20)
		if err := r.ParseMultipartForm(6 << 20); err != nil {
			fail(w, http.StatusBadRequest, "Form tidak valid atau file terlalu besar (maks 4 MB).")
			return
		}
		jenis = strings.ToLower(strings.TrimSpace(r.FormValue("jenis")))
		tglMulai = strings.TrimSpace(r.FormValue("tanggal_mulai"))
		tglSelesai = strings.TrimSpace(r.FormValue("tanggal_selesai"))
		alasan = stripTags(r.FormValue("alasan"))

		d, n, m, ada, ferr := bacaLampiranIzin(r)
		if ferr != nil {
			fail(w, http.StatusUnprocessableEntity, ferr.Error())
			return
		}
		if ada {
			lampData, lampNama, lampMime = d, n, m
		}
	} else {
		var in struct {
			Jenis          string `json:"jenis"`
			TanggalMulai   string `json:"tanggal_mulai"`
			TanggalSelesai string `json:"tanggal_selesai"`
			Alasan         string `json:"alasan"`
		}
		if err := decodeJSON(r, &in); err != nil {
			fail(w, http.StatusBadRequest, "Permintaan tidak valid.")
			return
		}
		jenis = strings.ToLower(strings.TrimSpace(in.Jenis))
		tglMulai = strings.TrimSpace(in.TanggalMulai)
		tglSelesai = strings.TrimSpace(in.TanggalSelesai)
		alasan = stripTags(in.Alasan)
	}

	v := newValidator()
	if jenis != "izin" && jenis != "sakit" {
		v.add("jenis", "Pilih jenis pengajuan: izin atau sakit.")
	}
	v.required("tanggal_mulai", "Tanggal mulai", tglMulai)
	v.date("tanggal_mulai", "Tanggal mulai", tglMulai)
	if tglSelesai == "" {
		tglSelesai = tglMulai
	}
	v.date("tanggal_selesai", "Tanggal selesai", tglSelesai)
	v.required("alasan", "Alasan", alasan)
	v.max("alasan", "Alasan", alasan, 600)

	if !v.bad() {
		t1, _ := time.Parse("2006-01-02", tglMulai)
		t2, _ := time.Parse("2006-01-02", tglSelesai)
		if t2.Before(t1) {
			v.add("tanggal_selesai", "Tanggal selesai tidak boleh sebelum tanggal mulai.")
		} else if t2.Sub(t1) > 14*24*time.Hour {
			v.add("tanggal_selesai", "Rentang pengajuan maksimal 14 hari.")
		}
	}
	if v.bad() {
		v.respond(w)
		return
	}

	var id int64
	err = a.db.QueryRowContext(r.Context(), `INSERT INTO pengajuan_izin
		(id_siswa, id_kelas, jenis, tanggal_mulai, tanggal_selesai, alasan, lampiran_nama, lampiran_mime, lampiran_ukuran, lampiran_data)
		VALUES ($1,$2,$3,$4::date,$5::date,$6,$7,$8,$9,$10) RETURNING id`,
		c.ID, idKelas, jenis, tglMulai, tglSelesai, alasan, nullIfEmpty(lampNama), nullIfEmpty(lampMime), len(lampData), lampData).Scan(&id)
	if err != nil {
		serverError(w, err)
		return
	}
	a.catat(r, "ajukan", "izin siswa", namaSiswa+" · "+jenis+" ("+tglMulai+")")
	created(w, "Pengajuan "+jenis+" berhasil dikirim", M{"data": M{"id": id}})
}

// GET /api/izin-saya — riwayat pengajuan milik siswa yang sedang login.
func (a *App) izinSayaList(w http.ResponseWriter, r *http.Request) {
	c := claimsOf(r)
	rows, err := a.db.QueryContext(r.Context(), `SELECT id, jenis, to_char(tanggal_mulai,'YYYY-MM-DD'), to_char(tanggal_selesai,'YYYY-MM-DD'),
		alasan, COALESCE(lampiran_nama,''), lampiran_ukuran, status, COALESCE(catatan_verifikasi,''), COALESCE(diverifikasi_oleh,''),
		to_char(dibuat AT TIME ZONE 'Asia/Makassar','YYYY-MM-DD HH24:MI')
		FROM pengajuan_izin WHERE id_siswa = $1 ORDER BY id DESC LIMIT 50`, c.ID)
	if err != nil {
		serverError(w, err)
		return
	}
	defer rows.Close()

	out := []M{}
	for rows.Next() {
		var id int64
		var ukuran int
		var jenis, tm, ts, alasan, ln, st, cat, oleh, dibuat string
		if err := rows.Scan(&id, &jenis, &tm, &ts, &alasan, &ln, &ukuran, &st, &cat, &oleh, &dibuat); err != nil {
			serverError(w, err)
			return
		}
		out = append(out, M{
			"id": id, "jenis": jenis, "tanggal_mulai": tm, "tanggal_selesai": ts,
			"alasan": alasan, "ada_lampiran": ukuran > 0, "lampiran_nama": ln,
			"status": st, "catatan_verifikasi": cat, "diverifikasi_oleh": oleh, "dibuat": dibuat,
		})
	}
	if err := rows.Err(); err != nil {
		serverError(w, err)
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, http.StatusOK, out)
}

// GET /api/izin — admin melihat semua; guru hanya kelas yang ia ajar/wali.
func (a *App) izinList(w http.ResponseWriter, r *http.Request) {
	c := claimsOf(r)
	q := `SELECT p.id, p.id_siswa, s.nama_siswa, COALESCE(s.nisn::text,''), COALESCE(s.nohp_ortu,''),
		COALESCE(p.id_kelas,0), COALESCE(k.nama_kelas,''), p.jenis,
		to_char(p.tanggal_mulai,'YYYY-MM-DD'), to_char(p.tanggal_selesai,'YYYY-MM-DD'),
		p.alasan, COALESCE(p.lampiran_nama,''), p.lampiran_ukuran, p.status,
		COALESCE(p.catatan_verifikasi,''), COALESCE(p.diverifikasi_oleh,''),
		to_char(p.dibuat AT TIME ZONE 'Asia/Makassar','YYYY-MM-DD HH24:MI')
		FROM pengajuan_izin p
		JOIN siswa s ON s.id_siswa = p.id_siswa
		LEFT JOIN kelas k ON k.id_kelas = p.id_kelas`

	var args []any
	where := []string{}
	if c.Role == "guru" {
		ids, err := a.kelasDiajarIDs(r, c)
		if err != nil {
			serverError(w, err)
			return
		}
		cond, a2 := inClause("p.id_kelas", len(args)+1, ids)
		where = append(where, cond)
		args = append(args, a2...)
	}
	if kid := queryInt(r, "kelas_id"); kid > 0 {
		args = append(args, kid)
		where = append(where, "p.id_kelas = $"+strconv.Itoa(len(args)))
	}
	if st := strings.ToLower(strings.TrimSpace(r.URL.Query().Get("status"))); st == "menunggu" || st == "disetujui" || st == "ditolak" {
		args = append(args, st)
		where = append(where, "p.status = $"+strconv.Itoa(len(args)))
	}
	if len(where) > 0 {
		q += " WHERE " + strings.Join(where, " AND ")
	}
	q += " ORDER BY CASE WHEN p.status = 'menunggu' THEN 0 ELSE 1 END, p.id DESC LIMIT 150"

	rows, err := a.db.QueryContext(r.Context(), q, args...)
	if err != nil {
		serverError(w, err)
		return
	}
	defer rows.Close()

	out := []M{}
	for rows.Next() {
		var id, idSiswa, idKelas int64
		var ukuran int
		var nama, nisn, hp, nk, jenis, tm, ts, alasan, ln, st, cat, oleh, dibuat string
		if err := rows.Scan(&id, &idSiswa, &nama, &nisn, &hp, &idKelas, &nk, &jenis, &tm, &ts, &alasan, &ln, &ukuran, &st, &cat, &oleh, &dibuat); err != nil {
			serverError(w, err)
			return
		}
		out = append(out, M{
			"id": id, "id_siswa": idSiswa, "nama_siswa": nama, "nisn": nisn, "nohp_ortu": hp,
			"id_kelas": idKelas, "nama_kelas": nk, "jenis": jenis,
			"tanggal_mulai": tm, "tanggal_selesai": ts, "alasan": alasan,
			"ada_lampiran": ukuran > 0, "lampiran_nama": ln, "status": st,
			"catatan_verifikasi": cat, "diverifikasi_oleh": oleh, "dibuat": dibuat,
		})
	}
	if err := rows.Err(); err != nil {
		serverError(w, err)
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, http.StatusOK, out)
}

// PUT /api/izin/{id} — verifikasi (setujui / tolak). Jika disetujui, otomatis mencatat ke absensi_harian.
func (a *App) izinVerifikasi(w http.ResponseWriter, r *http.Request) {
	id, valid := pathID(r)
	if !valid {
		fail(w, http.StatusNotFound, "Pengajuan tidak ditemukan.")
		return
	}
	var in struct {
		Status  string `json:"status"`
		Catatan string `json:"catatan"`
	}
	if err := decodeJSON(r, &in); err != nil {
		fail(w, http.StatusBadRequest, "Permintaan tidak valid.")
		return
	}
	st := strings.ToLower(strings.TrimSpace(in.Status))
	if st != "disetujui" && st != "ditolak" {
		fail(w, http.StatusUnprocessableEntity, "Status harus disetujui atau ditolak.")
		return
	}
	cat := stripTags(in.Catatan)
	if len([]rune(cat)) > 400 {
		fail(w, http.StatusUnprocessableEntity, "Catatan maksimal 400 karakter.")
		return
	}

	var idSiswa int64
	var idKelas sql.NullInt64
	var jenis, tm, ts, alasan, namaSiswa string
	err := a.db.QueryRowContext(r.Context(), `SELECT p.id_siswa, COALESCE(p.id_kelas, s.id_kelas), p.jenis,
		to_char(p.tanggal_mulai,'YYYY-MM-DD'), to_char(p.tanggal_selesai,'YYYY-MM-DD'), p.alasan, s.nama_siswa
		FROM pengajuan_izin p JOIN siswa s ON s.id_siswa = p.id_siswa WHERE p.id = $1`, id).
		Scan(&idSiswa, &idKelas, &jenis, &tm, &ts, &alasan, &namaSiswa)
	if errors.Is(err, sql.ErrNoRows) {
		fail(w, http.StatusNotFound, "Pengajuan tidak ditemukan.")
		return
	}
	if err != nil {
		serverError(w, err)
		return
	}

	if idKelas.Valid {
		allowed, err := a.bolehKelas(r, idKelas.Int64)
		if err != nil {
			serverError(w, err)
			return
		}
		if !allowed {
			fail(w, http.StatusForbidden, "Anda hanya dapat memverifikasi izin kelas yang Anda ajar.")
			return
		}
	}

	oleh := ""
	if c := claimsOf(r); c != nil {
		oleh = c.Name
	}

	tx, err := a.db.BeginTx(r.Context(), nil)
	if err != nil {
		serverError(w, err)
		return
	}
	defer tx.Rollback()

	catNull := sql.NullString{String: cat, Valid: cat != ""}
	olehNull := sql.NullString{String: oleh, Valid: oleh != ""}
	if _, err := tx.ExecContext(r.Context(), `UPDATE pengajuan_izin SET status=$1, catatan_verifikasi=$2, diverifikasi_oleh=$3, diperbarui=NOW() WHERE id=$4`,
		st, catNull, olehNull, id); err != nil {
		serverError(w, err)
		return
	}

	if st == "disetujui" && idKelas.Valid {
		t1, err1 := time.Parse("2006-01-02", tm)
		t2, err2 := time.Parse("2006-01-02", ts)
		if err1 != nil || err2 != nil || t2.Before(t1) {
			fail(w, http.StatusUnprocessableEntity, "Rentang tanggal pengajuan tidak valid.")
			return
		}
		if t2.Sub(t1) > 14*24*time.Hour {
			t2 = t1.AddDate(0, 0, 14)
		}
		ket := alasan
		if rs := []rune(ket); len(rs) > 190 {
			ket = string(rs[:190])
		}
		ketNull := sql.NullString{String: ket, Valid: ket != ""}
		for cur := t1; !cur.After(t2); cur = cur.AddDate(0, 0, 1) {
			tglStr := cur.Format("2006-01-02")
			var existID int64
			qerr := tx.QueryRowContext(r.Context(), `SELECT id FROM absensi_harian WHERE id_siswa=$1 AND tanggal=$2::date LIMIT 1`,
				idSiswa, tglStr).Scan(&existID)
			if qerr != nil && !errors.Is(qerr, sql.ErrNoRows) {
				serverError(w, qerr)
				return
			}
			if existID > 0 {
				if _, err := tx.ExecContext(r.Context(), `UPDATE absensi_harian SET id_kelas=$1, status=$2, keterangan=$3, dicatat_oleh=$4 WHERE id=$5`,
					idKelas.Int64, jenis, ketNull, olehNull, existID); err != nil {
					serverError(w, err)
					return
				}
			} else {
				if _, err := tx.ExecContext(r.Context(), `INSERT INTO absensi_harian (id_siswa, id_kelas, tanggal, status, keterangan, dicatat_oleh)
					VALUES ($1,$2,$3::date,$4,$5,$6)`,
					idSiswa, idKelas.Int64, tglStr, jenis, ketNull, olehNull); err != nil {
					serverError(w, err)
					return
				}
			}
		}
	}

	if err := tx.Commit(); err != nil {
		serverError(w, err)
		return
	}
	a.catat(r, "verifikasi", "izin siswa", namaSiswa+" · "+st)
	msg := "Pengajuan ditolak"
	if st == "disetujui" {
		msg = "Pengajuan disetujui & otomatis tercatat di absensi"
	}
	ok(w, msg, nil)
}

// GET /api/izin/{id}/lampiran — hanya admin, guru kelas terkait, atau pemilik siswa.
func (a *App) izinLampiran(w http.ResponseWriter, r *http.Request) {
	id, valid := pathID(r)
	if !valid {
		fail(w, http.StatusNotFound, "Lampiran tidak ditemukan.")
		return
	}
	var idSiswa int64
	var idKelas sql.NullInt64
	var data []byte
	var nama, mime string
	err := a.db.QueryRowContext(r.Context(), `SELECT id_siswa, id_kelas, lampiran_data, COALESCE(lampiran_nama,''), COALESCE(lampiran_mime,'application/octet-stream')
		FROM pengajuan_izin WHERE id = $1`, id).Scan(&idSiswa, &idKelas, &data, &nama, &mime)
	if errors.Is(err, sql.ErrNoRows) || len(data) == 0 {
		fail(w, http.StatusNotFound, "Lampiran tidak ditemukan.")
		return
	}
	if err != nil {
		serverError(w, err)
		return
	}

	c := claimsOf(r)
	if c.Role == "siswa" && c.ID != idSiswa {
		fail(w, http.StatusForbidden, "Tidak diizinkan mengakses lampiran ini.")
		return
	}
	if c.Role == "guru" && idKelas.Valid {
		allowed, err := a.bolehKelas(r, idKelas.Int64)
		if err != nil {
			serverError(w, err)
			return
		}
		if !allowed {
			fail(w, http.StatusForbidden, "Tidak diizinkan mengakses lampiran ini.")
			return
		}
	}

	safeName := strings.ReplaceAll(filepath.Base(nama), `"`, "")
	if safeName == "" {
		safeName = "lampiran-izin-" + strconv.FormatInt(id, 10)
	}
	h := w.Header()
	h.Set("Content-Type", mime)
	h.Set("X-Content-Type-Options", "nosniff")
	h.Set("Cache-Control", "private, no-store")
	if mime == "application/pdf" {
		h.Set("Content-Disposition", `attachment; filename="`+safeName+`"`)
	}
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(data)
}

// GET /api/riwayat-nilai-saya — grafik perkembangan rata-rata & arsip rapor semester siswa.
func (a *App) riwayatNilaiSaya(w http.ResponseWriter, r *http.Request) {
	c := claimsOf(r)
	rows, err := a.db.QueryContext(r.Context(), `SELECT COALESCE(tahun_ajaran,''), COALESCE(semester,''), COALESCE(nama_kelas,''), COALESCE(mapel,''), nilai
		FROM arsip_nilai WHERE id_siswa = $1 ORDER BY tahun_ajaran, semester, mapel`, c.ID)
	if err != nil {
		serverError(w, err)
		return
	}
	defer rows.Close()

	type mapelNilai struct {
		Mapel string `json:"mata_pelajaran"`
		Nilai int    `json:"nilai"`
	}
	type grupArsip struct {
		Key         string       `json:"key"`
		Label       string       `json:"label"`
		TahunAjaran string       `json:"tahun_ajaran"`
		Semester    string       `json:"semester"`
		NamaKelas   string       `json:"nama_kelas"`
		Aktif       bool         `json:"aktif"`
		Mapel       []mapelNilai `json:"mapel"`
		sum         int
	}

	order := []string{}
	byKey := map[string]*grupArsip{}
	for rows.Next() {
		var ta, sm, nk, mp string
		var nl int
		if err := rows.Scan(&ta, &sm, &nk, &mp, &nl); err != nil {
			serverError(w, err)
			return
		}
		key := ta + "|" + sm
		g, ok := byKey[key]
		if !ok {
			label := strings.TrimSpace(ta + " " + strings.Replace(sm, "Semester ", "Smt ", 1))
			if label == "" {
				label = "Arsip"
			}
			g = &grupArsip{Key: key, Label: label, TahunAjaran: ta, Semester: sm, NamaKelas: nk, Mapel: []mapelNilai{}}
			byKey[key] = g
			order = append(order, key)
		}
		g.Mapel = append(g.Mapel, mapelNilai{Mapel: mp, Nilai: nl})
		g.sum += nl
	}
	if err := rows.Err(); err != nil {
		serverError(w, err)
		return
	}

	// Tambahkan semester aktif saat ini dari rekap_nilai agar grafik tersambung hingga sekarang.
	taAktif, smAktif, _ := a.periodeAktif(r.Context())
	var kelasAktif string
	_ = a.db.QueryRowContext(r.Context(), `SELECT COALESCE(k.nama_kelas,'') FROM siswa s LEFT JOIN kelas k ON k.id_kelas = s.id_kelas WHERE s.id_siswa = $1`, c.ID).Scan(&kelasAktif)
	crows, err := a.db.QueryContext(r.Context(), `SELECT m.mapel, n.nilai FROM rekap_nilai n JOIN mapel m ON m.id_mapel = n.id_mapel WHERE n.id_siswa = $1 ORDER BY m.mapel`, c.ID)
	if err == nil {
		curKey := taAktif + "|" + smAktif + "|aktif"
		cur := &grupArsip{
			Key:         curKey,
			Label:       strings.TrimSpace(taAktif + " " + strings.Replace(smAktif, "Semester ", "Smt ", 1)),
			TahunAjaran: taAktif,
			Semester:    smAktif,
			NamaKelas:   kelasAktif,
			Aktif:       true,
			Mapel:       []mapelNilai{},
		}
		if cur.Label == "" {
			cur.Label = "Semester Ini"
		}
		for crows.Next() {
			var mp string
			var nl int
			if crows.Scan(&mp, &nl) == nil {
				cur.Mapel = append(cur.Mapel, mapelNilai{Mapel: mp, Nilai: nl})
				cur.sum += nl
			}
		}
		crows.Close()
		if len(cur.Mapel) > 0 {
			byKey[curKey] = cur
			order = append(order, curKey)
		}
	}

	seri := []M{}
	detail := []M{}
	for _, k := range order {
		g := byKey[k]
		avg := 0.0
		if len(g.Mapel) > 0 {
			avg = float64(int(float64(g.sum)/float64(len(g.Mapel))*10+0.5)) / 10
		}
		seri = append(seri, M{
			"key": g.Key, "label": g.Label, "tahun_ajaran": g.TahunAjaran,
			"semester": g.Semester, "nama_kelas": g.NamaKelas, "rata_rata": avg,
			"jumlah_mapel": len(g.Mapel), "aktif": g.Aktif,
		})
		detail = append(detail, M{
			"key": g.Key, "label": g.Label, "tahun_ajaran": g.TahunAjaran,
			"semester": g.Semester, "nama_kelas": g.NamaKelas, "rata_rata": avg,
			"aktif": g.Aktif, "nilai": g.Mapel,
		})
	}
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, http.StatusOK, M{"seri": seri, "detail": detail})
}

// GET /api/guru/ringkasan — ringkasan kelas wali, siswa, dan izin menunggu untuk Dashboard Guru.
func (a *App) guruRingkasan(w http.ResponseWriter, r *http.Request) {
	c := claimsOf(r)
	ids, err := a.kelasDiajarIDs(r, c)
	if err != nil {
		serverError(w, err)
		return
	}
	waliIDs, err := a.waliKelasIDs(r, c)
	if err != nil {
		serverError(w, err)
		return
	}

	totalSiswa := 0
	izinMenunggu := 0
	if c.Role == "admin" {
		_ = a.db.QueryRowContext(r.Context(), `SELECT COUNT(*) FROM siswa`).Scan(&totalSiswa)
		_ = a.db.QueryRowContext(r.Context(), `SELECT COUNT(*) FROM pengajuan_izin WHERE status = 'menunggu'`).Scan(&izinMenunggu)
	} else if len(ids) > 0 {
		cond, args := inClause("id_kelas", 1, ids)
		_ = a.db.QueryRowContext(r.Context(), `SELECT COUNT(*) FROM siswa WHERE `+cond, args...).Scan(&totalSiswa)
		_ = a.db.QueryRowContext(r.Context(), `SELECT COUNT(*) FROM pengajuan_izin WHERE status = 'menunggu' AND `+cond, args...).Scan(&izinMenunggu)
	}

	var kelasWali M
	siswaWali := []M{}
	targetKelas := int64(0)
	if len(waliIDs) > 0 {
		targetKelas = waliIDs[0]
	} else if len(ids) > 0 {
		targetKelas = ids[0]
	}
	if targetKelas > 0 {
		var nk, wk string
		if err := a.db.QueryRowContext(r.Context(), `SELECT nama_kelas, COALESCE(wali_kelas,'') FROM kelas WHERE id_kelas = $1`, targetKelas).Scan(&nk, &wk); err == nil {
			kelasWali = M{"id_kelas": targetKelas, "nama_kelas": nk, "wali_kelas": wk, "is_wali": containsID(waliIDs, targetKelas)}
		}
		rows, err := a.db.QueryContext(r.Context(), `SELECT id_siswa, nama_siswa, COALESCE(nisn::text,''), COALESCE(nohp_ortu,''), COALESCE(foto_siswa,'')
			FROM siswa WHERE id_kelas = $1 ORDER BY nama_siswa LIMIT 40`, targetKelas)
		if err == nil {
			defer rows.Close()
			for rows.Next() {
				var sid int64
				var nama, nisn, hp, foto string
				if rows.Scan(&sid, &nama, &nisn, &hp, &foto) == nil {
					siswaWali = append(siswaWali, M{
						"id_siswa": sid, "nama_siswa": nama, "nisn": nisn,
						"nohp_ortu": hp, "foto_url": a.mediaURL(folderSiswa, foto),
					})
				}
			}
		}
	}

	writeJSON(w, http.StatusOK, M{
		"jumlah_kelas":  len(ids),
		"total_siswa":   totalSiswa,
		"izin_menunggu": izinMenunggu,
		"kelas_wali":    kelasWali,
		"siswa_wali":    siswaWali,
	})
}
