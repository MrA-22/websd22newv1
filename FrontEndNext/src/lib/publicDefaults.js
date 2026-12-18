// Data bawaan untuk Ekstrakurikuler & Pusat Unduhan Dokumen.
// Dipakai oleh store in-memory serta sebagai fallback otomatis bila server API produksi
// belum menyediakan endpoint /api/ekskul dan /api/dokumen.

const isoOffset = (offsetDays) => {
  const d = new Date()
  d.setDate(d.getDate() + offsetDays)
  return d.toISOString().slice(0, 10)
}

export function createDefaultEkskul() {
  return [
    {
      id: 1,
      nama: "Pramuka",
      kategori: "Kepanduan",
      hari: "Jumat",
      jam: "14.30 – 16.30 WITA",
      lokasi: "Lapangan Sekolah",
      pembina: "Hendra Wijaya, S.Or.",
      deskripsi: "Melatih kemandirian, kedisiplinan, kerja sama tim, dan kepemimpinan melalui kegiatan kepanduan.",
    },
    {
      id: 2,
      nama: "Futsal & Olahraga",
      kategori: "Olahraga",
      hari: "Rabu & Sabtu",
      jam: "15.00 – 17.00 WITA",
      lokasi: "Lapangan Olahraga",
      pembina: "Hendra Wijaya, S.Or.",
      deskripsi: "Pembinaan kebugaran jasmani, sportivitas, dan persiapan turnamen antar sekolah.",
    },
    {
      id: 3,
      nama: "Seni Tari & Paduan Suara",
      kategori: "Seni",
      hari: "Kamis",
      jam: "14.30 – 16.00 WITA",
      lokasi: "Aula Sekolah",
      pembina: "Andi Mappanyukki, S.Sn.",
      deskripsi: "Mengasah bakat seni suara, tari kreasi daerah, dan penampilan acara resmi sekolah.",
    },
    {
      id: 4,
      nama: "Klub Sains & Matematika (OSN)",
      kategori: "Akademik",
      hari: "Selasa",
      jam: "14.00 – 15.30 WITA",
      lokasi: "Perpustakaan",
      pembina: "Siti Rahmawati, S.Pd.",
      deskripsi: "Pendalaman logika, eksperimen sains, dan persiapan olimpiade tingkat kota hingga provinsi.",
    },
    {
      id: 5,
      nama: "Rohis & Pembinaan Keagamaan",
      kategori: "Keagamaan",
      hari: "Jumat",
      jam: "13.30 – 14.30 WITA",
      lokasi: "Musala Sekolah",
      pembina: "Nurhaliza, S.Pd.I",
      deskripsi: "Pembinaan akhlak mulia, tadarus, dan kegiatan peringatan hari besar keagamaan.",
    },
    {
      id: 6,
      nama: "Palang Merah Remaja (PMR)",
      kategori: "Kepanduan",
      hari: "Sabtu",
      jam: "09.00 – 11.00 WITA",
      lokasi: "Ruang UKS",
      pembina: "Dewi Anggraini, S.Pd.",
      deskripsi: "Edukasi pertolongan pertama, pola hidup sehat, dan kepedulian sosial di lingkungan sekolah.",
    },
  ]
}

export function createDefaultDokumen(tahunAjaran) {
  const nowYear = new Date().getFullYear()
  const ta = tahunAjaran || `${nowYear}/${nowYear + 1}`
  return [
    {
      id: "kalender-pendidikan",
      judul: `Kalender Pendidikan TA ${ta}`,
      kategori: "Akademik",
      format: "PDF",
      ukuran: "Ringkasan Resmi",
      diperbarui: isoOffset(-10),
      deskripsi: "Jadwal hari efektif belajar, penilaian tengah/akhir semester, pembagian rapor, dan hari libur sekolah.",
      isi: [
        "1. Awal Semester Ganjil: Juli — Masa Pengenalan Lingkungan Sekolah (MPLS) & awal KBM.",
        "2. Penilaian Tengah Semester (PTS) Ganjil: Pertengahan September.",
        "3. Penilaian Akhir Semester (PAS) Ganjil & Pembagian Rapor: Awal–Pertengahan Desember.",
        "4. Libur Akhir Semester Ganjil: Akhir Desember — Awal Januari.",
        "5. Awal Semester Genap & PTS Genap: Januari – Maret.",
        "6. Penilaian Akhir Tahun (PAT) & Kenaikan Kelas: Mei – Juni.",
      ],
    },
    {
      id: "panduan-ppdb",
      judul: `Formulir & Panduan PPDB ${nowYear}`,
      kategori: "PPDB",
      format: "PDF",
      ukuran: "Panduan Lengkap",
      diperbarui: isoOffset(-4),
      deskripsi: "Alur pendaftaran peserta didik baru, daftar berkas persyaratan verifikasi, dan jadwal daftar ulang.",
      isi: [
        "1. Pendaftaran dilakukan secara online melalui menu PPDB pada website sekolah.",
        "2. Siapkan salinan Akta Kelahiran, Kartu Keluarga (KK), dan pas foto berwarna 3x4.",
        "3. Setelah mengisi formulir, catat Nomor Pendaftaran untuk mengecek status seleksi secara berkala.",
        "4. Peserta yang dinyatakan diterima wajib melakukan daftar ulang sesuai jadwal yang ditetapkan panitia.",
      ],
    },
    {
      id: "tata-tertib",
      judul: "Tata Tertib Peserta Didik",
      kategori: "Kesiswaan",
      format: "PDF",
      ukuran: "Pedoman Siswa",
      diperbarui: isoOffset(-18),
      deskripsi: "Aturan kehadiran, seragam sekolah, kedisiplinan belajar, dan etika pergaulan warga sekolah.",
      isi: [
        "1. Peserta didik hadir di sekolah paling lambat 10 menit sebelum bel masuk berbunyi.",
        "2. Mengenakan seragam lengkap dan rapi sesuai jadwal hari sekolah.",
        "3. Menjaga kebersihan, ketertiban, serta merawat fasilitas ruang kelas dan lingkungan sekolah.",
        "4. Apabila berhalangan hadir karena sakit atau izin, orang tua/wali wajib memberi keterangan kepada wali kelas.",
        "5. Menghormati kepala sekolah, guru, tenaga kependidikan, serta sesama peserta didik.",
      ],
    },
    {
      id: "jadwal-ekskul",
      judul: "Jadwal Kegiatan Ekstrakurikuler",
      kategori: "Ekstrakurikuler",
      format: "PDF",
      ukuran: "Jadwal Mingguan",
      diperbarui: isoOffset(-6),
      deskripsi: "Rekap jadwal latihan rutin, pembina, dan lokasi kegiatan ekstrakurikuler aktif semester berjalan.",
      isi: [
        "1. Selasa (14.00–15.30): Klub Sains & Matematika (OSN) — Perpustakaan.",
        "2. Rabu & Sabtu (15.00–17.00): Futsal & Olahraga — Lapangan Olahraga.",
        "3. Kamis (14.30–16.00): Seni Tari & Paduan Suara — Aula Sekolah.",
        "4. Jumat (13.30–14.30): Rohis & Pembinaan Keagamaan — Musala Sekolah.",
        "5. Jumat (14.30–16.30): Pramuka — Lapangan Sekolah.",
        "6. Sabtu (09.00–11.00): Palang Merah Remaja (PMR) — Ruang UKS.",
      ],
    },
  ]
}
