"use client"

import { useState } from "react"
import { HiOutlineDocumentDownload } from "react-icons/hi"
import { unduhEkspor } from "../lib/api"
import { Button, Card, Input, PageHeader, useToast } from "../components/ui"

const ITEM = [
  { jenis: "siswa", judul: "Data Siswa", ket: "NISN, nama, tanggal lahir, kelas, alamat, kontak orang tua" },
  { jenis: "guru", judul: "Data Guru", ket: "NUPTK, nama, mata pelajaran, jabatan, kontak (tanpa sandi)" },
  { jenis: "nilai", judul: "Nilai Siswa", ket: "Seluruh nilai per mata pelajaran beserta komponen Tugas/UTS/UAS" },
  { jenis: "absensi", judul: "Absensi (per bulan)", ket: "Kehadiran harian seluruh kelas pada bulan yang dipilih", bulan: true },
  { jenis: "ppdb", judul: "Pendaftar PPDB", ket: "Seluruh pendaftar beserta status seleksi" },
  { jenis: "log", judul: "Log Aktivitas", ket: "5.000 aktivitas terbaru" },
]

export default function EksporData() {
  const toast = useToast()
  const [bulan, setBulan] = useState(new Date().toLocaleDateString("en-CA").slice(0, 7))
  const [aktif, setAktif] = useState("")

  const unduh = async (it) => {
    setAktif(it.jenis)
    try {
      const nama = await unduhEkspor(it.jenis, it.bulan ? { bulan } : undefined)
      toast.success(`${nama} diunduh`)
    } catch (err) { toast.error(err.message) } finally { setAktif("") }
  }

  return (
    <>
      <PageHeader
        title="Ekspor Data"
        subtitle="Unduh data sekolah sebagai file CSV (dapat dibuka di Excel) untuk arsip atau cadangan"
        actions={<Button to="/importsiswa" variant="primary" size="sm">Import Excel / CSV</Button>}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        {ITEM.map((it) => (
          <Card key={it.jenis} className="flex flex-col gap-3 p-5">
            <div><h2 className="font-bold text-slate-900">{it.judul}</h2><p className="text-sm text-slate-500">{it.ket}</p></div>
            {it.bulan && <Input label="Bulan" type="month" value={bulan} onChange={(e) => e.target.value && setBulan(e.target.value)} />}
            <Button variant="secondary" size="sm" icon={HiOutlineDocumentDownload} loading={aktif === it.jenis} onClick={() => unduh(it)} className="mt-auto self-start">Unduh CSV</Button>
          </Card>
        ))}
      </div>
      <p className="mt-5 max-w-2xl text-xs leading-relaxed text-slate-500">
        File berisi data pribadi siswa dan guru — simpan di tempat aman dan jangan dibagikan sembarangan. Setiap unduhan tercatat di Log Aktivitas.
        Untuk cadangan lengkap database, gunakan fitur backup dari Supabase.
      </p>
    </>
  )
}
