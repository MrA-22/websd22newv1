-- Menghapus data dummy tahap 3 saja (kegiatan, prestasi, fasilitas, pendaftar PPDB dummy).
-- Visi/misi/sejarah dan pengaturan PPDB TIDAK dihapus karena bisa saja sudah Anda ubah; kosongkan lewat menu Halaman Profil / PPDB Online.
-- Jalankan juga hapus_dummy.sql bila ingin membersihkan data dummy tahap 1-2.
BEGIN;
DELETE FROM kegiatan WHERE deskripsi LIKE '%[dummy]';
DELETE FROM prestasi WHERE deskripsi LIKE '%[dummy]';
DELETE FROM fasilitas WHERE deskripsi LIKE '%[dummy]';
DELETE FROM ppdb_berkas WHERE id_pendaftar IN (SELECT id FROM ppdb_pendaftar WHERE nomor LIKE 'PPDB-DUMMY-%');
DELETE FROM ppdb_pendaftar WHERE nomor LIKE 'PPDB-DUMMY-%';
COMMIT;
