-- =====================================================================
-- DATA DUMMY web-sd22 (PostgreSQL / Supabase SQL Editor)
-- Isi: 9 guru (2 guru Bahasa Inggris), 4 kelas (1B-4B), 8 mapel, 32 siswa,
--      jadwal 5 hari x 6 jam per kelas (TANPA bentrok), dan nilai semua siswa x semua mapel.
-- Aman dijalankan berulang (data dummy lama dibersihkan dulu). Penanda dummy:
--   guru  : NUPTK diawali 99000   |   siswa : NISN diawali 9000
-- Login guru dummy : username = NUPTK (mis. 9900000000000001) atau nama, sandi = NUPTK yang sama.
-- Login orang tua  : NISN (mis. 9000000001), sandi = tanggal lahir anak DDMMYYYY.
-- Hapus semua dummy : jalankan hapus_dummy.sql
-- =====================================================================
BEGIN;

-- Pengaman: kelas 1B-4B tidak boleh sudah dipakai data asli
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM kelas k
    WHERE k.nama_kelas IN ('1B','2B','3B','4B')
      AND (EXISTS (SELECT 1 FROM siswa s WHERE s.id_kelas = k.id_kelas AND s.nisn NOT LIKE '9000%')
           OR EXISTS (SELECT 1 FROM jadwal j WHERE j.kelas_id = k.id_kelas
                      AND j.guru_id NOT IN (SELECT id_guru FROM guru WHERE nuptk LIKE '99000%')))
  ) THEN
    RAISE EXCEPTION 'Kelas 1B-4B sudah dipakai data asli. Ganti nama kelas dummy di skrip ini.';
  END IF;
END $$;

-- 0) bersihkan sisa dummy sebelumnya
DELETE FROM rekap_nilai WHERE id_siswa IN (SELECT id_siswa FROM siswa WHERE nisn LIKE '9000%');
DELETE FROM jadwal WHERE guru_id IN (SELECT id_guru FROM guru WHERE nuptk LIKE '99000%')
                      OR kelas_id IN (SELECT id_kelas FROM kelas WHERE nama_kelas IN ('1B','2B','3B','4B'));
DELETE FROM siswa WHERE nisn LIKE '9000%';
DELETE FROM guru WHERE nuptk LIKE '99000%';

-- 1) mapel (hanya yang belum ada)
INSERT INTO mapel (mapel)
SELECT t.v FROM (VALUES ('Matematika'),('Bahasa Indonesia'),('Bahasa Inggris'),('IPA'),('IPS'),('PKN'),('Seni Budaya'),('PJOK')) AS t(v)
WHERE NOT EXISTS (SELECT 1 FROM mapel WHERE mapel.mapel = t.v);

-- 2) kelas (hanya yang belum ada)
INSERT INTO kelas (nama_kelas)
SELECT t.v FROM (VALUES ('1B'),('2B'),('3B'),('4B')) AS t(v)
WHERE NOT EXISTS (SELECT 1 FROM kelas WHERE kelas.nama_kelas = t.v);

-- 3) guru (kolom password dikosongkan → sandi awal = NUPTK)
INSERT INTO guru (nuptk, nama_guru, tgll_guru, mengajar, alamat_guru, nohp_guru, foto_guru, jabatan) VALUES
  ('9900000000000001', 'Siti Rahmawati, S.Pd.', '1985-04-12', 'Matematika', 'Jl. Pendidikan No. 1, Parepare', '081234560001', '', 'Guru'),
  ('9900000000000002', 'Budi Santoso, S.Pd.', '1983-09-23', 'Bahasa Indonesia', 'Jl. Pendidikan No. 2, Parepare', '081234560002', '', 'Guru'),
  ('9900000000000003', 'Maya Lestari, S.Pd.', '1990-01-15', 'Bahasa Inggris', 'Jl. Pendidikan No. 3, Parepare', '081234560003', '', 'Guru'),
  ('9900000000000004', 'Rudi Hartono, S.Pd.', '1988-06-30', 'Bahasa Inggris', 'Jl. Pendidikan No. 4, Parepare', '081234560004', '', 'Guru'),
  ('9900000000000005', 'Dewi Anggraini, S.Pd.', '1987-11-05', 'IPA', 'Jl. Pendidikan No. 5, Parepare', '081234560005', '', 'Guru'),
  ('9900000000000006', 'Ahmad Fauzi, S.Pd.', '1984-02-18', 'IPS', 'Jl. Pendidikan No. 6, Parepare', '081234560006', '', 'Guru'),
  ('9900000000000007', 'Nurhaliza, S.Pd.I', '1991-08-09', 'PKN', 'Jl. Pendidikan No. 7, Parepare', '081234560007', '', 'Guru'),
  ('9900000000000008', 'Andi Mappanyukki, S.Sn.', '1986-12-27', 'Seni Budaya', 'Jl. Pendidikan No. 8, Parepare', '081234560008', '', 'Guru'),
  ('9900000000000009', 'Hendra Wijaya, S.Or.', '1989-03-14', 'PJOK', 'Jl. Pendidikan No. 9, Parepare', '081234560009', '', 'Guru');

-- 4) wali kelas
UPDATE kelas SET wali_kelas = 'Siti Rahmawati, S.Pd.' WHERE nama_kelas = '1B';
UPDATE kelas SET wali_kelas = 'Budi Santoso, S.Pd.' WHERE nama_kelas = '2B';
UPDATE kelas SET wali_kelas = 'Maya Lestari, S.Pd.' WHERE nama_kelas = '3B';
UPDATE kelas SET wali_kelas = 'Rudi Hartono, S.Pd.' WHERE nama_kelas = '4B';

-- 5) siswa (8 per kelas)
INSERT INTO siswa (nisn, nama_siswa, tgll_siswa, alamat, nohp_ortu, foto_siswa, id_kelas)
SELECT v.nisn, v.nama, v.tgl::date, v.alamat, v.hp, '', k.id_kelas
FROM (VALUES
  ('9000000001', 'Ahmad Rizky', '2018-02-04', 'Jl. Melati No. 1, Parepare', '085200000001', '1B'),
  ('9000000002', 'Aisyah Putri', '2018-03-07', 'Jl. Melati No. 2, Parepare', '085200000002', '1B'),
  ('9000000003', 'Budi Pratama', '2018-04-10', 'Jl. Melati No. 3, Parepare', '085200000003', '1B'),
  ('9000000004', 'Bella Safitri', '2018-05-13', 'Jl. Melati No. 4, Parepare', '085200000004', '1B'),
  ('9000000005', 'Candra Wijaya', '2018-06-16', 'Jl. Melati No. 5, Parepare', '085200000005', '1B'),
  ('9000000006', 'Citra Dewi', '2018-07-19', 'Jl. Melati No. 6, Parepare', '085200000006', '1B'),
  ('9000000007', 'Dimas Saputra', '2018-08-22', 'Jl. Melati No. 7, Parepare', '085200000007', '1B'),
  ('9000000008', 'Dinda Maharani', '2018-09-25', 'Jl. Melati No. 8, Parepare', '085200000008', '1B'),
  ('9000000009', 'Ahmad Alfarizi', '2017-10-01', 'Jl. Melati No. 9, Parepare', '085200000009', '2B'),
  ('9000000010', 'Aisyah Alfarizi', '2017-11-04', 'Jl. Melati No. 10, Parepare', '085200000010', '2B'),
  ('9000000011', 'Budi Alfarizi', '2017-12-07', 'Jl. Melati No. 11, Parepare', '085200000011', '2B'),
  ('9000000012', 'Bella Alfarizi', '2017-01-10', 'Jl. Melati No. 12, Parepare', '085200000012', '2B'),
  ('9000000013', 'Candra Alfarizi', '2017-02-13', 'Jl. Melati No. 13, Parepare', '085200000013', '2B'),
  ('9000000014', 'Citra Alfarizi', '2017-03-16', 'Jl. Melati No. 14, Parepare', '085200000014', '2B'),
  ('9000000015', 'Dimas Alfarizi', '2017-04-19', 'Jl. Melati No. 15, Parepare', '085200000015', '2B'),
  ('9000000016', 'Dinda Alfarizi', '2017-05-22', 'Jl. Melati No. 16, Parepare', '085200000016', '2B'),
  ('9000000017', 'Ahmad Kusuma', '2016-06-25', 'Jl. Melati No. 17, Parepare', '085200000017', '3B'),
  ('9000000018', 'Aisyah Kusuma', '2016-07-01', 'Jl. Melati No. 18, Parepare', '085200000018', '3B'),
  ('9000000019', 'Budi Kusuma', '2016-08-04', 'Jl. Melati No. 19, Parepare', '085200000019', '3B'),
  ('9000000020', 'Bella Kusuma', '2016-09-07', 'Jl. Melati No. 20, Parepare', '085200000020', '3B'),
  ('9000000021', 'Candra Kusuma', '2016-10-10', 'Jl. Melati No. 21, Parepare', '085200000021', '3B'),
  ('9000000022', 'Citra Kusuma', '2016-11-13', 'Jl. Melati No. 22, Parepare', '085200000022', '3B'),
  ('9000000023', 'Dimas Kusuma', '2016-12-16', 'Jl. Melati No. 23, Parepare', '085200000023', '3B'),
  ('9000000024', 'Dinda Kusuma', '2016-01-19', 'Jl. Melati No. 24, Parepare', '085200000024', '3B'),
  ('9000000025', 'Ahmad Hidayat', '2015-02-22', 'Jl. Melati No. 25, Parepare', '085200000025', '4B'),
  ('9000000026', 'Aisyah Hidayat', '2015-03-25', 'Jl. Melati No. 26, Parepare', '085200000026', '4B'),
  ('9000000027', 'Budi Hidayat', '2015-04-01', 'Jl. Melati No. 27, Parepare', '085200000027', '4B'),
  ('9000000028', 'Bella Hidayat', '2015-05-04', 'Jl. Melati No. 28, Parepare', '085200000028', '4B'),
  ('9000000029', 'Candra Hidayat', '2015-06-07', 'Jl. Melati No. 29, Parepare', '085200000029', '4B'),
  ('9000000030', 'Citra Hidayat', '2015-07-10', 'Jl. Melati No. 30, Parepare', '085200000030', '4B'),
  ('9000000031', 'Dimas Hidayat', '2015-08-13', 'Jl. Melati No. 31, Parepare', '085200000031', '4B'),
  ('9000000032', 'Dinda Hidayat', '2015-09-16', 'Jl. Melati No. 32, Parepare', '085200000032', '4B')
) AS v(nisn, nama, tgl, alamat, hp, kelas)
JOIN kelas k ON k.nama_kelas = v.kelas;

-- 6) nilai: semua siswa dummy x 8 mapel (60-100, tetap untuk siswa & mapel yang sama)
INSERT INTO rekap_nilai (id_siswa, id_kelas, id_mapel, nilai, created_at, updated_at)
SELECT s.id_siswa, s.id_kelas, m.id_mapel, 60 + (abs(hashtext(s.nisn || m.mapel)) % 41), NOW(), NOW()
FROM siswa s CROSS JOIN mapel m
WHERE s.nisn LIKE '9000%' AND m.mapel IN ('Matematika','Bahasa Indonesia','Bahasa Inggris','IPA','IPS','PKN','Seni Budaya','PJOK');

-- 7) jadwal: 4 kelas x 5 hari x 6 jam. Pada hari & jam yang sama, tiap kelas mendapat mapel BERBEDA
--    (rotasi), sehingga tidak ada guru yang mengajar di dua kelas sekaligus.
--    Bahasa Inggris: guru Maya untuk kelas 1B-2B, guru Rudi untuk kelas 3B-4B.
INSERT INTO jadwal (kelas_id, hari, mapel_id, guru_id, jam_mulai, jam_selesai, created_at, updated_at)
SELECT k.id_kelas, d.hari, m.id_mapel, g.id_guru, s.mulai::time, s.selesai::time, NOW(), NOW()
FROM (VALUES ('1B',0),('2B',1),('3B',2),('4B',3)) AS kk(nama, kidx)
JOIN kelas k ON k.nama_kelas = kk.nama
CROSS JOIN (VALUES ('Senin',0),('Selasa',1),('Rabu',2),('Kamis',3),('Jumat',4)) AS d(hari, didx)
CROSS JOIN (VALUES ('07:30','08:10',0),('08:10','08:50',1),('08:50','09:30',2),('10:30','11:10',3),('11:10','11:50',4),('11:50','12:30',5)) AS s(mulai, selesai, sidx)
JOIN (VALUES (0,'Matematika'),(1,'Bahasa Indonesia'),(2,'Bahasa Inggris'),(3,'IPA'),(4,'IPS'),(5,'PKN'),(6,'Seni Budaya'),(7,'PJOK')) AS mm(midx, mapel) ON mm.midx = ((kk.kidx + d.didx + s.sidx) % 8)
JOIN mapel m ON m.mapel = mm.mapel
JOIN guru g ON g.nuptk LIKE '99000%' AND g.mengajar = mm.mapel
           AND (mm.mapel <> 'Bahasa Inggris'
                OR g.nuptk = CASE WHEN kk.kidx < 2 THEN '9900000000000003' ELSE '9900000000000004' END);

COMMIT;

-- Pemeriksaan cepat (hasil yang diharapkan: 9 | 32 | 120 | 256 | 0)
SELECT
  (SELECT COUNT(*) FROM guru  WHERE nuptk LIKE '99000%') AS guru,
  (SELECT COUNT(*) FROM siswa WHERE nisn  LIKE '9000%')  AS siswa,
  (SELECT COUNT(*) FROM jadwal WHERE guru_id IN (SELECT id_guru FROM guru WHERE nuptk LIKE '99000%')) AS jadwal,
  (SELECT COUNT(*) FROM rekap_nilai WHERE id_siswa IN (SELECT id_siswa FROM siswa WHERE nisn LIKE '9000%')) AS nilai,
  (SELECT COUNT(*) FROM (
      SELECT a.id FROM jadwal a JOIN jadwal b ON a.id < b.id AND a.guru_id = b.guru_id AND a.hari = b.hari
        AND a.jam_mulai < b.jam_selesai AND a.jam_selesai > b.jam_mulai
      WHERE a.guru_id IN (SELECT id_guru FROM guru WHERE nuptk LIKE '99000%')) x) AS guru_bentrok;
