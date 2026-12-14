-- DATA DUMMY tahap 3: kegiatan kalender, prestasi, fasilitas, visi/misi, pengaturan PPDB, dan beberapa pendaftar.
-- Jalankan SETELAH API tahap 3 menyala sekali (tabel dibuat otomatis). Aman dijalankan ulang.
-- Visi/misi/sejarah dan pengaturan PPDB hanya diisi bila belum ada (tidak menimpa isian Anda).
BEGIN;

INSERT INTO pengaturan (kunci, nilai) VALUES
  ('profil_visi', 'Terwujudnya peserta didik yang beriman, cerdas, berkarakter, dan berprestasi.'),
  ('profil_misi', E'Menanamkan nilai iman, takwa, dan akhlak mulia.\nMengembangkan pembelajaran yang aktif, kreatif, dan menyenangkan.\nMembiasakan budaya disiplin, bersih, dan gotong royong.\nMenumbuhkan prestasi akademik dan nonakademik.'),
  ('profil_sejarah', 'Sekolah ini berdiri untuk melayani pendidikan dasar bagi masyarakat sekitar dan terus berkembang dari tahun ke tahun. (Teks contoh, silakan ganti.)'),
  ('ppdb_buka', '1'),
  ('ppdb_tahun', EXTRACT(YEAR FROM CURRENT_DATE)::text),
  ('ppdb_info', E'Pendaftaran dibuka sampai kuota terpenuhi.\nBerkas yang dibawa saat verifikasi: akta kelahiran, kartu keluarga, dan pas foto 3x4. (Teks contoh.)')
ON CONFLICT (kunci) DO NOTHING;

DELETE FROM kegiatan WHERE deskripsi LIKE '%[dummy]';
INSERT INTO kegiatan (judul, deskripsi, jenis, mulai, selesai, lokasi) VALUES
  ('Upacara Bendera', 'Seluruh siswa mengenakan seragam lengkap. [dummy]', 'kegiatan', date_trunc('month', CURRENT_DATE)::date + 13, NULL, 'Lapangan sekolah'),
  ('Penilaian Tengah Semester', 'Jadwal per kelas dibagikan wali kelas. [dummy]', 'ujian', date_trunc('month', CURRENT_DATE)::date + 16, date_trunc('month', CURRENT_DATE)::date + 20, 'Ruang kelas'),
  ('Rapat Orang Tua', 'Pembagian laporan belajar dan diskusi program sekolah. [dummy]', 'rapat', date_trunc('month', CURRENT_DATE)::date + 24, NULL, 'Aula'),
  ('Libur Akhir Semester', 'Pembelajaran dimulai kembali sesuai kalender pendidikan. [dummy]', 'libur', date_trunc('month', CURRENT_DATE)::date + 26, date_trunc('month', CURRENT_DATE)::date + 40, NULL),
  ('Lomba Kebersihan Kelas', 'Penilaian kebersihan dan kerapian antarkelas. [dummy]', 'kegiatan', date_trunc('month', CURRENT_DATE)::date + 8, NULL, 'Seluruh kelas');

DELETE FROM prestasi WHERE deskripsi LIKE '%[dummy]';
INSERT INTO prestasi (judul, tingkat, tahun, peraih, deskripsi) VALUES
  ('Juara 1 Lomba Cerdas Cermat', 'Kecamatan', EXTRACT(YEAR FROM CURRENT_DATE)::int, 'Tim kelas 5', '[dummy]'),
  ('Juara 2 Lomba Menyanyi Solo', 'Kabupaten/Kota', EXTRACT(YEAR FROM CURRENT_DATE)::int - 1, 'Siswa kelas 4', '[dummy]'),
  ('Juara Harapan 1 Olimpiade Matematika', 'Provinsi', EXTRACT(YEAR FROM CURRENT_DATE)::int - 2, 'Siswa kelas 6', '[dummy]');

DELETE FROM fasilitas WHERE deskripsi LIKE '%[dummy]';
INSERT INTO fasilitas (nama, deskripsi, foto) VALUES
  ('Perpustakaan', 'Koleksi buku bacaan dan pelajaran dengan ruang baca yang nyaman. [dummy]', NULL),
  ('Lapangan Olahraga', 'Dipakai untuk upacara, senam, dan olahraga. [dummy]', NULL),
  ('Musala', 'Tempat ibadah dan kegiatan keagamaan siswa. [dummy]', NULL);

DELETE FROM ppdb_pendaftar WHERE nomor LIKE 'PPDB-DUMMY-%';
INSERT INTO ppdb_pendaftar (nomor, tahun, nama, nisn, tempat_lahir, tgl_lahir, jenis_kelamin, alamat, asal_sekolah, nama_ortu, hp_ortu, status, catatan) VALUES
  ('PPDB-DUMMY-0001', EXTRACT(YEAR FROM CURRENT_DATE)::text, 'Calon Siswa Satu', NULL, 'Manokwari', '2019-03-14', 'L', 'Jl. Contoh No. 1', 'TK Contoh', 'Orang Tua Satu', '081200000001', 'menunggu', NULL),
  ('PPDB-DUMMY-0002', EXTRACT(YEAR FROM CURRENT_DATE)::text, 'Calon Siswa Dua', NULL, 'Manokwari', '2019-07-02', 'P', 'Jl. Contoh No. 2', NULL, 'Orang Tua Dua', '081200000002', 'diverifikasi', 'Berkas lengkap, menunggu pengumuman.'),
  ('PPDB-DUMMY-0003', EXTRACT(YEAR FROM CURRENT_DATE)::text, 'Calon Siswa Tiga', '9100000003', 'Sorong', '2019-01-20', 'P', 'Jl. Contoh No. 3', 'TK Contoh', 'Orang Tua Tiga', '081200000003', 'diterima', 'Silakan daftar ulang sesuai jadwal dari sekolah.'),
  ('PPDB-DUMMY-0004', EXTRACT(YEAR FROM CURRENT_DATE)::text, 'Calon Siswa Empat', NULL, 'Manokwari', '2018-11-30', 'L', 'Jl. Contoh No. 4', NULL, 'Orang Tua Empat', '081200000004', 'ditolak', 'Kuota terpenuhi.');

COMMIT;
