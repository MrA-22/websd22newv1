package main

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"log"
	"strings"
	"time"
)

// Pesan WhatsApp otomatis untuk orang tua siswa aktif:
//   - siswa tercatat ALFA hari ini  → satu pesan ke orang tua (setelah jeda graceAlfa dan hanya bila masih alfa)
//   - pengumuman yang dicentang "kirim ke WhatsApp" → disiarkan bertahap ke seluruh nomor orang tua yang valid

// graceAlfa: jeda sebelum pesan alfa dikirim, supaya salah klik guru yang cepat dikoreksi tidak sampai ke orang tua.
var graceAlfa = 3 * time.Minute

var (
	namaHari    = [...]string{"Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"}
	namaBulanID = [...]string{"Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"}
)

func tanggalIndonesia(t time.Time) string {
	return fmt.Sprintf("%s, %d %s %d", namaHari[t.Weekday()], t.Day(), namaBulanID[t.Month()-1], t.Year())
}

func (a *App) pengaturanMati(ctx context.Context, kunci string) bool {
	p, err := a.ambilPengaturan(ctx, kunci)
	return err == nil && p[kunci] == "0"
}

func pesanAlfa(nama, kelas, sekolah string, t time.Time) string {
	var b strings.Builder
	fmt.Fprintf(&b, "Yth. Orang tua/wali dari %s", nama)
	if kelas != "" {
		b.WriteString(" (kelas " + kelas + ")")
	}
	b.WriteString(",\n\n")
	b.WriteString("Ananda tercatat *tidak hadir tanpa keterangan (alfa)* pada " + tanggalIndonesia(t))
	if sekolah != "" {
		b.WriteString(" di " + sekolah)
	}
	b.WriteString(".\nBila ananda sakit atau berizin, mohon kabari wali kelas. Terima kasih.")
	return b.String()
}

// waAlfa dijalankan di latar belakang setelah absensi hari ini disimpan.
func (a *App) waAlfa(tanggal string, ids []int64) {
	time.Sleep(graceAlfa)
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Minute)
	defer cancel()
	if !a.waSiap(ctx) || a.pengaturanMati(ctx, "wa_absensi") {
		return
	}
	t, err := time.Parse("2006-01-02", tanggal)
	if err != nil {
		return
	}
	sekolah := a.namaSekolah(ctx)
	for _, id := range ids {
		var nama, hp, kelas string
		err := a.db.QueryRowContext(ctx, `SELECT s.nama_siswa, COALESCE(s.nohp_ortu,''), COALESCE(k.nama_kelas,'')
			FROM absensi_harian ab JOIN siswa s ON s.id_siswa = ab.id_siswa LEFT JOIN kelas k ON k.id_kelas = s.id_kelas
			WHERE ab.id_siswa = $1 AND ab.tanggal = $2::date AND ab.status = 'alfa'`, id, tanggal).Scan(&nama, &hp, &kelas)
		if errors.Is(err, sql.ErrNoRows) {
			continue // status sudah dikoreksi guru
		}
		if err != nil {
			log.Printf("wa alfa: %v", err)
			continue
		}
		if a.waTerlaluSering(ctx, "absensi-alfa", hp) {
			continue
		}
		a.kirimWA(ctx, "absensi-alfa", nama, hp, pesanAlfa(nama, kelas, sekolah, t))
		time.Sleep(1500 * time.Millisecond)
	}
}

// ---------- pengumuman ke seluruh orang tua ----------

func pesanPengumuman(judul, isi, sekolah string, penting bool) string {
	rs := []rune(isi)
	if len(rs) > 3500 {
		isi = string(rs[:3500]) + "…\n(selengkapnya di situs sekolah)"
	}
	var b strings.Builder
	if penting {
		b.WriteString("[PENTING] ")
	}
	b.WriteString("*" + judul + "*\n\n" + isi)
	if sekolah != "" {
		b.WriteString("\n\n— " + sekolah)
	}
	return b.String()
}

// kumpulNomor menormalkan dan membuang duplikat (kakak-adik sering memakai nomor orang tua yang sama).
func kumpulNomor(mentah []string) (valid []string, tidakValid int) {
	seen := map[string]bool{}
	for _, m := range mentah {
		if strings.TrimSpace(m) == "" {
			continue
		}
		n, ok := nomorWA(m)
		if !ok {
			tidakValid++
			continue
		}
		if !seen[n] {
			seen[n] = true
			valid = append(valid, n)
		}
	}
	return valid, tidakValid
}

// nomorOrtuSemua mengambil nomor orang tua seluruh siswa.
func (a *App) nomorOrtuSemua(ctx context.Context) ([]string, int, error) {
	rows, err := a.db.QueryContext(ctx, `SELECT COALESCE(nohp_ortu,'') FROM siswa`)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()
	var mentah []string
	for rows.Next() {
		var n string
		if err := rows.Scan(&n); err != nil {
			return nil, 0, err
		}
		mentah = append(mentah, n)
	}
	if err := rows.Err(); err != nil {
		return nil, 0, err
	}
	valid, tidak := kumpulNomor(mentah)
	return valid, tidak, nil
}

// waSiarkan mengirim satu pesan ke banyak nomor secara bertahap (20 nomor per permintaan, Fonnte memberi jeda 3 detik antarpesan).
// Dijalankan di latar belakang; hasil tiap nomor dicatat di notifikasi_wa.
func (a *App) waSiarkan(jenis, pesan string, nomor []string) {
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Minute)
	defer cancel()
	const ukuranBatch = 20
	for i := 0; i < len(nomor); i += ukuranBatch {
		batch := nomor[i:min(i+ukuranBatch, len(nomor))]
		err := a.kirimFonnteBanyak(ctx, batch, pesan, "3")
		status, ket := "terkirim", ""
		if err != nil {
			status, ket = "gagal", err.Error()
		}
		for _, n := range batch {
			a.catatWA(ctx, jenis, "orang tua", n, status, ket)
		}
		if err != nil && (strings.Contains(ket, "Token") || strings.Contains(ket, "terhubung") || strings.Contains(ket, "Kuota")) {
			log.Printf("siarkan %s dihentikan: %s", jenis, ket)
			return // kegagalan permanen: tidak ada gunanya melanjutkan batch berikutnya
		}
		time.Sleep(time.Second)
	}
}
