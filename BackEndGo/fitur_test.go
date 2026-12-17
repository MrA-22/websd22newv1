package main

// Uji unit untuk fitur tahap 3 dan penyempurnaannya. Tidak membutuhkan database atau akun Fonnte.
// Jalankan: go test ./...

import (
	"archive/zip"
	"bytes"
	"context"
	"errors"
	"image"
	"image/color"
	"image/png"
	"io"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func headerBerkas(t *testing.T, nama string, data []byte) *multipart.FileHeader {
	t.Helper()
	var buf bytes.Buffer
	mw := multipart.NewWriter(&buf)
	fw, _ := mw.CreateFormFile("berkas", nama)
	fw.Write(data)
	mw.Close()
	form, err := multipart.NewReader(&buf, mw.Boundary()).ReadForm(32 << 20)
	if err != nil {
		t.Fatal(err)
	}
	return form.File["berkas"][0]
}

func TestValidasiKegiatan(t *testing.T) {
	ok := kegiatanIn{Judul: " Upacara <b>x</b> ", Mulai: "2026-12-14"}
	if v := validateKegiatan(&ok); v.bad() || ok.Jenis != "kegiatan" || ok.Judul != "Upacara x" {
		t.Fatalf("kegiatan sah ditolak/dinormalisasi salah: %+v", ok)
	}
	if v := validateKegiatan(&kegiatanIn{Judul: "a", Mulai: "2026-12-14", Selesai: "2026-12-10"}); !v.bad() {
		t.Fatal("selesai sebelum mulai harus ditolak")
	}
	if v := validateKegiatan(&kegiatanIn{Judul: "a", Jenis: "xx", Mulai: "2026-12-14"}); !v.bad() {
		t.Fatal("jenis tidak dikenal harus ditolak")
	}
}

func TestValidasiPpdb(t *testing.T) {
	good := ppdbDaftarIn{Nama: "Budi", TempatLahir: "Parepare", TglLahir: "2019-03-14", JenisKelamin: "l", Alamat: "Jl. A", NamaOrtu: "Ayah", HPOrtu: "0812-3456-7890"}
	if v := validatePpdb(&good); v.bad() || good.HPOrtu != "081234567890" || good.JenisKelamin != "L" {
		t.Fatalf("data sah ditolak: %+v", good)
	}
	masaDepan := good
	masaDepan.TglLahir = time.Now().AddDate(1, 0, 0).Format("2006-01-02")
	if v := validatePpdb(&masaDepan); !v.bad() {
		t.Fatal("tanggal lahir masa depan harus ditolak")
	}
	pendek := good
	pendek.HPOrtu = "12345"
	if v := validatePpdb(&pendek); !v.bad() {
		t.Fatal("HP terlalu pendek harus ditolak")
	}
}

func TestValidasiPrestasi(t *testing.T) {
	a := &App{loc: time.UTC}
	p := prestasiIn{Judul: "Juara", Tingkat: "Nasional", Tahun: time.Now().Year()}
	if v := a.validatePrestasi(&p); v.bad() {
		t.Fatal("prestasi sah ditolak")
	}
	p.Tahun = 1900
	if v := a.validatePrestasi(&p); !v.bad() {
		t.Fatal("tahun 1900 harus ditolak")
	}
}

func TestKunciAkunDanBerkas(t *testing.T) {
	if k := kunciAkun("staff", "  Budi SANTOSO "); k != "staff:budi santoso" {
		t.Fatalf("normalisasi salah: %q", k)
	}
	if k := kunciAkun("ortu", strings.Repeat("a", 500)); len(k) != len("ortu:")+100 {
		t.Fatalf("tidak dipotong: %d", len(k))
	}
	for _, k := range []string{"akta", "kk", "foto", "ijazah"} {
		if !berkasValid(k) {
			t.Fatal(k)
		}
	}
	for _, k := range []string{"", "pasfoto", "../etc/passwd", "AKTA"} {
		if berkasValid(k) {
			t.Fatalf("%q seharusnya ditolak", k)
		}
	}
}

func TestKompresBerkas(t *testing.T) {
	pdf := append([]byte("%PDF-1.4\n"), bytes.Repeat([]byte("x"), 1000)...)
	if d, m, err := kompresBerkas(headerBerkas(t, "a.pdf", pdf)); err != nil || m != "application/pdf" || !bytes.Equal(d, pdf) {
		t.Fatalf("pdf: %v %s", err, m)
	}
	if _, _, err := kompresBerkas(headerBerkas(t, "b.pdf", append([]byte("%PDF-"), make([]byte, 3<<20)...))); err == nil {
		t.Fatal("pdf >2MB harus ditolak")
	}
	if _, _, err := kompresBerkas(headerBerkas(t, "x.jpg", []byte("<?php echo 1; ?>"))); err == nil {
		t.Fatal("file palsu harus ditolak")
	}
	if _, _, err := kompresBerkas(headerBerkas(t, "k.jpg", nil)); err == nil {
		t.Fatal("file kosong harus ditolak")
	}
	if _, _, err := kompresBerkas(headerBerkas(t, "big.jpg", make([]byte, 7<<20))); err == nil || !strings.Contains(err.Error(), "6 MB") {
		t.Fatalf("file >6MB harus ditolak: %v", err)
	}
	img := image.NewRGBA(image.Rect(0, 0, 40, 30))
	for x := 0; x < 40; x++ {
		img.Set(x, 5, color.RGBA{200, 10, 10, 255})
	}
	var pb bytes.Buffer
	png.Encode(&pb, img)
	d, m, err := kompresBerkas(headerBerkas(t, "s.png", pb.Bytes()))
	if err != nil || m != "image/jpeg" || len(d) < 3 || d[0] != 0xFF || d[1] != 0xD8 {
		t.Fatalf("png→jpeg gagal: %v %s", err, m)
	}
}

func TestNomorWA(t *testing.T) {
	for in, want := range map[string]string{"081234567890": "6281234567890", "0812-3456-7890": "6281234567890",
		"+62 812 3456 7890": "6281234567890", "6281234567890": "6281234567890", "81234567890": "6281234567890"} {
		if got, ok := nomorWA(in); !ok || got != want {
			t.Fatalf("%q -> %q %v (harus %q)", in, got, ok, want)
		}
	}
	for _, in := range []string{"", "12345", "0211234567", "08123", "abc", "+1 415 555 2671", "62211234567"} {
		if got, ok := nomorWA(in); ok {
			t.Fatalf("%q seharusnya ditolak, dapat %q", in, got)
		}
	}
	valid, tidak := kumpulNomor([]string{"081234567890", "0812-3456-7890", "+6281234567890", "", "12345", "082111111111"})
	if len(valid) != 2 || tidak != 1 {
		t.Fatalf("valid=%v tidak=%d", valid, tidak)
	}
}

func TestKirimFonnte(t *testing.T) {
	var auth, target, delay, ct string
	resp := `{"detail":"success","id":["1"],"process":"pending","status":true}`
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		auth, ct = r.Header.Get("Authorization"), r.Header.Get("Content-Type")
		r.ParseMultipartForm(1 << 20)
		target, delay = r.FormValue("target"), r.FormValue("delay")
		w.Write([]byte(resp))
	}))
	defer srv.Close()
	old := fonnteURL
	fonnteURL = srv.URL
	defer func() { fonnteURL = old }()
	a := &App{cfg: Config{FonnteToken: "TOKEN123"}}

	if err := a.kirimFonnteBanyak(context.Background(), []string{"6281", "6282"}, "Halo", "3"); err != nil {
		t.Fatal(err)
	}
	if auth != "TOKEN123" || target != "6281,6282" || delay != "3" || !strings.HasPrefix(ct, "multipart/form-data") {
		t.Fatalf("permintaan salah: %q %q %q %q", auth, target, delay, ct)
	}
	for body, sub := range map[string]string{
		`{"reason":"device disconnected","status":false}`: "belum terhubung",
		`{"reason":"token invalid","status":false}`:       "Token Fonnte tidak valid",
		`{"reason":"quota exceeded","status":false}`:      "Kuota",
		`<html>bad gateway</html>`:                        "tidak dikenali",
	} {
		resp = body
		if err := a.kirimFonnte(context.Background(), "6281", "x"); err == nil || !strings.Contains(err.Error(), sub) {
			t.Fatalf("body %q -> %v (harus memuat %q)", body, err, sub)
		}
	}
	fonnteURL = "http://127.0.0.1:1/send"
	if err := a.kirimFonnte(context.Background(), "6281", "x"); err == nil || !strings.Contains(err.Error(), "Tidak dapat terhubung") {
		t.Fatalf("koneksi gagal harus dilaporkan: %v", err)
	}
}

func TestProfilFonnte(t *testing.T) {
	body := `{"device":"6282227097005","device_status":"connect","expired":"18 November 2029","name":"Fonnte admin","package":"Reguler","quota":"78","status":true}`
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != "POST" || r.Header.Get("Authorization") != "TK" {
			w.Write([]byte(`{"status":false,"reason":"token invalid"}`))
			return
		}
		w.Write([]byte(body))
	}))
	defer srv.Close()
	old := fonnteProfilURL
	fonnteProfilURL = srv.URL
	defer func() { fonnteProfilURL = old }()
	a := &App{cfg: Config{FonnteToken: "TK"}}
	reset := func() { cacheFonnte.Lock(); cacheFonnte.at = time.Time{}; cacheFonnte.Unlock() }

	reset()
	if p := a.fonnteProfil(context.Background()); p.Galat != "" || p.Status != "connect" || p.Kuota != "78" || p.Perangkat != "6282******005" {
		t.Fatalf("profil salah: %+v", p)
	}
	body = `{"status":false,"reason":"x"}` // hasil sebelumnya masih dari cache 60 detik
	if p := a.fonnteProfil(context.Background()); p.Status != "connect" {
		t.Fatalf("seharusnya dari cache: %+v", p)
	}
	reset()
	body = `{"device":"6281","device_status":"disconnect","expired":1707782400,"quota":1000,"status":true}`
	if p := a.fonnteProfil(context.Background()); p.Status != "disconnect" || p.Kuota != "1000" {
		t.Fatalf("profil numerik salah: %+v", p)
	}
}

func TestPesanWhatsApp(t *testing.T) {
	m := pesanPpdbStatus("Budi", "PPDB-2027-AB12CD", "diterima", " Daftar ulang 5 Jan. ", "SD 22", "https://sd22.id/ppdb")
	for _, s := range []string{"dari Budi", "PPDB SD 22 (No. PPDB-2027-AB12CD)", "DITERIMA", "Catatan: Daftar ulang 5 Jan.", "https://sd22.id/ppdb"} {
		if !strings.Contains(m, s) {
			t.Fatalf("pesan status tidak memuat %q:\n%s", s, m)
		}
	}
	if x := pesanPpdbStatus("B", "N", "menunggu", "", "", ""); strings.Contains(x, "Catatan:") || strings.Contains(x, "http") {
		t.Fatal("catatan/tautan kosong tidak boleh tampil")
	}
	if s := pesanPpdbSiswa("Budi", "9100000001", "1A", "SD 22"); !strings.Contains(s, "kelas 1A") || !strings.Contains(s, "NISN: 9100000001") || strings.Contains(strings.ToLower(s), "tanggal lahir") {
		t.Fatal(s)
	}
	if got := tanggalIndonesia(time.Date(2026, 12, 15, 0, 0, 0, 0, time.UTC)); got != "Selasa, 15 Desember 2026" {
		t.Fatal(got)
	}
	al := pesanAlfa("Budi", "3A", "SD 22", time.Date(2026, 12, 15, 0, 0, 0, 0, time.UTC))
	for _, s := range []string{"dari Budi (kelas 3A)", "*tidak hadir tanpa keterangan (alfa)*", "Selasa, 15 Desember 2026", "di SD 22"} {
		if !strings.Contains(al, s) {
			t.Fatalf("pesan alfa tidak memuat %q:\n%s", s, al)
		}
	}
	if strings.Contains(pesanAlfa("A", "", "", time.Now()), "(kelas") {
		t.Fatal("kelas kosong tidak boleh tampil")
	}
	pg := pesanPengumuman("Libur", "Besok libur.", "SD 22", true)
	if !strings.HasPrefix(pg, "[PENTING] *Libur*") || !strings.HasSuffix(pg, "— SD 22") {
		t.Fatal(pg)
	}
	if p := pesanPengumuman("J", strings.Repeat("x", 5000), "", false); len([]rune(p)) > 3700 || !strings.Contains(p, "selengkapnya") {
		t.Fatalf("pengumuman panjang tidak dipotong: %d", len([]rune(p)))
	}
}

func TestCadanganCSV(t *testing.T) {
	for _, c := range []struct {
		in   any
		want string
	}{
		{nil, ""}, {"=HYPERLINK(1)", "'=HYPERLINK(1)"}, {"+62812", "'+62812"}, {int64(7), "7"},
		{[]byte{1}, "(data biner)"}, {time.Date(2026, 12, 15, 0, 0, 0, 0, time.UTC), "2026-12-15"},
		{time.Date(2026, 12, 15, 8, 30, 5, 0, time.UTC), "2026-12-15 08:30:05"},
	} {
		if got := celCSV(c.in); got != c.want {
			t.Fatalf("celCSV(%v) = %q, harus %q", c.in, got, c.want)
		}
	}
	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	data := [][]any{{int64(1), "Budi; S", "hash-rahasia", "=1+1"}, {int64(2), `Ani "A"`, "hash2", "ok"}}
	i := 0
	n, err := tulisCSV(zw, "siswa.csv", []string{"id", "nama", "kata_sandi", "catatan"}, func() ([]any, bool, error) {
		if i >= len(data) {
			return nil, false, nil
		}
		i++
		return data[i-1], true, nil
	})
	if err != nil || n != 2 {
		t.Fatalf("n=%d err=%v", n, err)
	}
	zw.Close()
	zr, _ := zip.NewReader(bytes.NewReader(buf.Bytes()), int64(buf.Len()))
	f, _ := zr.File[0].Open()
	raw, _ := io.ReadAll(f)
	s := string(raw)
	if !strings.HasPrefix(s, "\xEF\xBB\xBF") || strings.Contains(s, "kata_sandi") || strings.Contains(s, "hash") {
		t.Fatalf("BOM hilang atau kolom rahasia bocor:\n%s", s)
	}
	if !strings.Contains(s, `1;"Budi; S";'=1+1`) || !strings.Contains(s, `2;"Ani ""A""";ok`) {
		t.Fatalf("format CSV salah:\n%s", s)
	}
	if _, err := tulisCSV(zip.NewWriter(&bytes.Buffer{}), "x.csv", []string{"a"}, func() ([]any, bool, error) { return nil, false, errors.New("putus") }); err == nil {
		t.Fatal("galat sumber data harus diteruskan")
	}
}

func TestPantauGalat(t *testing.T) {
	a := &App{}
	ringGalat.Lock()
	ringGalat.items = nil
	ringGalat.Unlock()
	mux := http.NewServeMux()
	mux.HandleFunc("/ok", func(w http.ResponseWriter, r *http.Request) { w.Write([]byte("ok")) })
	mux.HandleFunc("/gagal", func(w http.ResponseWriter, r *http.Request) { serverError(w, errors.New("kolom x tidak ada")) })
	mux.HandleFunc("/panik", func(w http.ResponseWriter, r *http.Request) { panic("meledak") })
	h := recoverer(a.pantauGalat(mux))
	for _, p := range []string{"/ok", "/gagal", "/panik"} {
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, httptest.NewRequest("GET", p+"?token=rahasia", nil))
		if (p == "/ok") != (rec.Code == 200) {
			t.Fatalf("%s: kode %d", p, rec.Code)
		}
	}
	ringGalat.Lock()
	defer ringGalat.Unlock()
	if len(ringGalat.items) != 2 {
		t.Fatalf("harus 2 galat tercatat, dapat %d", len(ringGalat.items))
	}
	if g := ringGalat.items[0]; g.Path != "/gagal" || g.Status != 500 || g.Pesan != "kolom x tidak ada" {
		t.Fatalf("galat pertama salah: %+v", g)
	}
	if !strings.Contains(ringGalat.items[1].Pesan, "panic: meledak") {
		t.Fatalf("panic tidak tercatat: %+v", ringGalat.items[1])
	}
}

func TestSkalaDanPersen(t *testing.T) {
	s := Skala{A: 90, B: 80, C: 70}
	for n, want := range map[int]string{100: "A", 90: "A", 89: "B", 80: "B", 79: "C", 70: "C", 69: "D", 0: "D"} {
		if got := s.predikat(n); got != want {
			t.Fatalf("predikat(%d)=%s, harus %s", n, got, want)
		}
	}
	if c := (Skala{A: 85, B: 75, C: 60}); c.predikat(84) != "B" || c.predikat(60) != "C" || c.predikat(59) != "D" {
		t.Fatal("skala kustom salah")
	}
	if persenHadir(0, 0) != 0 || persenHadir(9, 10) != 90 || persenHadir(2, 3) != 66.7 {
		t.Fatal("persen salah")
	}
	if hariSebelum("2026-12-15") != "2026-12-14" || hariSebelum("2027-01-01") != "2026-12-31" {
		t.Fatal("hariSebelum salah")
	}
}
