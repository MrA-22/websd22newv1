-- DATA DUMMY tahap 1: absensi 4 minggu terakhir + 3 pengumuman.
-- Jalankan SETELAH seed_dummy.sql dan SETELAH API Go dijalankan sekali (tabel dibuat otomatis saat API start).
BEGIN;

DELETE FROM absensi_harian WHERE id_siswa IN (SELECT id_siswa FROM siswa WHERE nisn LIKE '9000%');
DELETE FROM pengumuman WHERE dibuat_oleh = 'Data dummy';

-- Hari Senin-Jumat selama 28 hari terakhir. ~3% sakit, ~3% izin, ~1% alfa, sisanya hadir.
INSERT INTO absensi_harian (id_siswa, id_kelas, tanggal, status, keterangan, dicatat_oleh)
SELECT s.id_siswa, s.id_kelas, d::date,
  CASE WHEN abs(hashtext(s.nisn || d::text)) % 100 < 3 THEN 'sakit'
       WHEN abs(hashtext(s.nisn || d::text)) % 100 < 6 THEN 'izin'
       WHEN abs(hashtext(s.nisn || d::text)) % 100 < 7 THEN 'alfa'
       ELSE 'hadir' END,
  NULL, 'Data dummy'
FROM siswa s
CROSS JOIN generate_series(CURRENT_DATE - 28, CURRENT_DATE, interval '1 day') AS d
WHERE s.nisn LIKE '9000%' AND EXTRACT(ISODOW FROM d) < 6
ON CONFLICT (id_siswa, tanggal) DO NOTHING;

INSERT INTO pengumuman (judul, isi, target, penting, berlaku_sampai, dibuat_oleh) VALUES
 ('Rapat Orang Tua Murid', E'Diundang seluruh orang tua/wali murid pada hari Sabtu pukul 09.00 WITA di aula sekolah.\nAgenda: evaluasi belajar semester dan rencana kegiatan.', 'orangtua', TRUE, CURRENT_DATE + 14, 'Data dummy'),
 ('Pengisian Nilai Semester', E'Bapak/Ibu guru diharapkan menyelesaikan input nilai paling lambat akhir pekan ini.', 'guru', FALSE, CURRENT_DATE + 10, 'Data dummy'),
 ('Selamat Datang di Website Baru', E'Website sekolah kini lebih cepat dan dilengkapi absensi, jadwal, serta portal orang tua.', 'semua', FALSE, NULL, 'Data dummy');

COMMIT;

-- Pemeriksaan: absensi (≈ 32 siswa x 20 hari) | pengumuman
SELECT (SELECT COUNT(*) FROM absensi_harian WHERE dicatat_oleh = 'Data dummy') AS absensi,
       (SELECT COUNT(*) FROM pengumuman WHERE dibuat_oleh = 'Data dummy') AS pengumuman;
