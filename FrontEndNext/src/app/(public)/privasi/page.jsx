import Link from "next/link"
import { serverGet } from "../../../lib/server"

export const metadata = {
  title: "Kebijakan Privasi",
  description: "Informasi pengelolaan, keamanan, penyimpanan, dan perlindungan data pribadi siswa, orang tua, serta berkas PPDB.",
}

export const revalidate = 300

export default async function PrivasiPage() {
  const identitas = await serverGet("/identitas", 300)
  const namaSekolah = identitas?.nama_sekolah || "Sekolah"
  const email = identitas?.email || ""
  const telepon = identitas?.noponsel || ""
  const alamat = identitas?.alamat_sekolah || ""

  const bagian = [
    {
      judul: "1. Data yang Kami Kumpulkan",
      isi: [
        "Data identitas peserta didik dan orang tua/wali yang diinput pada sistem akademik (seperti nama, NISN, tanggal lahir, alamat, kelas, dan nomor telepon orang tua/wali).",
        "Berkas pendaftaran PPDB Online, termasuk salinan Akta Kelahiran dan Kartu Keluarga (KK), yang diunggah langsung oleh calon peserta didik atau orang tua/wali.",
        "Data pengajuan izin atau sakit online, termasuk tanggal ketidakhadiran, alasan, dan lampiran opsional seperti foto atau PDF surat keterangan dokter.",
        "Data akademik seperti daftar hadir, nilai mata pelajaran, riwayat arsip rapor semester, dan catatan wali kelas.",
      ],
    },
    {
      judul: "2. Tujuan Penggunaan Data",
      isi: [
        "Memproses seleksi administrasi Penerimaan Peserta Didik Baru (PPDB).",
        "Mendukung layanan akademik, pencatatan absensi, pengolahan rapor, serta pemantauan perkembangan belajar oleh orang tua dan wali kelas.",
        "Memverifikasi pengajuan izin atau sakit secara resmi dan mencatatnya ke rekap kehadiran siswa.",
        "Menyampaikan informasi penting sekolah kepada orang tua/wali melalui portal resmi atau kontak yang terdaftar.",
      ],
    },
    {
      judul: "3. Penyimpanan & Keamanan Data",
      isi: [
        "Berkas sensitif seperti Akta Kelahiran, Kartu Keluarga (PPDB), dan lampiran surat izin/sakit disimpan secara privat di basis data sekolah—tidak pernah ditempatkan pada folder publik yang dapat diakses sembarang orang.",
        "Akses berkas dan data pribadi dibatasi sesuai peran pengguna (orang tua hanya melihat data anaknya sendiri, wali kelas hanya memverifikasi kelas yang diampu, dan administrator sekolah).",
        "Seluruh unggahan diperiksa format, ukuran, serta keabsahan isi filenya untuk mencegah penyalahgunaan dokumen.",
        "Kami tidak menjual, menyewakan, atau membagikan data pribadi siswa dan orang tua kepada pihak ketiga untuk keperluan komersial.",
      ],
    },
    {
      judul: "4. Masa Simpan & Hak Orang Tua / Wali",
      isi: [
        "Data akademik dan dokumen pendaftaran disimpan selama diperlukan untuk kepentingan administrasi pendidikan dan kewajiban arsip sekolah.",
        "Orang tua/wali berhak meminta perbaikan data yang kurang tepat, menanyakan status penyimpanan berkas, atau mengajukan penghapusan dokumen yang sudah tidak diperlukan melalui tata usaha sekolah.",
        "Jika Anda menemukan dugaan penyalahgunaan akun atau data, segera hubungi pihak sekolah agar akses dapat diamankan dan diperiksa.",
      ],
    },
  ]

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <div className="mb-8">
        <p className="text-xs font-semibold uppercase tracking-widest text-blue-600">Perlindungan Data</p>
        <h1 className="gradient-text mt-1 text-3xl font-extrabold sm:text-4xl">Kebijakan Privasi</h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600">
          {namaSekolah} berkomitmen menjaga kerahasiaan dan keamanan data pribadi peserta didik, orang tua/wali, serta berkas sensitif yang diunggah melalui layanan PPDB Online maupun portal akademik sekolah.
        </p>
      </div>

      <div className="space-y-5">
        {bagian.map((b) => (
          <section key={b.judul} className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
            <h2 className="text-lg font-bold text-slate-900">{b.judul}</h2>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-slate-600">
              {b.isi.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          </section>
        ))}

        <section className="rounded-2xl border border-blue-100 bg-blue-50/60 p-5 sm:p-6">
          <h2 className="text-lg font-bold text-slate-900">5. Kontak Layanan Privasi Data</h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            Untuk pertanyaan, permintaan pembaruan, atau penghapusan data pribadi dan berkas PPDB, silakan hubungi tata usaha {namaSekolah}:
          </p>
          <ul className="mt-3 space-y-1.5 text-sm text-slate-700">
            {alamat && <li><b>Alamat:</b> {alamat}</li>}
            {email && <li><b>Email:</b> <a href={`mailto:${email}`} className="text-blue-600 hover:underline">{email}</a></li>}
            {telepon && <li><b>Telepon / WhatsApp:</b> {telepon}</li>}
          </ul>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link href="/contact" className="btn btn-primary btn-sm">Halaman Kontak</Link>
            <Link href="/ppdb" className="btn btn-secondary btn-sm">Kembali ke PPDB</Link>
          </div>
        </section>
      </div>

      <p className="mt-8 text-center text-xs text-slate-400">
        Terakhir diperbarui: {new Date().toLocaleDateString("id-ID", { month: "long", year: "numeric" })} · {namaSekolah}
      </p>
    </div>
  )
}
