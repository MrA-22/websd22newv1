-- DATA DUMMY tahap 4: catatan wali kelas untuk beberapa siswa dummy.
-- Jalankan SETELAH seed_dummy.sql dan setelah API Go tahap 4 dijalankan sekali (tabel dibuat otomatis).
BEGIN;
DELETE FROM catatan_siswa WHERE dibuat_oleh = 'Data dummy';

INSERT INTO catatan_siswa (id_siswa, isi, dibuat_oleh, peran)
SELECT s.id_siswa, c.isi, 'Data dummy', 'guru'
FROM siswa s
JOIN (VALUES
  ('9000000001', 'Ananda aktif bertanya dan cepat memahami materi. Mohon terus didampingi membaca di rumah.'),
  ('9000000002', 'Perlu lebih teliti saat mengerjakan soal hitungan. Latihan singkat setiap hari akan sangat membantu.'),
  ('9000000009', 'Perkembangan belajar sangat baik bulan ini. Pertahankan kebiasaan belajarnya.'),
  ('9000000017', 'Ananda sering terlambat datang. Mohon bantuan Bapak/Ibu agar berangkat lebih pagi.')
) AS c(nisn, isi) ON c.nisn = s.nisn;
COMMIT;

SELECT COUNT(*) AS catatan FROM catatan_siswa WHERE dibuat_oleh = 'Data dummy';
