"use client"

import { useState } from "react"
import { HiOutlineDatabase, HiOutlineDownload } from "react-icons/hi"
import { getCadanganStatus, simpanPengingatCadangan, unduhCadangan } from "../lib/api"
import { useQuery } from "../lib/hooks"
import { tanggal } from "../lib/format"
import { Badge, Button, Card, ErrorState, PageHeader, Select, Skeleton, useToast } from "../components/ui"

const PILIHAN = [[0, "Tidak diingatkan"], [3, "Setiap 3 hari"], [7, "Setiap 7 hari"], [14, "Setiap 14 hari"], [30, "Setiap 30 hari"]]

export default function CadanganPanel() {
  const toast = useToast()
  const { data, loading, error, refetch } = useQuery("/cadangan/status", getCadanganStatus)
  const [unduh, setUnduh] = useState(false)
  const [menyimpan, setMenyimpan] = useState(false)

  const download = async () => {
    setUnduh(true)
    try {
      const { blob, nama } = await unduhCadangan()
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = nama || `cadangan-sd22-${new Date().toLocaleDateString("en-CA")}.zip`
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 60000)
      toast.success("Cadangan diunduh. Simpan di tempat yang aman, misalnya Google Drive atau flashdisk.")
      refetch()
    } catch (err) {
      toast.error(err.message)
    } finally {
      setUnduh(false)
    }
  }

  const ubahPengingat = async (hari) => {
    setMenyimpan(true)
    try {
      await simpanPengingatCadangan(hari)
      toast.success(hari ? `Pengingat diatur setiap ${hari} hari` : "Pengingat dimatikan")
      await refetch()
    } catch (err) {
      toast.error(err.message)
    } finally {
      setMenyimpan(false)
    }
  }

  const status = !data ? null : data.terakhir == null
    ? { color: "amber", teks: "Belum pernah diunduh" }
    : data.perlu_cadangan ? { color: "amber", teks: `Sudah ${data.hari_lalu} hari lalu` } : { color: "green", teks: data.hari_lalu === 0 ? "Hari ini" : `${data.hari_lalu} hari lalu` }
  const opsi = data && !PILIHAN.some(([v]) => v === data.pengingat_hari) ? [...PILIHAN, [data.pengingat_hari, `Setiap ${data.pengingat_hari} hari`]] : PILIHAN

  return (
    <>
      <PageHeader title="Cadangan Data" subtitle="Unduh salinan seluruh data sekolah sebagai satu berkas" />
      {error && !data ? <Card><ErrorState error={error} onRetry={refetch} /></Card> : loading && !data ? (
        <Skeleton className="h-64 rounded-2xl" />
      ) : data && (
        <div className="max-w-2xl space-y-5">
          <Card className="space-y-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm text-slate-500">Terakhir diunduh</p>
                <p className="text-lg font-bold text-slate-900">
                  {data.terakhir ? tanggal(data.terakhir, { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "-"}
                </p>
              </div>
              {status && <Badge color={status.color}>{status.teks}</Badge>}
            </div>
            <Button icon={HiOutlineDownload} loading={unduh} onClick={download} className="w-full sm:w-auto">Unduh Cadangan (ZIP)</Button>
            <p className="text-xs text-slate-500">
              Isi: satu berkas CSV per tabel (siswa, guru, kelas, jadwal, nilai, absensi, catatan wali, pengumuman, kegiatan, PPDB, dan lainnya) yang bisa dibuka di Excel atau Google Sheets.
              Yang <b>tidak</b> disertakan: sandi, token, dan berkas PPDB (akta, KK, pas foto) karena bersifat rahasia, serta isi foto (hanya nama berkasnya).
            </p>
          </Card>

          <Card className="space-y-3 p-5">
            <h2 className="flex items-center gap-2 font-bold text-slate-900"><HiOutlineDatabase className="h-5 w-5 text-blue-600" aria-hidden="true" /> Pengingat</h2>
            <p className="text-sm text-slate-600">Tampilkan peringatan di dashboard admin dan halaman Status Sistem bila cadangan sudah terlalu lama tidak diunduh.</p>
            <Select label="Ingatkan" value={String(data.pengingat_hari)} disabled={menyimpan} onChange={(e) => ubahPengingat(Number(e.target.value))} className="sm:w-60">
              {opsi.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </Select>
          </Card>

          <Card className="bg-slate-50 p-5 text-sm text-slate-600">
            <p className="font-semibold text-slate-800">Tentang pemulihan</p>
            <p className="mt-1">Berkas ini adalah salinan untuk berjaga-jaga (mis. salah hapus atau database bermasalah). Mengembalikan data ke database dilakukan secara manual oleh pengembang dengan mengimpor CSV; belum ada tombol pulihkan otomatis. Database Supabase juga memiliki cadangan sendiri sesuai paketnya.</p>
          </Card>
        </div>
      )}
    </>
  )
}
