"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import clsx from "clsx"
import { HiOutlineDocumentDownload, HiOutlineTable, HiOutlineUpload } from "react-icons/hi"
import { getKelas, getMapel, importGuru, importNilai, importSiswa } from "../lib/api"
import { useQuery } from "../lib/hooks"
import {
  parseCSV,
  petakanGuru,
  petakanNilai,
  petakanSiswa,
  TEMPLATE_GURU,
  TEMPLATE_NILAI,
  TEMPLATE_SISWA,
  unduhTeks,
} from "../lib/csv"
import { parseExcel, unduhTemplateExcel } from "../lib/excel"
import { Badge, Button, Card, PageHeader, ResponsiveTable, Textarea, useToast } from "../components/ui"

const JENIS_CONFIG = {
  siswa: {
    label: "Data Siswa",
    labelPendek: "siswa",
    backTo: "/siswapanel",
    backLabel: "Lihat Data Siswa",
    templateCsv: TEMPLATE_SISWA,
    namaCsv: "template_import_siswa.csv",
    placeholder: "nisn,nama,tanggal_lahir,kelas,alamat,nohp",
    petakan: petakanSiswa,
    kirim: importSiswa,
    kolomInfo: "nisn, nama, tanggal_lahir, kelas, alamat, nohp",
    tips: [
      "Nama kelas harus sesuai dengan kelas yang sudah ada di sistem.",
      "Format tanggal lahir: YYYY-MM-DD (mis. 2017-05-21) atau DD/MM/YYYY.",
      "Gunakan Template Excel (.xlsx) agar angka 0 di depan NISN & No. HP tidak hilang.",
    ],
  },
  guru: {
    label: "Data Guru",
    labelPendek: "guru",
    backTo: "/gurupanel",
    backLabel: "Lihat Data Guru",
    templateCsv: TEMPLATE_GURU,
    namaCsv: "template_import_guru.csv",
    placeholder: "nuptk,nama,tanggal_lahir,mengajar,jabatan,alamat,nohp",
    petakan: petakanGuru,
    kirim: importGuru,
    kolomInfo: "nuptk, nama, tanggal_lahir, mengajar, jabatan, alamat, nohp",
    tips: [
      "Kolom NUPTK harus unik dan belum terdaftar di sistem.",
      "Jabatan akan diisi otomatis sebagai 'Guru' jika dikosongkan.",
      "Tanggal lahir bersifat opsional (format YYYY-MM-DD atau DD/MM/YYYY).",
    ],
  },
  nilai: {
    label: "Nilai Siswa",
    labelPendek: "nilai",
    backTo: "/nilaipanel",
    backLabel: "Lihat Nilai Siswa",
    templateCsv: TEMPLATE_NILAI,
    namaCsv: "template_import_nilai.csv",
    placeholder: "nisn,mapel,tugas,uts,uas,nilai",
    petakan: petakanNilai,
    kirim: importNilai,
    kolomInfo: "nisn, mapel, tugas, uts, uas, nilai",
    tips: [
      "Siswa dicocokkan lewat NISN dan mata pelajaran lewat nama mapel di sistem.",
      "Isi Tugas/UTS/UAS (0–100) agar nilai akhir dihitung otomatis sesuai bobot sekolah, atau isi kolom nilai saja untuk nilai akhir langsung.",
      "Data nilai untuk siswa & mapel yang sudah ada akan otomatis diperbarui.",
    ],
  },
}

export default function ImportSiswa() {
  const toast = useToast()
  const fileRef = useRef(null)
  const kelas = useQuery("/kelas", getKelas)
  const mapel = useQuery("/mapel", getMapel)

  const [jenis, setJenis] = useState("siswa")
  const [rows, setRows] = useState([])
  const [hasil, setHasil] = useState(null)
  const [teks, setTeks] = useState("")
  const [namaFile, setNamaFile] = useState("")
  const [memeriksa, setMemeriksa] = useState(false)
  const [menyimpan, setMenyimpan] = useState(false)
  const [unduhXlsx, setUnduhXlsx] = useState(false)
  const [selesai, setSelesai] = useState(null)

  useEffect(() => {
    if (typeof window !== "undefined") {
      const q = new URLSearchParams(window.location.search).get("jenis")
      if (q === "siswa" || q === "guru" || q === "nilai") setJenis(q)
    }
  }, [])

  const cfg = JENIS_CONFIG[jenis]

  const gantiJenis = (next) => {
    setJenis(next)
    setRows([])
    setHasil(null)
    setSelesai(null)
    setTeks("")
    setNamaFile("")
    if (typeof window !== "undefined") {
      window.history.replaceState(null, "", next === "siswa" ? "/importsiswa" : `/importsiswa?jenis=${next}`)
    }
  }

  const periksa = async (data) => {
    setRows(data)
    setHasil(null)
    setSelesai(null)
    if (!data.length) return toast.error("Tidak ada baris data yang terbaca.")
    setMemeriksa(true)
    try {
      setHasil(await cfg.kirim(data, true))
    } catch (err) {
      toast.error(err.message || "Gagal memeriksa file")
    } finally {
      setMemeriksa(false)
    }
  }

  const pilihFile = async (e) => {
    const f = e.target.files?.[0]
    e.target.value = ""
    if (!f) return
    setNamaFile(f.name)
    try {
      if (/\.xlsx$/i.test(f.name)) {
        const rawRows = await parseExcel(f)
        await periksa(cfg.petakan(rawRows))
      } else if (/\.xls$/i.test(f.name)) {
        toast.error("Format .xls lama tidak didukung. Simpan ulang file ke format .xlsx atau .csv lalu unggah kembali.")
      } else {
        await periksa(cfg.petakan(parseCSV(await f.text())))
      }
    } catch (err) {
      toast.error("Gagal membaca file: " + (err.message || "pastikan format sesuai template"))
    }
  }

  const downloadExcel = async () => {
    setUnduhXlsx(true)
    try {
      await unduhTemplateExcel(jenis, {
        kelas: Array.isArray(kelas.data) ? kelas.data : [],
        mapel: Array.isArray(mapel.data) ? mapel.data : [],
      })
      toast.success(`Template Excel ${cfg.labelPendek} diunduh`)
    } catch (err) {
      toast.error("Gagal membuat template Excel: " + (err.message || "coba lagi"))
    } finally {
      setUnduhXlsx(false)
    }
  }

  const dariTeks = () => {
    setNamaFile("(tempel)")
    periksa(cfg.petakan(parseCSV(teks)))
  }

  const simpan = async () => {
    setMenyimpan(true)
    try {
      const res = await cfg.kirim(rows, false)
      setSelesai(res)
      setHasil(res)
      toast.success(`${res.dibuat} data ${cfg.labelPendek} berhasil diimpor`)
    } catch (err) {
      toast.error(err.message || "Gagal menyimpan impor")
    } finally {
      setMenyimpan(false)
    }
  }

  const kolomTabel =
    jenis === "siswa"
      ? [
          { key: "baris", header: "#", className: "w-12" },
          { key: "nisn", header: "NISN", render: (r) => r.nisn || "-" },
          { key: "nama", header: "Nama", primary: true, render: (r) => <span className="font-semibold text-slate-900">{r.nama || "-"}</span> },
          { key: "kelas", header: "Kelas" },
          {
            key: "status",
            header: "Status",
            render: (r) => r.status === "ok"
              ? <Badge color="green">{selesai ? "Tersimpan" : "Siap diimpor"}</Badge>
              : <span className="text-sm font-medium text-red-600">{r.pesan}</span>,
          },
        ]
      : jenis === "guru"
      ? [
          { key: "baris", header: "#", className: "w-12" },
          { key: "nuptk", header: "NUPTK", render: (r) => r.nuptk || "-" },
          { key: "nama", header: "Nama", primary: true, render: (r) => <span className="font-semibold text-slate-900">{r.nama || "-"}</span> },
          { key: "mengajar", header: "Mengajar", render: (r) => r.mengajar || "-" },
          {
            key: "status",
            header: "Status",
            render: (r) => r.status === "ok"
              ? <Badge color="green">{selesai ? "Tersimpan" : "Siap diimpor"}</Badge>
              : <span className="text-sm font-medium text-red-600">{r.pesan}</span>,
          },
        ]
      : [
          { key: "baris", header: "#", className: "w-12" },
          { key: "nisn", header: "NISN", render: (r) => r.nisn || "-" },
          { key: "nama", header: "Siswa", primary: true, render: (r) => <span className="font-semibold text-slate-900">{r.nama || "-"}</span> },
          { key: "mapel", header: "Mapel", render: (r) => r.mapel || "-" },
          { key: "nilai_akhir", header: "Akhir", align: "center", render: (r) => r.status === "ok" ? <b>{r.nilai_akhir}</b> : "-" },
          {
            key: "status",
            header: "Status",
            render: (r) => r.status === "ok"
              ? <Badge color="green">{selesai ? "Tersimpan" : "Siap diimpor"}</Badge>
              : <span className="text-sm font-medium text-red-600">{r.pesan}</span>,
          },
        ]

  return (
    <>
      <PageHeader
        title="Import Data (Excel & CSV)"
        subtitle="Unduh template resmi Excel (.xlsx) atau CSV, isi data di luar, lalu unggah ke dalam sistem"
        actions={<Button to={cfg.backTo} variant="secondary" size="sm">Kembali</Button>}
      />

      <div className="mb-4 flex flex-wrap gap-2" role="tablist" aria-label="Jenis data impor">
        {Object.entries(JENIS_CONFIG).map(([k, item]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={jenis === k}
            onClick={() => gantiJenis(k)}
            className={clsx(
              "rounded-xl px-4 py-2 text-sm font-semibold transition",
              jenis === k
                ? "bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-sm"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      <Card className="mb-5 space-y-4 p-5">
        <div>
          <h2 className="text-base font-bold text-slate-900">Template &amp; Unggah {cfg.label}</h2>
          <p className="mt-1 text-xs text-slate-500">
            Kolom: <code className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-700">{cfg.kolomInfo}</code>
          </p>
        </div>

        <ol className="list-decimal space-y-1 pl-5 text-sm text-slate-600">
          <li>Unduh <b>Template Excel (.xlsx)</b> atau <b>Template CSV</b> di bawah ini, lalu isi data sesuai contoh baris.</li>
          {cfg.tips.map((t, i) => <li key={i}>{t}</li>)}
          <li>Unggah file — data akan diperiksa terlebih dahulu sebelum benar-benar disimpan (maksimal 500 baris per file).</li>
        </ol>

        <div className="flex flex-wrap gap-2">
          <Button
            variant="success"
            size="sm"
            icon={HiOutlineTable}
            loading={unduhXlsx}
            onClick={downloadExcel}
          >
            Template Excel (.xlsx)
          </Button>
          <Button
            variant="secondary"
            size="sm"
            icon={HiOutlineDocumentDownload}
            onClick={() => unduhTeks(cfg.namaCsv, cfg.templateCsv)}
          >
            Template CSV (.csv)
          </Button>
          <Button
            size="sm"
            icon={HiOutlineUpload}
            onClick={() => fileRef.current?.click()}
            loading={memeriksa}
          >
            Unggah File Excel / CSV
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept=".xlsx,.csv,text/csv,text/plain,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="hidden"
            onChange={pilihFile}
          />
        </div>

        <details className="rounded-xl bg-slate-50 p-3 text-sm">
          <summary className="cursor-pointer font-medium text-slate-700">Atau tempel data CSV langsung</summary>
          <div className="mt-3 space-y-3">
            <Textarea
              rows={5}
              value={teks}
              onChange={(e) => setTeks(e.target.value)}
              placeholder={cfg.placeholder}
            />
            <Button size="sm" variant="secondary" onClick={dariTeks} disabled={!teks.trim()}>
              Periksa data
            </Button>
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
              <Link href={cfg.backTo} className="btn btn-primary btn-sm">{cfg.backLabel}</Link>
            ) : (
              <Button onClick={simpan} loading={menyimpan} disabled={!hasil.valid}>
                Impor {hasil.valid} {cfg.labelPendek}{hasil.error > 0 ? " (lewati yang bermasalah)" : ""}
              </Button>
            )}
          </div>
          <ResponsiveTable columns={kolomTabel} rows={hasil.hasil} rowKey={(r) => r.baris} />
        </>
      )}
    </>
  )
}
