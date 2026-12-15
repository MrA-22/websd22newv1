-- DATA DUMMY tahap 3: kalender kegiatan, profil sekolah (visi/misi/sejarah), prestasi, fasilitas, pengaturan & pendaftar PPDB.
-- Jalankan SETELAH API Go tahap 3 dijalankan sekali (tabel dibuat otomatis). Aman diulang (data dummy lama dibersihkan dulu).
-- Album tidak di-seed karena butuh file foto — buat lewat menu Album Galeri.
BEGIN;

DELETE FROM kegiatan WHERE deskripsi LIKE '[dummy]%';
DELETE FROM prestasi WHERE deskripsi LIKE '[dummy]%';
DELETE FROM fasilitas WHERE deskripsi LIKE '[dummy]%';
DELETE FROM ppdb_pendaftar WHERE alamat LIKE '[dummy]%';

-- Kegiatan (tanggal relatif terhadap hari ini supaya selalu tampil di kalender)
INSERT INTO kegiatan (judul, deskripsi, lokasi, kategori, tanggal_mulai, tanggal_selesai) VALUES
 ('Upacara Bendera Hari Senin', '[dummy] Upacara rutin seluruh siswa dan guru.', 'Lapangan sekolah', 'kegiatan', CURRENT_DATE + 1, NULL),
 ('Rapat Dewan Guru', '[dummy] Evaluasi pembelajaran dan persiapan ujian.', 'Ruang guru', 'rapat', CURRENT_DATE + 3, NULL),
 ('Lomba Kebersihan Kelas', '[dummy] Penilaian kebersihan dan kerapian antar kelas.', 'Seluruh kelas', 'kegiatan', CURRENT_DATE + 5, CURRENT_DATE + 7),
 ('Ujian Tengah Semester (UTS)', '[dummy] Ujian tertulis seluruh mata pelajaran.', 'Ruang kelas', 'ujian', CURRENT_DATE + 10, CURRENT_DATE + 14),
 ('Libur Nasional', '[dummy] Hari libur nasional, tidak ada kegiatan belajar.', NULL, 'libur', CURRENT_DATE + 16, NULL),
 ('Pertemuan Orang Tua Murid', '[dummy] Pembagian laporan perkembangan dan diskusi dengan wali kelas.', 'Aula sekolah', 'rapat', CURRENT_DATE + 20, NULL),
 ('Pentas Seni dan Budaya', '[dummy] Penampilan tari, musik, dan drama dari siswa.', 'Aula sekolah', 'kegiatan', CURRENT_DATE + 27, NULL),
 ('Ujian Akhir Semester (UAS)', '[dummy] Ujian akhir semester seluruh kelas.', 'Ruang kelas', 'ujian', CURRENT_DATE + 40, CURRENT_DATE + 46),
 ('Libur Semester', '[dummy] Libur pergantian semester.', NULL, 'libur', CURRENT_DATE + 50, CURRENT_DATE + 64),
 ('Rapat Orientasi Tahun Ajaran Baru', '[dummy] Persiapan tahun ajaran baru.', 'Ruang guru', 'rapat', CURRENT_DATE - 6, NULL);

-- Profil sekolah (teks disimpan di tabel pengaturan)
INSERT INTO pengaturan (kunci, nilai) VALUES
 ('profil_visi', 'Terwujudnya peserta didik yang beriman, cerdas, berkarakter, dan berprestasi.'),
 ('profil_misi', E'Menanamkan nilai keimanan dan akhlak mulia\nMelaksanakan pembelajaran yang aktif, kreatif, dan menyenangkan\nMengembangkan bakat dan minat peserta didik\nMenciptakan lingkungan sekolah yang bersih, aman, dan nyaman\nMenjalin kerja sama yang baik dengan orang tua dan masyarakat'),
 ('profil_sejarah', E'Sekolah ini berdiri sebagai wujud komitmen masyarakat setempat untuk menyediakan pendidikan dasar yang berkualitas.\nDari tahun ke tahun, sekolah terus berkembang dalam sarana, tenaga pendidik, dan prestasi peserta didik.')
ON CONFLICT (kunci) DO UPDATE SET nilai = EXCLUDED.nilai;

INSERT INTO prestasi (judul, tingkat, tahun, peraih, deskripsi) VALUES
 ('Juara 1 Lomba Cerdas Cermat', 'Kota', '2026', 'Tim Kelas 5', '[dummy] Lomba cerdas cermat antar sekolah dasar tingkat kota.'),
 ('Juara 2 Lomba Pidato Bahasa Inggris', 'Provinsi', '2026', 'Aisyah Putri', '[dummy] Kategori siswa kelas atas.'),
 ('Juara Harapan 1 Olimpiade Matematika', 'Kota', '2025', 'Budi Pratama', '[dummy] Olimpiade sains tingkat kota.'),
 ('Juara 3 Lomba Senam Kreasi', 'Kecamatan', '2025', 'Tim Senam Sekolah', '[dummy] Lomba senam kreasi antar sekolah.'),
 ('Sekolah Adiwiyata', 'Kota', '2024', 'Sekolah', '[dummy] Penghargaan sekolah peduli lingkungan.');

INSERT INTO fasilitas (nama, deskripsi, foto) VALUES
 ('Perpustakaan', '[dummy] Koleksi buku bacaan dan buku pelajaran untuk seluruh siswa.', NULL),
 ('Laboratorium Komputer', '[dummy] Komputer untuk pembelajaran teknologi informasi dasar.', NULL),
 ('Lapangan Olahraga', '[dummy] Lapangan serbaguna untuk upacara dan olahraga.', NULL),
 ('Musala', '[dummy] Tempat ibadah dan kegiatan keagamaan.', NULL),
 ('Kantin Sehat', '[dummy] Menyediakan makanan dan minuman sehat bagi siswa.', NULL),
 ('Ruang UKS', '[dummy] Pertolongan pertama dan pemeriksaan kesehatan sederhana.', NULL);

-- Pengaturan PPDB: dibuka (periode mencakup hari ini)
INSERT INTO pengaturan (kunci, nilai) VALUES
 ('ppdb_buka', '1'),
 ('ppdb_tahun', to_char(CURRENT_DATE, 'YYYY') || '/' || to_char(CURRENT_DATE + 365, 'YYYY')),
 ('ppdb_mulai', to_char(CURRENT_DATE - 7, 'YYYY-MM-DD')),
 ('ppdb_selesai', to_char(CURRENT_DATE + 30, 'YYYY-MM-DD')),
 ('ppdb_info', E'Syarat pendaftaran:\n1. Usia minimal 6 tahun pada 1 Juli tahun ajaran berjalan\n2. Fotokopi akta kelahiran dan kartu keluarga\n3. Pas foto 3x4 sebanyak 2 lembar\n\nBerkas asli dibawa saat verifikasi di sekolah.')
ON CONFLICT (kunci) DO UPDATE SET nilai = EXCLUDED.nilai;

-- Pendaftar PPDB contoh (nomor pendaftaran dibuat dari id)
INSERT INTO ppdb_pendaftar (nama, tempat_lahir, tanggal_lahir, jenis_kelamin, alamat, asal_sekolah, nama_ortu, nohp_ortu, status, catatan) VALUES
 ('Rafi Ananda Putra', 'Parepare', CURRENT_DATE - 2300, 'L', '[dummy] Jl. Pendidikan No. 1, Parepare', 'TK Pertiwi', 'Hasan Putra', '081200000001', 'baru', NULL),
 ('Salsabila Nur Aini', 'Parepare', CURRENT_DATE - 2350, 'P', '[dummy] Jl. Melati No. 4, Parepare', 'TK Aisyiyah', 'Nur Hidayah', '081200000002', 'baru', NULL),
 ('Muh. Daffa Alfarizi', 'Makassar', CURRENT_DATE - 2280, 'L', '[dummy] Jl. Mawar No. 9, Parepare', NULL, 'Alfarizi', '081200000003', 'diterima', 'Silakan melengkapi berkas asli di sekolah.'),
 ('Kirana Putri Maharani', 'Parepare', CURRENT_DATE - 2400, 'P', '[dummy] Jl. Anggrek No. 12, Parepare', 'TK Mutiara', 'Dewi Maharani', '081200000004', 'diterima', NULL),
 ('Zidan Pratama', 'Pinrang', CURRENT_DATE - 2200, 'L', '[dummy] Jl. Kenanga No. 7, Parepare', NULL, 'Pratama', '081200000005', 'ditolak', 'Usia belum memenuhi syarat.'),
 ('Naila Zahra', 'Parepare', CURRENT_DATE - 2330, 'P', '[dummy] Jl. Dahlia No. 3, Parepare', 'TK Bunda', 'Zahra Yusuf', '081200000006', 'baru', NULL);
UPDATE ppdb_pendaftar SET no_daftar = 'PPDB-' || to_char(CURRENT_DATE, 'YYYY') || '-' || lpad(id::text, 4, '0') WHERE no_daftar IS NULL;

COMMIT;

SELECT (SELECT COUNT(*) FROM kegiatan WHERE deskripsi LIKE '[dummy]%') AS kegiatan,
       (SELECT COUNT(*) FROM prestasi WHERE deskripsi LIKE '[dummy]%') AS prestasi,
       (SELECT COUNT(*) FROM fasilitas WHERE deskripsi LIKE '[dummy]%') AS fasilitas,
       (SELECT COUNT(*) FROM ppdb_pendaftar WHERE alamat LIKE '[dummy]%') AS pendaftar;
