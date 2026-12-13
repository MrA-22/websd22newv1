"use client"

import { useRef, useState } from "react"
import Link from "next/link"
import { HiOutlineDocumentDownload, HiOutlineUpload } from "react-icons/hi"
import { importSiswa } from "../lib/api"
import { parseCSV, petakanSiswa, TEMPLATE_SISWA, unduhTeks } from "../lib/csv"
import { Badge, Button, Card, PageHeader, ResponsiveTable, Textarea, useToast } from "../components/ui"

export default function ImportSiswa() {
  const toast = useToast()
  const fileRef = useRef(null)
  const [rows, setRows] = useState([])
  const [hasil, setHasil] = useState(null)
  const [teks, setTeks] = useState("")
  const [namaFile, setNamaFile] = useState("")
  const [memeriksa, setMemeriksa] = useState(false)
  const [menyimpan, setMenyimpan] = useState(false)
  const [selesai, setSelesai] = useState(null)

  const periksa = async (data) => {
    setRows(data)
    setHasil(null)
    setSelesai(null)
    if (!data.length) return toast.error("Tidak ada baris data yang terbaca.")
    setMemeriksa(true)
    try {
      setHasil(await importSiswa(data, true)) // dry run: hanya memeriksa, belum menyimpan
    } catch (err) {
      toast.error(err.message)
    } finally {
      setMemeriksa(false)
    }
  }

  const pilihFile = async (e) => {
    const f = e.target.files?.[0]
    e.target.value = ""
    if (!f) return
    if (/\.xlsx?$/i.test(f.name)) return toast.error("File Excel: buka lalu Simpan Sebagai → CSV (pemisah koma), kemudian unggah file CSV-nya.")
    setNamaFile(f.name)
    periksa(petakanSiswa(parseCSV(await f.text())))
  }

  const dariTeks = () => { setNamaFile("(tempel)"); periksa(petakanSiswa(parseCSV(teks))) }

  const simpan = async () => {
    setMenyimpan(true)
    try {
      const res = await importSiswa(rows, false)
      setSelesai(res)
      setHasil(res)
      toast.success(`${res.dibuat} siswa berhasil diimpor`)
    } catch (err) {
      toast.error(err.message)
    } finally {
      setMenyimpan(false)
    }
  }

  const kolom = [
    { key: "baris", header: "#", className: "w-12" },
    { key: "nisn", header: "NISN", render: (r) => r.nisn || "-" },
    { key: "nama", header: "Nama", primary: true, render: (r) => <span className="font-semibold text-slate-900">{r.nama || "-"}</span> },
    { key: "kelas", header: "Kelas" },
    { key: "status", header: "Status", render: (r) => r.status === "ok"
      ? <Badge color="green">{selesai ? "Tersimpan" : "Siap diimpor"}</Badge>
      : <span className="text-sm font-medium text-red-600">{r.pesan}</span> },
  ]

  return (
    <>
      <PageHeader title="Import Siswa" subtitle="Tambah banyak siswa sekaligus dari file CSV (bisa dibuat dari Excel)"
        actions={<Button to="/siswapanel" variant="secondary" size="sm">Kembali</Button>} />

      <Card className="mb-5 space-y-4 p-5">
        <ol className="list-decimal space-y-1 pl-5 text-sm text-slate-600">
          <li>Unduh template, isi data siswa (satu baris per siswa). Kolom: <b>nisn, nama, tanggal_lahir, kelas, alamat, nohp</b>.</li>
          <li>Nama <b>kelas</b> harus sama dengan yang ada di sistem (mis. 1A). Tanggal: <code>2017-05-21</code> atau <code>21/05/2017</code>.</li>
          <li>Di Excel: format kolom NISN sebagai <b>Teks</b> agar angka 0 di depan tidak hilang, lalu <b>Simpan Sebagai → CSV</b>.</li>
          <li>Unggah file — data diperiksa dulu, baru disimpan setelah Anda menekan tombol impor. Maksimal 500 baris per file.</li>
        </ol>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" icon={HiOutlineDocumentDownload} onClick={() => unduhTeks("template_siswa.csv", TEMPLATE_SISWA)}>Unduh template</Button>
          <Button size="sm" icon={HiOutlineUpload} onClick={() => fileRef.current?.click()} loading={memeriksa}>Pilih file CSV</Button>
          <input ref={fileRef} type="file" accept=".csv,text/csv,text/plain" className="hidden" onChange={pilihFile} />
        </div>
        <details className="rounded-xl bg-slate-50 p-3 text-sm">
          <summary className="cursor-pointer font-medium text-slate-700">Atau tempel data langsung</summary>
          <div className="mt-3 space-y-3">
            <Textarea rows={5} value={teks} onChange={(e) => setTeks(e.target.value)} placeholder="nisn,nama,tanggal_lahir,kelas,alamat,nohp" />
            <Button size="sm" variant="secondary" onClick={dariTeks} disabled={!teks.trim()}>Periksa data</Button>
          </div>
        </details>
      </Card>

      {hasil && (
        <>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              <Badge color="slate">{namaFile}</Badge>
              <Badge color="green">{hasil.valid} valid</Badge>
              {hasil.error > 0 && <Badge color="red">{hasil.error} bermasalah</Badge>}
            </div>
            {selesai ? (
              <Link href="/siswapanel" className="btn btn-primary btn-sm">Lihat Data Siswa</Link>
            ) : (
              <Button onClick={simpan} loading={menyimpan} disabled={!hasil.valid}>
                Impor {hasil.valid} siswa{hasil.error > 0 ? " (lewati yang bermasalah)" : ""}
              </Button>
            )}
          </div>
          <ResponsiveTable columns={kolom} rows={hasil.hasil} rowKey={(r) => r.baris} />
        </>
      )}
    </>
  )
}
