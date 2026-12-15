package main

import (
	"strings"
	"testing"
	"time"
)

func TestTokenRoundTrip(t *testing.T) {
	secret := []byte("rahasia-uji-1234567890")
	tok := issueToken(secret, Claims{Role: "admin", ID: 7, Name: "Budi", Exp: time.Now().Add(time.Hour).Unix()})

	c, ok := verifyToken(secret, tok)
	if !ok || c.Role != "admin" || c.ID != 7 || c.Name != "Budi" {
		t.Fatalf("token valid harus lolos, dapat %+v ok=%v", c, ok)
	}
	if _, ok := verifyToken([]byte("secret-lain-1234567890"), tok); ok {
		t.Fatal("secret berbeda harus ditolak")
	}
	parts := strings.Split(tok, ".")
	if _, ok := verifyToken(secret, parts[0]+"x."+parts[1]); ok {
		t.Fatal("payload yang diubah harus ditolak")
	}
	expired := issueToken(secret, Claims{Role: "guru", ID: 1, Exp: time.Now().Add(-time.Minute).Unix()})
	if _, ok := verifyToken(secret, expired); ok {
		t.Fatal("token kedaluwarsa harus ditolak")
	}
	if _, ok := verifyToken(secret, "sampah"); ok {
		t.Fatal("token asal-asalan harus ditolak")
	}
}

func TestHitungAkhir(t *testing.T) {
	n := func(v int) *int { return &v }
	b := Bobot{Tugas: 30, UTS: 30, UAS: 40}
	cases := []struct {
		name          string
		bobot         Bobot
		t, u, a       *int
		want          int
	}{
		{"semua komponen", b, n(80), n(70), n(90), 81},
		{"hanya UAS", b, nil, nil, n(90), 90},
		{"tugas dan UTS dinormalisasi", b, n(100), n(50), nil, 75},
		{"tanpa komponen", b, nil, nil, nil, 0},
		{"bobot nol → rata-rata biasa", Bobot{}, n(60), n(80), nil, 70},
	}
	for _, c := range cases {
		if got := hitungAkhir(c.bobot, c.t, c.u, c.a); got != c.want {
			t.Errorf("%s: dapat %d, harapan %d", c.name, got, c.want)
		}
	}
}

func TestTanggalFleksibel(t *testing.T) {
	ok := map[string]string{"2017-05-21": "2017-05-21", "21/05/2017": "2017-05-21", "2.1.2016": "2016-01-02", "02-01-2016": "2016-01-02"}
	for in, want := range ok {
		if got, valid := tanggalFleksibel(in); !valid || got != want {
			t.Errorf("%q: dapat %q valid=%v, harapan %q", in, got, valid, want)
		}
	}
	for _, in := range []string{"", "abc", "31/02/2017", "1980-01-01"} {
		if _, valid := tanggalFleksibel(in); valid {
			t.Errorf("%q seharusnya tidak valid", in)
		}
	}
}

func TestInClause(t *testing.T) {
	cond, args := inClause("id", 3, []int64{5, 6})
	if cond != "id IN ($3,$4)" || len(args) != 2 {
		t.Fatalf("dapat %q %v", cond, args)
	}
	if cond, args := inClause("id", 1, nil); cond != "FALSE" || args != nil {
		t.Fatalf("daftar kosong harus FALSE, dapat %q %v", cond, args)
	}
}

func TestValidator(t *testing.T) {
	v := newValidator()
	v.required("nama", "Nama", "   ")
	v.date("tgl", "Tanggal", "2026-13-40")
	if !v.bad() || len(v.errs) != 2 || v.first != "Nama wajib diisi." {
		t.Fatalf("validator: %+v", v)
	}
	ok := newValidator()
	ok.required("nama", "Nama", "Ani")
	ok.date("tgl", "Tanggal", "2026-12-01")
	if ok.bad() {
		t.Fatalf("data benar tidak boleh error: %+v", ok)
	}
}

func TestCacheRememberDanFlush(t *testing.T) {
	c := newCache()
	builds := 0
	build := func() (any, error) { builds++; return M{"n": builds}, nil }

	for i := 0; i < 3; i++ {
		if _, err := c.Remember("kunci", time.Minute, build); err != nil {
			t.Fatal(err)
		}
	}
	if builds != 1 {
		t.Fatalf("harus dibangun sekali, dibangun %d kali", builds)
	}
	c.Flush("kunci")
	if _, err := c.Remember("kunci", time.Minute, build); err != nil || builds != 2 {
		t.Fatalf("setelah Flush harus dibangun ulang (builds=%d, err=%v)", builds, err)
	}
	// kelompok "siswa" harus menghapus beranda & dashboard
	c.Remember("beranda", time.Minute, build)
	c.Flush("siswa")
	before := builds
	c.Remember("beranda", time.Minute, build)
	if builds != before+1 {
		t.Fatal("Flush(siswa) harus menghapus cache beranda")
	}
}

func TestLockout(t *testing.T) {
	l := newLockout(3, time.Minute, time.Minute)
	for i := 0; i < 2; i++ {
		l.gagal("ani|1.1.1.1")
	}
	if l.sisa("ani|1.1.1.1") != 0 {
		t.Fatal("belum boleh terkunci sebelum 3 kegagalan")
	}
	l.gagal("ani|1.1.1.1")
	if l.sisa("ani|1.1.1.1") <= 0 {
		t.Fatal("harus terkunci setelah 3 kegagalan")
	}
	if l.sisa("budi|1.1.1.1") != 0 {
		t.Fatal("kunci hanya berlaku untuk kombinasi yang sama")
	}
	l.reset("ani|1.1.1.1")
	if l.sisa("ani|1.1.1.1") != 0 {
		t.Fatal("reset harus membuka kunci")
	}
}

func TestCsvAman(t *testing.T) {
	for in, want := range map[string]string{"=1+1": "'=1+1", "+62812": "'+62812", "@cmd": "'@cmd", "Budi": "Budi", "": ""} {
		if got := csvAman(in); got != want {
			t.Errorf("csvAman(%q) = %q, harapan %q", in, got, want)
		}
	}
}

func TestAngkaNilai(t *testing.T) {
	if p, e := angkaNilai(85.0); e != "" || p == nil || *p != 85 {
		t.Errorf("85.0 → %v %q", p, e)
	}
	if p, e := angkaNilai(" 90 "); e != "" || p == nil || *p != 90 {
		t.Errorf("\" 90 \" → %v %q", p, e)
	}
	if p, e := angkaNilai(""); e != "" || p != nil {
		t.Errorf("kosong harus nil tanpa error")
	}
	if p, e := angkaNilai(nil); e != "" || p != nil {
		t.Errorf("nil harus nil tanpa error")
	}
	for _, bad := range []any{101.0, -1.0, 1.5, "abc", "101"} {
		if _, e := angkaNilai(bad); e == "" {
			t.Errorf("%v seharusnya ditolak", bad)
		}
	}
}

func TestTruncateRunes(t *testing.T) {
	if got := truncateRunes("Halo dunia", 4); got != "Halo…" {
		t.Errorf("dapat %q", got)
	}
	if got := truncateRunes("Hai", 10); got != "Hai" {
		t.Errorf("dapat %q", got)
	}
}
