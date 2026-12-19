package main

import (
	"strconv"
	"database/sql"
	"errors"
	"net/http"
	"strings"
	"sync"
	"time"
)

const (
	folderArtikel = "Foto_Artikel"
	folderLatar   = "latar"
	folderLogo    = "logo"
)

// ---------------- beranda ----------------

type artikelCard struct {
	ID        int64  `json:"id_artikel"`
	Judul     string `json:"judul"`
	Penulis   string `json:"penulis"`
	Tanggal   string `json:"tanggal_upload"`
	Ringkasan string `json:"ringkasan"`
	FotoURL   string `json:"foto_url"`
}

func (a *App) artikelCards(r *http.Request, limit string) ([]artikelCard, error) {
	rows, err := a.db.QueryContext(r.Context(), `SELECT id_artikel, COALESCE(judul,''), COALESCE(penulis,''), COALESCE(tanggal_upload::text,''),
		COALESCE(foto_artikel,''), COALESCE(SUBSTR(isi,1,260),'') FROM artikel
		ORDER BY tanggal_upload DESC NULLS LAST, id_artikel DESC `+limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	list := []artikelCard{}
	for rows.Next() {
		var c artikelCard
		var foto, ringkas string
		if err := rows.Scan(&c.ID, &c.Judul, &c.Penulis, &c.Tanggal, &foto, &ringkas); err != nil {
			return nil, err
		}
		c.Ringkasan = truncateRunes(stripTags(ringkas), 160)
		c.FotoURL = a.mediaURL(folderArtikel, foto)
		list = append(list, c)
	}
	return list, rows.Err()
}

// GET /api/beranda — seluruh data beranda dalam 1 request; query dijalankan paralel & di-cache 5 menit.
func (a *App) beranda(w http.ResponseWriter, r *http.Request) {
	data, err := a.cache.Remember("beranda", 5*time.Minute, func() (any, error) {
		var (
			identitas M
			latar     []M
			guru      []guruPublic
			artikel   []artikelCard
			stats     M
			perKelas  []M
			wg        sync.WaitGroup
			mu        sync.Mutex
			firstErr  error
		)
		run := func(fn func() error) {
			wg.Add(1)
			go func() {
				defer wg.Done()
				if err := fn(); err != nil {
					mu.Lock()
					if firstErr == nil {
						firstErr = err
					}
					mu.Unlock()
				}
			}()
		}
		ctx := r.Context()

		run(func() error {
			var n, al, em, hp, kp, ta, sm string
			err := a.db.QueryRowContext(ctx, `SELECT COALESCE(nama_sekolah,''), COALESCE(alamat_sekolah,''), COALESCE(email,''), COALESCE(noponsel,''),
				COALESCE(namakp_sekolah,''), COALESCE(tahun_ajaran,''), COALESCE(semester,'') FROM identitas_sekolah ORDER BY id LIMIT 1`).
				Scan(&n, &al, &em, &hp, &kp, &ta, &sm)
			if errors.Is(err, sql.ErrNoRows) {
				return nil
			}
			extra, _ := a.ambilPengaturan(ctx, "identitas_jam", "identitas_instagram", "identitas_youtube", "identitas_facebook", "identitas_tiktok", "identitas_logo")
			identitas = M{
				"nama_sekolah": n, "alamat_sekolah": al, "email": em, "noponsel": hp,
				"namakp_sekolah": kp, "tahun_ajaran": ta, "semester": sm,
				"jam_operasional": extra["identitas_jam"],
				"instagram":       extra["identitas_instagram"],
				"youtube":         extra["identitas_youtube"],
				"facebook":        extra["identitas_facebook"],
				"tiktok":          extra["identitas_tiktok"],
				"logo_url":        a.mediaURL(folderLogo, extra["identitas_logo"]),
			}
			return err
		})

		run(func() error {
			rows, err := a.db.QueryContext(ctx, `SELECT id, COALESCE(gambar,'') FROM latar_sekolah ORDER BY id`)
			if err != nil {
				return err
			}
			defer rows.Close()
			latar = []M{}
			for rows.Next() {
				var id int64
				var g string
				if err := rows.Scan(&id, &g); err != nil {
					return err
				}
				if u := a.mediaURL(folderLatar, g); u != "" {
					latar = append(latar, M{"id": id, "url": u})
				}
			}
			return rows.Err()
		})

		run(func() error {
			rows, err := a.db.QueryContext(ctx, `SELECT id_guru, nama_guru, COALESCE(mengajar,''), COALESCE(foto_guru,''), COALESCE(jabatan,'') FROM guru
				ORDER BY CASE WHEN jabatan = 'Kepala Sekolah' THEN 0 ELSE 1 END, nama_guru`)
			if err != nil {
				return err
			}
			defer rows.Close()
			guru = []guruPublic{}
			for rows.Next() {
				var g guruPublic
				if err := rows.Scan(&g.IDGuru, &g.NamaGuru, &g.Mengajar, &g.FotoGuru, &g.Jabatan); err != nil {
					return err
				}
				g.FotoURL = a.mediaURL(folderGuru, g.FotoGuru)
				guru = append(guru, g)
			}
			return rows.Err()
		})

		run(func() (err error) { artikel, err = a.artikelCards(r, "LIMIT 12"); return })

		run(func() error {
			var s, g, k, m int
			if err := a.db.QueryRowContext(ctx, `SELECT (SELECT COUNT(*) FROM siswa), (SELECT COUNT(*) FROM guru),
				(SELECT COUNT(*) FROM kelas), (SELECT COUNT(*) FROM mapel)`).Scan(&s, &g, &k, &m); err != nil {
				return err
			}
			stats = M{"siswa": s, "guru": g, "kelas": k, "mapel": m}
			return nil
		})

		run(func() (err error) { perKelas, err = a.siswaPerKelas(r); return })

		wg.Wait()
		if firstErr != nil {
			return nil, firstErr
		}
		return M{"identitas": identitas, "latar": latar, "guru": guru, "artikel": artikel, "stats": stats, "siswa_per_kelas": perKelas}, nil
	})
	if err != nil {
		serverError(w, err)
		return
	}
	writeRaw(w, http.StatusOK, data)
}

func (a *App) siswaPerKelas(r *http.Request) ([]M, error) {
	rows, err := a.db.QueryContext(r.Context(), `SELECT k.nama_kelas, COUNT(s.id_siswa) FROM kelas k
		LEFT JOIN siswa s ON s.id_kelas = k.id_kelas GROUP BY k.id_kelas, k.nama_kelas ORDER BY k.nama_kelas`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []M{}
	for rows.Next() {
		var n string
		var t int
		if err := rows.Scan(&n, &t); err != nil {
			return nil, err
		}
		out = append(out, M{"kelas": n, "total": t})
	}
	return out, rows.Err()
}

// ---------------- identitas ----------------

func (a *App) identitasGet(w http.ResponseWriter, r *http.Request) {
	data, err := a.cache.Remember("identitas", 10*time.Minute, func() (any, error) {
		var id int64
		var n, kp, nup, al, em, hp, ta, sm string
		err := a.db.QueryRowContext(r.Context(), `SELECT id, COALESCE(nama_sekolah,''), COALESCE(namakp_sekolah,''), COALESCE(nuptkkp::text,''),
			COALESCE(alamat_sekolah,''), COALESCE(email,''), COALESCE(noponsel,''), COALESCE(tahun_ajaran,''), COALESCE(semester,'')
			FROM identitas_sekolah ORDER BY id LIMIT 1`).Scan(&id, &n, &kp, &nup, &al, &em, &hp, &ta, &sm)
		extra, _ := a.ambilPengaturan(r.Context(), "identitas_jam", "identitas_instagram", "identitas_youtube", "identitas_facebook", "identitas_tiktok", "identitas_logo")
		logoURL := a.mediaURL(folderLogo, extra["identitas_logo"])
		if errors.Is(err, sql.ErrNoRows) {
			return M{
				"nama_sekolah": "", "alamat_sekolah": "", "email": "", "noponsel": "",
				"jam_operasional": extra["identitas_jam"],
				"instagram":       extra["identitas_instagram"],
				"youtube":         extra["identitas_youtube"],
				"facebook":        extra["identitas_facebook"],
				"tiktok":          extra["identitas_tiktok"],
				"logo_url":        logoURL,
			}, nil
		}
		return M{
			"id": id, "nama_sekolah": n, "namakp_sekolah": kp, "nuptkkp": nup, "alamat_sekolah": al, "email": em,
			"noponsel": hp, "tahun_ajaran": ta, "semester": sm,
			"jam_operasional": extra["identitas_jam"],
			"instagram":       extra["identitas_instagram"],
			"youtube":         extra["identitas_youtube"],
			"facebook":        extra["identitas_facebook"],
			"tiktok":          extra["identitas_tiktok"],
			"logo_url":        logoURL,
		}, err
	})
	if err != nil {
		serverError(w, err)
		return
	}
	writeRaw(w, http.StatusOK, data)
}

func validSocialURL(raw string) bool {
	s := strings.TrimSpace(raw)
	if s == "" {
		return true
	}
	return strings.HasPrefix(s, "https://") || strings.HasPrefix(s, "http://")
}

func (a *App) identitasUpdate(w http.ResponseWriter, r *http.Request) {
	var in struct {
		NamaSekolah    string `json:"nama_sekolah"`
		NUPTK          string `json:"nuptk"`
		AlamatSekolah  string `json:"alamat_sekolah"`
		Email          string `json:"email"`
		NoPonsel       string `json:"noponsel"`
		TahunAjaran    string `json:"tahun_ajaran"`
		Semester       string `json:"semester"`
		JamOperasional string `json:"jam_operasional"`
		Instagram      string `json:"instagram"`
		YouTube        string `json:"youtube"`
		Facebook       string `json:"facebook"`
		TikTok         string `json:"tiktok"`
	}
	if err := decodeJSON(r, &in); err != nil {
		fail(w, http.StatusBadRequest, "Permintaan tidak valid.")
		return
	}

	v := newValidator()
	nama := v.required("nama_sekolah", "Nama sekolah", in.NamaSekolah)
	nuptk := v.required("nuptk", "Kepala sekolah", in.NUPTK)
	alamat := v.required("alamat_sekolah", "Alamat", in.AlamatSekolah)
	ta := v.required("tahun_ajaran", "Tahun ajaran", in.TahunAjaran)
	sm := v.required("semester", "Semester", in.Semester)
	email := strings.TrimSpace(in.Email)
	v.max("nama_sekolah", "Nama sekolah", nama, 255)
	v.max("noponsel", "No. ponsel", in.NoPonsel, 20)
	v.email("email", "Email", email)
	jam := stripTags(in.JamOperasional)
	ig := strings.TrimSpace(in.Instagram)
	yt := strings.TrimSpace(in.YouTube)
	fb := strings.TrimSpace(in.Facebook)
	tt := strings.TrimSpace(in.TikTok)
	v.max("jam_operasional", "Jam operasional", jam, 160)
	for field, val := range map[string]string{"instagram": ig, "youtube": yt, "facebook": fb, "tiktok": tt} {
		v.max(field, field, val, 255)
		if !validSocialURL(val) {
			v.add(field, "Tautan harus diawali https:// atau http://")
		}
	}
	if v.bad() {
		v.respond(w)
		return
	}

	g, err := a.scanGuru(a.db.QueryRowContext(r.Context(), `SELECT `+guruCols+` FROM guru WHERE nuptk::text = $1 LIMIT 1`, nuptk))
	if errors.Is(err, sql.ErrNoRows) {
		v.add("nuptk", "Kepala sekolah tidak valid.")
		v.respond(w)
		return
	}
	if err != nil {
		serverError(w, err)
		return
	}

	tx, err := a.db.BeginTx(r.Context(), nil)
	if err != nil {
		serverError(w, err)
		return
	}
	defer tx.Rollback()

	res, err := tx.ExecContext(r.Context(), `UPDATE identitas_sekolah SET nama_sekolah=$1, namakp_sekolah=$2, nuptkkp=$3, alamat_sekolah=$4,
		email=$5, noponsel=$6, tahun_ajaran=$7, semester=$8`, nama, g.NamaGuru, nuptk, alamat, email, in.NoPonsel, ta, sm)
	if err != nil {
		serverError(w, err)
		return
	}
	if n, _ := res.RowsAffected(); n == 0 {
		if _, err = tx.ExecContext(r.Context(), `INSERT INTO identitas_sekolah (nama_sekolah, namakp_sekolah, nuptkkp, alamat_sekolah, email, noponsel, tahun_ajaran, semester)
			VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`, nama, g.NamaGuru, nuptk, alamat, email, in.NoPonsel, ta, sm); err != nil {
			serverError(w, err)
			return
		}
	}
	if _, err = tx.ExecContext(r.Context(), `UPDATE guru SET jabatan = 'Guru' WHERE jabatan = 'Kepala Sekolah'`); err != nil {
		serverError(w, err)
		return
	}
	if _, err = tx.ExecContext(r.Context(), `UPDATE guru SET jabatan = 'Kepala Sekolah' WHERE id_guru = $1`, g.IDGuru); err != nil {
		serverError(w, err)
		return
	}
	if err = tx.Commit(); err != nil {
		serverError(w, err)
		return
	}

	for k, val := range map[string]string{
		"identitas_jam":       jam,
		"identitas_instagram": ig,
		"identitas_youtube":   yt,
		"identitas_facebook":  fb,
		"identitas_tiktok":    tt,
	} {
		if err := a.setPengaturan(r.Context(), k, val); err != nil {
			serverError(w, err)
			return
		}
	}

	a.cache.Flush("identitas", "guru")
	a.catat(r, "ubah", "identitas sekolah", nama)
	ok(w, "Identitas berhasil diperbarui", nil)
}

// POST /api/identitas/logo — ganti logo sekolah (disimpan sebagai PNG transparan).
func (a *App) identitasLogoUpdate(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, 8<<20)
	if err := r.ParseMultipartForm(8 << 20); err != nil {
		fail(w, http.StatusBadRequest, "Form tidak valid atau file terlalu besar (maks 5 MB).")
		return
	}
	name, uploaded, err := a.pngFromForm(r, "logo", folderLogo, 512)
	if err != nil {
		fail(w, http.StatusUnprocessableEntity, err.Error())
		return
	}
	if !uploaded {
		fail(w, http.StatusUnprocessableEntity, "File logo wajib dipilih.")
		return
	}

	cur, _ := a.ambilPengaturan(r.Context(), "identitas_logo")
	if err := a.setPengaturan(r.Context(), "identitas_logo", name); err != nil {
		a.deleteImage(folderLogo, name)
		serverError(w, err)
		return
	}
	if cur["identitas_logo"] != "" && cur["identitas_logo"] != name {
		a.deleteImage(folderLogo, cur["identitas_logo"])
	}
	a.cache.Flush("identitas")
	a.catat(r, "ubah", "logo sekolah", "")
	ok(w, "Logo sekolah berhasil diperbarui", M{"logo_url": a.mediaURL(folderLogo, name)})
}

// DELETE /api/identitas/logo — kembalikan logo sekolah ke bawaan.
func (a *App) identitasLogoReset(w http.ResponseWriter, r *http.Request) {
	cur, _ := a.ambilPengaturan(r.Context(), "identitas_logo")
	if err := a.setPengaturan(r.Context(), "identitas_logo", ""); err != nil {
		serverError(w, err)
		return
	}
	if cur["identitas_logo"] != "" {
		a.deleteImage(folderLogo, cur["identitas_logo"])
	}
	a.cache.Flush("identitas")
	a.catat(r, "hapus", "logo sekolah", "kembali ke bawaan")
	ok(w, "Logo dikembalikan ke bawaan", nil)
}

// ---------------- latar ----------------

func (a *App) latarGet(w http.ResponseWriter, r *http.Request) {
	data, err := a.cache.Remember("latar", 10*time.Minute, func() (any, error) {
		rows, err := a.db.QueryContext(r.Context(), `SELECT id, COALESCE(gambar,'') FROM latar_sekolah ORDER BY id`)
		if err != nil {
			return nil, err
		}
		defer rows.Close()
		out := []M{}
		for rows.Next() {
			var id int64
			var g string
			if err := rows.Scan(&id, &g); err != nil {
				return nil, err
			}
			out = append(out, M{"id": id, "gambar": g, "url": a.mediaURL(folderLatar, g)})
		}
		return out, rows.Err()
	})
	if err != nil {
		serverError(w, err)
		return
	}
	writeRaw(w, http.StatusOK, data)
}

// POST /api/latar/update — ganti gambar latar utama (baris pertama).
func (a *App) latarUpdate(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, 14<<20)
	if err := r.ParseMultipartForm(14 << 20); err != nil {
		fail(w, http.StatusBadRequest, "Form tidak valid atau file terlalu besar.")
		return
	}
	name, uploaded, err := a.imageFromForm(r, "latar", folderLatar, 1920, 82)
	if err != nil {
		fail(w, http.StatusUnprocessableEntity, err.Error())
		return
	}
	if !uploaded {
		fail(w, http.StatusUnprocessableEntity, "Gambar latar wajib diisi.")
		return
	}

	var id int64
	var old string
	err = a.db.QueryRowContext(r.Context(), `SELECT id, COALESCE(gambar,'') FROM latar_sekolah ORDER BY id LIMIT 1`).Scan(&id, &old)
	switch {
	case errors.Is(err, sql.ErrNoRows):
		_, err = a.db.ExecContext(r.Context(), `INSERT INTO latar_sekolah (gambar) VALUES ($1)`, name)
	case err == nil:
		_, err = a.db.ExecContext(r.Context(), `UPDATE latar_sekolah SET gambar = $1 WHERE id = $2`, name, id)
	}
	if err != nil {
		serverError(w, err)
		return
	}

	a.deleteImage(folderLatar, old)
	a.cache.Flush("latar")
	a.catat(r, "ubah", "gambar latar", "")
	ok(w, "Latar berhasil diperbarui", nil)
}

// ---------------- artikel ----------------

func (a *App) artikelList(w http.ResponseWriter, r *http.Request) {
	data, err := a.cache.Remember("artikel", 5*time.Minute, func() (any, error) {
		return a.artikelCards(r, "")
	})
	if err != nil {
		serverError(w, err)
		return
	}
	writeRaw(w, http.StatusOK, data)
}

func (a *App) artikelShow(w http.ResponseWriter, r *http.Request) {
	id, valid := pathID(r)
	if !valid {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	var judul, penulis, isi, tgl, foto string
	err := a.db.QueryRowContext(r.Context(), `SELECT COALESCE(judul,''), COALESCE(penulis,''), COALESCE(isi,''), COALESCE(tanggal_upload::text,''),
		COALESCE(foto_artikel,'') FROM artikel WHERE id_artikel = $1`, id).Scan(&judul, &penulis, &isi, &tgl, &foto)
	if errors.Is(err, sql.ErrNoRows) {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	if err != nil {
		serverError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, M{"id_artikel": id, "judul": judul, "penulis": penulis, "isi": isi, "tanggal_upload": tgl,
		"foto_artikel": foto, "foto_url": a.mediaURL(folderArtikel, foto)})
}

type artikelForm struct{ Judul, Penulis, Isi, Tanggal string }

func readArtikelForm(r *http.Request, v *validator) artikelForm {
	f := artikelForm{
		Judul:   v.required("judul", "Judul", r.FormValue("judul")),
		Penulis: v.required("penulis", "Penulis", r.FormValue("penulis")),
		Isi:     v.required("isi", "Isi artikel", r.FormValue("isi")),
		Tanggal: strings.TrimSpace(r.FormValue("tanggal_upload")),
	}
	v.max("judul", "Judul", f.Judul, 255)
	v.max("penulis", "Penulis", f.Penulis, 100)
	v.date("tanggal_upload", "Tanggal", f.Tanggal)
	return f
}

func (a *App) artikelStore(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, 14<<20)
	if err := r.ParseMultipartForm(14 << 20); err != nil {
		fail(w, http.StatusBadRequest, "Form tidak valid atau file terlalu besar.")
		return
	}
	v := newValidator()
	f := readArtikelForm(r, v)
	if v.bad() {
		v.respond(w)
		return
	}
	foto, _, err := a.imageFromForm(r, "foto", folderArtikel, 1280, 80)
	if err != nil {
		v.add("foto", err.Error())
		v.respond(w)
		return
	}
	if f.Tanggal == "" {
		f.Tanggal = time.Now().In(a.loc).Format("2006-01-02")
	}

	var id int64
	err = a.db.QueryRowContext(r.Context(), `INSERT INTO artikel (judul, penulis, isi, foto_artikel, tanggal_upload)
		VALUES ($1,$2,$3,$4,$5::timestamp) RETURNING id_artikel`, f.Judul, f.Penulis, f.Isi, nullIfEmpty(foto), f.Tanggal).Scan(&id)
	if err != nil {
		serverError(w, err)
		return
	}
	a.cache.Flush("artikel")
	a.catat(r, "tambah", "artikel", f.Judul)
	created(w, "Artikel berhasil ditambahkan", M{"data": M{"id_artikel": id}})
}

func (a *App) artikelUpdate(w http.ResponseWriter, r *http.Request) {
	id, valid := pathID(r)
	if !valid {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, 14<<20)
	if err := r.ParseMultipartForm(14 << 20); err != nil {
		fail(w, http.StatusBadRequest, "Form tidak valid atau file terlalu besar.")
		return
	}
	var oldFoto string
	err := a.db.QueryRowContext(r.Context(), `SELECT COALESCE(foto_artikel,'') FROM artikel WHERE id_artikel = $1`, id).Scan(&oldFoto)
	if errors.Is(err, sql.ErrNoRows) {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	if err != nil {
		serverError(w, err)
		return
	}

	v := newValidator()
	f := readArtikelForm(r, v)
	if v.bad() {
		v.respond(w)
		return
	}
	newFoto, uploaded, err := a.imageFromForm(r, "foto", folderArtikel, 1280, 80)
	if err != nil {
		v.add("foto", err.Error())
		v.respond(w)
		return
	}
	foto := oldFoto
	if uploaded {
		foto = newFoto
	}

	if f.Tanggal != "" {
		_, err = a.db.ExecContext(r.Context(), `UPDATE artikel SET judul=$1, penulis=$2, isi=$3, foto_artikel=$4, tanggal_upload=$5::timestamp WHERE id_artikel=$6`,
			f.Judul, f.Penulis, f.Isi, nullIfEmpty(foto), f.Tanggal, id)
	} else {
		_, err = a.db.ExecContext(r.Context(), `UPDATE artikel SET judul=$1, penulis=$2, isi=$3, foto_artikel=$4 WHERE id_artikel=$5`,
			f.Judul, f.Penulis, f.Isi, nullIfEmpty(foto), id)
	}
	if err != nil {
		serverError(w, err)
		return
	}

	if uploaded {
		a.deleteImage(folderArtikel, oldFoto)
	}
	a.cache.Flush("artikel")
	a.catat(r, "ubah", "artikel", f.Judul)
	ok(w, "Artikel berhasil diperbarui", nil)
}

func (a *App) artikelDelete(w http.ResponseWriter, r *http.Request) {
	id, valid := pathID(r)
	if !valid {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	var foto string
	err := a.db.QueryRowContext(r.Context(), `DELETE FROM artikel WHERE id_artikel = $1 RETURNING COALESCE(foto_artikel,'')`, id).Scan(&foto)
	if errors.Is(err, sql.ErrNoRows) {
		fail(w, http.StatusNotFound, "Data tidak ditemukan")
		return
	}
	if err != nil {
		serverError(w, err)
		return
	}
	a.deleteImage(folderArtikel, foto)
	a.cache.Flush("artikel")
	a.catat(r, "hapus", "artikel", "id "+strconv.FormatInt(id, 10))
	ok(w, "Artikel berhasil dihapus", nil)
}
