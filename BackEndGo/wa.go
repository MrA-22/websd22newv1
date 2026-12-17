package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"mime/multipart"
	"net/http"
	"strings"
	"time"
)

// Pesan WhatsApp otomatis lewat Fonnte (https://fonnte.com). Aktif bila FONNTE_TOKEN diisi.
// Setiap percobaan kirim dicatat di tabel notifikasi_wa; admin dapat mematikan pengiriman otomatis
// (pengaturan "wa_otomatis") dan mengirim pesan uji dari halaman PPDB Online.

var fonnteURL = "https://api.fonnte.com/send" // var agar bisa diganti pada uji

const (
	batasWaPerNomor   = 3 // pesan pendaftaran PPDB ke nomor yang sama per 24 jam (mencegah penyalahgunaan formulir publik)
	jendelaWaPerNomor = 24 * time.Hour
)

func (a *App) waAktif() bool { return a.cfg.FonnteToken != "" }

// waSiap: token ada dan admin tidak mematikan pengiriman otomatis.
func (a *App) waSiap(ctx context.Context) bool {
	if !a.waAktif() {
		return false
	}
	p, err := a.ambilPengaturan(ctx, "wa_otomatis")
	return err == nil && p["wa_otomatis"] != "0"
}

// nomorWA mengubah 08xx / 8xx / +62xx / 62xx menjadi 62xxxxxxxxxx. ok=false bila bukan nomor seluler Indonesia yang masuk akal.
func nomorWA(raw string) (string, bool) {
	d := strings.Map(func(r rune) rune {
		if r >= '0' && r <= '9' {
			return r
		}
		return -1
	}, raw)
	switch {
	case strings.HasPrefix(d, "62"):
	case strings.HasPrefix(d, "0"):
		d = "62" + d[1:]
	case strings.HasPrefix(d, "8"):
		d = "62" + d
	default:
		return "", false
	}
	if len(d) < 10 || len(d) > 15 || d[2] != '8' {
		return "", false
	}
	return d, true
}

func maskNomor(n string) string {
	if len(n) <= 7 {
		return n
	}
	return n[:4] + strings.Repeat("*", len(n)-7) + n[len(n)-3:]
}

func ringkasReason(reason string) string {
	r := strings.ToLower(strings.TrimSpace(reason))
	switch {
	case strings.Contains(r, "token invalid"):
		return "Token Fonnte tidak valid. Periksa FONNTE_TOKEN."
	case strings.Contains(r, "device disconnected"):
		return "Perangkat WhatsApp di Fonnte belum terhubung. Hubungkan (scan QR) di dashboard Fonnte."
	case strings.Contains(r, "quota") || strings.Contains(r, "kuota"):
		return "Kuota pesan Fonnte habis."
	case r == "":
		return "Fonnte menolak pesan tanpa alasan."
	}
	rs := []rune(strings.TrimSpace(reason))
	if len(rs) > 150 {
		rs = rs[:150]
	}
	return "Fonnte: " + string(rs)
}

// kirimFonnte mengirim satu pesan ke satu nomor (format 62...). Mengembalikan error berisi alasan yang bisa dibaca admin.
func (a *App) kirimFonnte(ctx context.Context, target, pesan string) error {
	return a.kirimFonnteBanyak(ctx, []string{target}, pesan, "")
}

// kirimFonnteBanyak mengirim pesan yang sama ke beberapa nomor sekaligus (dipisah koma, sesuai API Fonnte).
// delay (detik, mis. "3") = jeda antarpesan yang diatur Fonnte agar pengiriman massal tidak tampak seperti spam.
func (a *App) kirimFonnteBanyak(ctx context.Context, targets []string, pesan, delay string) error {
	var body bytes.Buffer
	mw := multipart.NewWriter(&body)
	_ = mw.WriteField("target", strings.Join(targets, ","))
	_ = mw.WriteField("message", pesan)
	if delay != "" {
		_ = mw.WriteField("delay", delay)
	}
	if err := mw.Close(); err != nil {
		return err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, fonnteURL, &body)
	if err != nil {
		return err
	}
	req.Header.Set("Authorization", a.cfg.FonnteToken) // Fonnte: token langsung, tanpa "Bearer"
	req.Header.Set("Content-Type", mw.FormDataContentType())

	resp, err := httpClient.Do(req)
	if err != nil {
		return errors.New("Tidak dapat terhubung ke Fonnte. Coba lagi nanti.")
	}
	defer resp.Body.Close()
	raw, _ := io.ReadAll(io.LimitReader(resp.Body, 64<<10))

	var out struct {
		Status bool   `json:"status"`
		Reason string `json:"reason"`
	}
	if err := json.Unmarshal(raw, &out); err != nil {
		return fmt.Errorf("Balasan Fonnte tidak dikenali (HTTP %d).", resp.StatusCode)
	}
	if !out.Status {
		return errors.New(ringkasReason(out.Reason))
	}
	return nil
}

func (a *App) catatWA(ctx context.Context, jenis, nama, tujuan, status, ket string) {
	if len([]rune(ket)) > 200 {
		ket = string([]rune(ket)[:200])
	}
	if _, err := a.db.ExecContext(ctx, `INSERT INTO notifikasi_wa (jenis, nama, tujuan, status, keterangan) VALUES ($1,$2,$3,$4,$5)`,
		jenis, nama, tujuan, status, nullIfEmpty(ket)); err != nil {
		log.Printf("catat wa: %v", err)
	}
}

// kirimWA mengirim dan mencatat hasilnya. Mengembalikan (terkirim, keterangan untuk admin bila gagal).
func (a *App) kirimWA(ctx context.Context, jenis, nama, tujuan, pesan string) (bool, string) {
	if !a.waAktif() {
		return false, "WhatsApp otomatis belum aktif (FONNTE_TOKEN belum diisi di server)."
	}
	no, valid := nomorWA(tujuan)
	if !valid {
		a.catatWA(ctx, jenis, nama, strings.TrimSpace(tujuan), "dilewati", "nomor tidak valid")
		return false, "Nomor WhatsApp orang tua tidak valid."
	}
	c, cancel := context.WithTimeout(ctx, 20*time.Second)
	defer cancel()
	if err := a.kirimFonnte(c, no, pesan); err != nil {
		a.catatWA(ctx, jenis, nama, no, "gagal", err.Error())
		return false, err.Error()
	}
	a.catatWA(ctx, jenis, nama, no, "terkirim", "")
	return true, ""
}

// waTerlaluSering: sudah ada >= batasWaPerNomor pesan jenis ini ke nomor tersebut dalam jendela waktu.
func (a *App) waTerlaluSering(ctx context.Context, jenis, tujuan string) bool {
	no, valid := nomorWA(tujuan)
	if !valid {
		return false
	}
	var n int
	err := a.db.QueryRowContext(ctx, `SELECT COUNT(*) FROM notifikasi_wa WHERE tujuan = $1 AND jenis = $2 AND status <> 'dilewati'
		AND waktu > NOW() - $3::int * INTERVAL '1 second'`, no, jenis, int(jendelaWaPerNomor.Seconds())).Scan(&n)
	return err != nil || n >= batasWaPerNomor
}

func (a *App) namaSekolah(ctx context.Context) string {
	var n string
	_ = a.db.QueryRowContext(ctx, `SELECT COALESCE(nama_sekolah,'') FROM identitas_sekolah ORDER BY id LIMIT 1`).Scan(&n)
	return n
}

func (a *App) linkPpdb() string {
	if a.cfg.FrontendURL == "" {
		return ""
	}
	return a.cfg.FrontendURL + "/ppdb"
}

// ---------- isi pesan ----------

var kalimatStatusPpdb = map[string]string{
	"menunggu":     "pendaftaran ananda telah kami terima dan sedang menunggu verifikasi.",
	"diverifikasi": "berkas pendaftaran ananda telah kami verifikasi.",
	"diterima":     "selamat, ananda dinyatakan DITERIMA.",
	"ditolak":      "mohon maaf, ananda belum dapat kami terima.",
}

func pesanPpdbStatus(nama, nomor, status, catatan, sekolah, link string) string {
	kalimat, ada := kalimatStatusPpdb[status]
	if !ada {
		kalimat = "status pendaftaran ananda: " + status + "."
	}
	var b strings.Builder
	fmt.Fprintf(&b, "Yth. Orang tua/wali dari %s,\n\nInformasi PPDB", nama)
	if sekolah != "" {
		b.WriteString(" " + sekolah)
	}
	fmt.Fprintf(&b, " (No. %s): %s", nomor, kalimat)
	if c := strings.TrimSpace(catatan); c != "" {
		b.WriteString("\n\nCatatan: " + c)
	}
	if link != "" {
		b.WriteString("\n\nCek status dan unggah berkas: " + link)
	}
	b.WriteString("\nTerima kasih.")
	return b.String()
}

func pesanPpdbDaftar(nama, nomor, sekolah, link string) string {
	var b strings.Builder
	fmt.Fprintf(&b, "Yth. Orang tua/wali dari %s,\n\nPendaftaran PPDB", nama)
	if sekolah != "" {
		b.WriteString(" " + sekolah)
	}
	fmt.Fprintf(&b, " telah kami terima.\nNomor pendaftaran: %s\n\nSimpan nomor ini. Nomor dan tanggal lahir ananda dipakai untuk mengecek status serta mengunggah berkas (akta kelahiran, kartu keluarga, pas foto).", nomor)
	if link != "" {
		b.WriteString("\n" + link)
	}
	b.WriteString("\nTerima kasih.")
	return b.String()
}

func pesanPpdbSiswa(nama, nisn, kelas, sekolah string) string {
	var b strings.Builder
	fmt.Fprintf(&b, "Yth. Orang tua/wali dari %s,\n\nAnanda kini resmi terdaftar sebagai siswa", nama)
	if sekolah != "" {
		b.WriteString(" " + sekolah)
	}
	if kelas != "" {
		b.WriteString(", kelas " + kelas)
	}
	b.WriteString(".")
	if nisn != "" {
		b.WriteString("\nNISN: " + nisn)
	}
	b.WriteString("\n\nPortal orang tua dapat dibuka dengan NISN ananda. Informasi sandi awal diberikan oleh sekolah.\nTerima kasih.")
	return b.String()
}

// waPendaftaran: konfirmasi otomatis setelah formulir PPDB dikirim (dijalankan di latar belakang).
func (a *App) waPendaftaran(nama, hp, nomor string) {
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	if a.waTerlaluSering(ctx, "ppdb-daftar", hp) {
		return
	}
	a.kirimWA(ctx, "ppdb-daftar", nama, hp, pesanPpdbDaftar(nama, nomor, a.namaSekolah(ctx), a.linkPpdb()))
}

// ---------- endpoint admin ----------

// GET /api/wa/status
func (a *App) waStatus(w http.ResponseWriter, r *http.Request) {
	p, err := a.ambilPengaturan(r.Context(), "wa_otomatis", "wa_absensi")
	if err != nil {
		serverError(w, err)
		return
	}
	rows, err := a.db.QueryContext(r.Context(), `SELECT waktu, jenis, COALESCE(nama,''), tujuan, status, COALESCE(keterangan,'')
		FROM notifikasi_wa ORDER BY id DESC LIMIT 15`)
	if err != nil {
		serverError(w, err)
		return
	}
	defer rows.Close()
	riwayat := []M{}
	for rows.Next() {
		var waktu time.Time
		var jenis, nama, tujuan, status, ket string
		if err := rows.Scan(&waktu, &jenis, &nama, &tujuan, &status, &ket); err != nil {
			serverError(w, err)
			return
		}
		riwayat = append(riwayat, M{"waktu": waktu.Format(time.RFC3339), "jenis": jenis, "nama": nama, "tujuan": maskNomor(tujuan), "status": status, "keterangan": ket})
	}
	if err := rows.Err(); err != nil {
		serverError(w, err)
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, http.StatusOK, M{"tersedia": a.waAktif(), "otomatis": p["wa_otomatis"] != "0", "absensi": p["wa_absensi"] != "0", "riwayat": riwayat})
}

// POST /api/wa/pengaturan — {"otomatis": true|false}
func (a *App) waPengaturan(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Otomatis *bool `json:"otomatis"`
		Absensi  *bool `json:"absensi"`
	}
	if err := decodeJSON(r, &in); err != nil || (in.Otomatis == nil && in.Absensi == nil) {
		fail(w, http.StatusBadRequest, "Permintaan tidak valid.")
		return
	}
	hidup := map[bool]string{true: "dinyalakan", false: "dimatikan"}
	simpan := func(kunci, label string, nilai bool) bool {
		v := "0"
		if nilai {
			v = "1"
		}
		if err := a.setPengaturan(r.Context(), kunci, v); err != nil {
			serverError(w, err)
			return false
		}
		a.catat(r, "ubah", "whatsapp", label+" "+hidup[nilai])
		return true
	}
	if in.Otomatis != nil && !simpan("wa_otomatis", "pengiriman otomatis", *in.Otomatis) {
		return
	}
	if in.Absensi != nil && !simpan("wa_absensi", "notifikasi siswa alfa", *in.Absensi) {
		return
	}
	ok(w, "Pengaturan WhatsApp disimpan", nil)
}

// POST /api/wa/uji — {"nomor": "0812..."} kirim pesan uji.
func (a *App) waUji(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Nomor string `json:"nomor"`
	}
	if err := decodeJSON(r, &in); err != nil {
		fail(w, http.StatusBadRequest, "Permintaan tidak valid.")
		return
	}
	if _, valid := nomorWA(in.Nomor); !valid {
		fail(w, http.StatusUnprocessableEntity, "Nomor WhatsApp tidak valid (contoh: 081234567890).")
		return
	}
	sekolah := a.namaSekolah(r.Context())
	terkirim, ket := a.kirimWA(r.Context(), "uji", "-", in.Nomor, "Pesan uji dari sistem "+strings.TrimSpace("sekolah "+sekolah)+". Bila Anda menerima pesan ini, WhatsApp otomatis sudah berfungsi.")
	a.catat(r, "uji kirim", "whatsapp", maskNomor(strings.TrimSpace(in.Nomor)))
	if !terkirim {
		fail(w, http.StatusBadGateway, ket)
		return
	}
	ok(w, "Pesan uji terkirim", nil)
}

// waHasil mengirim secara sinkron lalu meringkas hasilnya untuk respons API ("wa": {dikirim, keterangan}).
func (a *App) waHasil(ctx context.Context, jenis, nama, hp, pesan string) M {
	if !a.waSiap(ctx) {
		return M{"dikirim": false, "keterangan": "WhatsApp otomatis belum aktif."}
	}
	terkirim, ket := a.kirimWA(ctx, jenis, nama, hp, pesan)
	return M{"dikirim": terkirim, "keterangan": ket}
}
