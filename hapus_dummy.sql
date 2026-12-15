-- Menghapus SEMUA data dummy (guru NUPTK 99000..., siswa NISN 9000..., jadwal & nilainya, kelas 1B-4B dummy).
BEGIN;
-- Tabel tahap 1 (absensi & pengumuman) hanya dibersihkan bila sudah ada
DO $$
BEGIN
  IF to_regclass('catatan_siswa') IS NOT NULL THEN DELETE FROM catatan_siswa WHERE dibuat_oleh = 'Data dummy'; END IF;
  IF to_regclass('absensi_harian') IS NOT NULL THEN
    DELETE FROM absensi_harian WHERE id_siswa IN (SELECT id_siswa FROM siswa WHERE nisn LIKE '9000%');
  END IF;
  IF to_regclass('kegiatan') IS NOT NULL THEN DELETE FROM kegiatan WHERE deskripsi LIKE '[dummy]%'; END IF;
  IF to_regclass('prestasi') IS NOT NULL THEN DELETE FROM prestasi WHERE deskripsi LIKE '[dummy]%'; END IF;
  IF to_regclass('fasilitas') IS NOT NULL THEN DELETE FROM fasilitas WHERE deskripsi LIKE '[dummy]%'; END IF;
  IF to_regclass('ppdb_pendaftar') IS NOT NULL THEN DELETE FROM ppdb_pendaftar WHERE alamat LIKE '[dummy]%'; END IF;
  IF to_regclass('pengumuman') IS NOT NULL THEN
    DELETE FROM pengumuman WHERE dibuat_oleh = 'Data dummy';
  END IF;
END $$;
DELETE FROM rekap_nilai WHERE id_siswa IN (SELECT id_siswa FROM siswa WHERE nisn LIKE '9000%');
DELETE FROM jadwal WHERE guru_id IN (SELECT id_guru FROM guru WHERE nuptk LIKE '99000%');
DELETE FROM siswa WHERE nisn LIKE '9000%';
DELETE FROM kelas WHERE nama_kelas IN ('1B','2B','3B','4B')
  AND wali_kelas IN (SELECT nama_guru FROM guru WHERE nuptk LIKE '99000%')
  AND NOT EXISTS (SELECT 1 FROM siswa s WHERE s.id_kelas = kelas.id_kelas)
  AND NOT EXISTS (SELECT 1 FROM jadwal j WHERE j.kelas_id = kelas.id_kelas);
DELETE FROM guru WHERE nuptk LIKE '99000%';
COMMIT;
