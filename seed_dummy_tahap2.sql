-- DATA DUMMY tahap 2: pecah nilai siswa dummy menjadi Tugas/UTS/UAS (bobot 30/30/40) dan hitung nilai akhirnya.
-- Jalankan SETELAH seed_dummy.sql (boleh sebelum/sesudah API tahap 2 dijalankan).
BEGIN;
ALTER TABLE rekap_nilai ADD COLUMN IF NOT EXISTS nilai_tugas INT;
ALTER TABLE rekap_nilai ADD COLUMN IF NOT EXISTS nilai_uts INT;
ALTER TABLE rekap_nilai ADD COLUMN IF NOT EXISTS nilai_uas INT;

UPDATE rekap_nilai n
SET nilai_tugas = x.t, nilai_uts = x.u, nilai_uas = x.a,
    nilai = ROUND(x.t * 0.3 + x.u * 0.3 + x.a * 0.4)
FROM (
  SELECT r.id,
         LEAST(100, GREATEST(0, r.nilai + (abs(hashtext(r.id::text || 't')) % 11) - 5)) AS t,
         LEAST(100, GREATEST(0, r.nilai + (abs(hashtext(r.id::text || 'u')) % 11) - 5)) AS u,
         LEAST(100, GREATEST(0, r.nilai + (abs(hashtext(r.id::text || 'a')) % 11) - 5)) AS a
  FROM rekap_nilai r
  WHERE r.id_siswa IN (SELECT id_siswa FROM siswa WHERE nisn LIKE '9000%')
) x
WHERE n.id = x.id;
COMMIT;

SELECT COUNT(*) AS nilai_dengan_komponen FROM rekap_nilai WHERE nilai_tugas IS NOT NULL;
