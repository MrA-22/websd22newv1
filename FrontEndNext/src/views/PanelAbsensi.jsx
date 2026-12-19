"use client"

import { useEffect, useMemo, useState } from "react"
import clsx from "clsx"
import { HiOutlineCheck, HiOutlineChatAlt2, HiOutlineClipboardCheck, HiOutlineDocumentDownload, HiOutlineDocumentText, HiOutlinePaperClip, HiOutlineX } from "react-icons/hi"
import { ambilLampiranIzin, getAbsensi, getIzinList, getKelas, getRekapAbsensi, saveAbsensi, verifikasiIzin } from "../lib/api"
import { useAuth } from "../lib/auth"
import { useQuery } from "../lib/hooks"
import { tanggal as fmtTanggal, waLink } from "../lib/format"
import { Badge, Button, Card, EmptyState, ErrorState, Input, Modal, PageHeader, ResponsiveTable, Select, Skeleton, useToast } from "../components/ui"

const STATUS = [
  { key: "hadir", label: "Hadir", on: "bg-emerald-600 text-white border-emerald-600", off: "text-emerald-700 hover:bg-emerald-50" },
  { key: "izin", label: "Izin", on: "bg-blue-600 text-white border-blue-600", off: "text-blue-700 hover:bg-blue-50" },
  { key: "sakit", label: "Sakit", on: "bg-amber-500 text-white border-amber-500", off: "text-amber-700 hover:bg-amber-50" },
  { key: "alfa", label: "Alfa", on: "bg-red-600 text-white border-red-600", off: "text-red-700 hover:bg-red-50" },
]

// Tanggal lokal perangkat (bukan UTC) dalam format YYYY-MM-DD
function hariIni() {
  const d = new Date()
  const p = (n) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

function bulanIni() {
  return hariIni().slice(0, 7)
}

function namaBulan(ym) {
  const [y, m] = String(ym).split("-").map(Number)
  if (!y || !m) return ym
  return new Date(y, m - 1, 1).toLocaleDateString("id-ID", { month: "long", year: "numeric" })
}

// Tautan WhatsApp (wa.me) dengan pesan siap kirim. Kosong bila nomor HP orang tua belum diisi.
function waPesan(phone, text) {
  const base = waLink(phone)
  return base ? `${base}?text=${encodeURIComponent(text)}` : ""
}

function WaButton({ href, label = "WhatsApp ortu" }) {
  if (!href) return <span className="text-xs text-slate-400">No. HP ortu belum diisi</span>
  return (
    <a href={href} target="_blank" rel="noopener noreferrer"
      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100">
      <HiOutlineChatAlt2 className="h-4 w-4" aria-hidden="true" /> {label}
    </a>
  )
}

/** Satu komponen untuk admin & guru. Guru hanya bisa kelas yang ia wali (dibatasi juga di server). */
export default function PanelAbsensi() {
  const { role, user } = useAuth()
  const isAdmin = role === "admin"
  const toast = useToast()

  const kelas = useQuery("/kelas", getKelas)
  const kelasList = useMemo(
    () => (kelas.data || []).filter((k) => isAdmin || k.wali_kelas === user?.nama_guru),
    [kelas.data, isAdmin, user]
  )

  const [tab, setTab] = useState("isi")
  const [kelasId, setKelasId] = useState("")
  const [tanggal, setTanggal] = useState(hariIni())
  const [bulan, setBulan] = useState(bulanIni())

  const [rows, setRows] = useState([])
  const [sudahDiisi, setSudahDiisi] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [saving, setSaving] = useState(false)
  const [reload, setReload] = useState(0)

  const [rekap, setRekap] = useState(null)
  const [rekapLoading, setRekapLoading] = useState(false)
  const [rekapError, setRekapError] = useState(null)

  const [izinList, setIzinList] = useState([])
  const [izinLoading, setIzinLoading] = useState(false)
  const [izinError, setIzinError] = useState(null)
  const [izinCatatan, setIzinCatatan] = useState({})
  const [izinBusy, setIzinBusy] = useState(0)
  const [lampiranPreview, setLampiranPreview] = useState(null)
  const [lampiranBusy, setLampiranBusy] = useState(0)

  // Dukung ?tab=izin dari pintasan Dashboard Guru tanpa membutuhkan Suspense
  useEffect(() => {
    if (typeof window !== "undefined") {
      const t = new URLSearchParams(window.location.search).get("tab")
      if (t === "izin" || t === "rekap" || t === "isi") setTab(t)
    }
  }, [])

  useEffect(() => {
    return () => {
      if (lampiranPreview?.url) URL.revokeObjectURL(lampiranPreview.url)
    }
  }, [lampiranPreview])

  // Pilih kelas pertama otomatis
  useEffect(() => {
    if (!kelasId && kelasList.length > 0) setKelasId(String(kelasList[0].id_kelas))
  }, [kelasList, kelasId])

  // Muat daftar siswa + status pada tanggal terpilih
  useEffect(() => {
    if (!kelasId || tab !== "isi") return
    let alive = true
    setLoading(true)
    setError(null)
    setRows([])
    getAbsensi(kelasId, tanggal)
      .then((res) => {
        if (!alive) return
        setSudahDiisi(!!res.sudah_diisi)
        setRows((res.data || []).map((s) => ({ ...s, status: s.status || "hadir" })))
      })
      .catch((err) => alive && setError(err))
      .finally(() => alive && setLoading(false))
    return () => { alive = false }
  }, [kelasId, tanggal, tab, reload])

  // Muat rekap bulanan
  useEffect(() => {
    if (!kelasId || tab !== "rekap") return
    let alive = true
    setRekapLoading(true)
    setRekapError(null)
    setRekap(null)
    getRekapAbsensi(kelasId, bulan)
      .then((res) => alive && setRekap(res))
      .catch((err) => alive && setRekapError(err))
      .finally(() => alive && setRekapLoading(false))
    return () => { alive = false }
  }, [kelasId, bulan, tab, reload])

  // Muat daftar pengajuan izin untuk kelas terpilih (juga dipakai untuk lencana jumlah menunggu)
  useEffect(() => {
    if (!kelasId) return
    let alive = true
    setIzinLoading(true)
    setIzinError(null)
    getIzinList({ kelas_id: kelasId })
      .then((res) => alive && setIzinList(Array.isArray(res) ? res : []))
      .catch((err) => alive && setIzinError(err))
      .finally(() => alive && setIzinLoading(false))
    return () => { alive = false }
  }, [kelasId, reload])

  const izinMenungguCount = useMemo(
    () => izinList.filter((i) => i.status === "menunggu").length,
    [izinList]
  )

  const handleVerifikasi = async (id, status) => {
    setIzinBusy(id)
    try {
      const res = await verifikasiIzin(id, { status, catatan: izinCatatan[id] || "" })
      toast.success(res?.message || (status === "disetujui" ? "Pengajuan disetujui" : "Pengajuan ditolak"))
      setReload((n) => n + 1)
    } catch (err) {
      toast.error(err.message || "Gagal memverifikasi pengajuan")
    } finally {
      setIzinBusy(0)
    }
  }

  const bukaLampiran = async (item) => {
    setLampiranBusy(item.id)
    try {
      const { blob, type, nama } = await ambilLampiranIzin(item.id)
      const url = URL.createObjectURL(blob)
      const labelNama = nama || item.lampiran_nama || `lampiran-${item.id}`
      if (type.startsWith("image/")) {
        setLampiranPreview((prev) => {
          if (prev?.url) URL.revokeObjectURL(prev.url)
          return { url, type, nama: labelNama }
        })
      } else {
        const a = document.createElement("a")
        a.href = url
        a.download = labelNama
        document.body.appendChild(a)
        a.click()
        a.remove()
        setTimeout(() => URL.revokeObjectURL(url), 1000)
      }
    } catch (err) {
      toast.error(err.message || "Gagal membuka lampiran")
    } finally {
      setLampiranBusy(0)
    }
  }

  const tutupLampiran = () => {
    if (lampiranPreview?.url) URL.revokeObjectURL(lampiranPreview.url)
    setLampiranPreview(null)
  }

  const setStatus = (id, status) =>
    setRows((rs) => rs.map((r) => (r.id_siswa === id ? { ...r, status, keterangan: status === "hadir" ? "" : r.keterangan } : r)))
  const setKet = (id, keterangan) =>
    setRows((rs) => rs.map((r) => (r.id_siswa === id ? { ...r, keterangan } : r)))
  const semuaHadir = () => setRows((rs) => rs.map((r) => ({ ...r, status: "hadir", keterangan: "" })))

  const hitung = useMemo(() => {
    const c = { hadir: 0, izin: 0, sakit: 0, alfa: 0 }
    for (const r of rows) c[r.status] = (c[r.status] || 0) + 1
    return c
  }, [rows])

  const simpan = async () => {
    if (!rows.length) return
    setSaving(true)
    try {
      await saveAbsensi({
        kelas_id: Number(kelasId),
        tanggal,
        items: rows.map((r) => ({ id_siswa: r.id_siswa, status: r.status, keterangan: r.keterangan || "" })),
      })
      setSudahDiisi(true)
      toast.success("Absensi tersimpan")
    } catch (err) {
      toast.error(err.message)
    } finally {
      setSaving(false)
    }
  }

  const kelasAktif = kelasList.find((k) => String(k.id_kelas) === kelasId)

  const rekapColumns = [
    { key: "nama_siswa", header: "Nama", primary: true, render: (r) => <span className="font-semibold text-slate-900">{r.nama_siswa}</span> },
    { key: "hadir", header: "Hadir", align: "center", render: (r) => <span className="font-semibold text-emerald-600">{r.hadir}</span> },
    { key: "izin", header: "Izin", align: "center", render: (r) => <span className="font-semibold text-blue-600">{r.izin}</span> },
    { key: "sakit", header: "Sakit", align: "center", render: (r) => <span className="font-semibold text-amber-600">{r.sakit}</span> },
    { key: "alfa", header: "Alfa", align: "center", render: (r) => <span className="font-semibold text-red-600">{r.alfa}</span> },
    {
      key: "persen_hadir", header: "Kehadiran", align: "center",
      render: (r) => (r.hadir + r.izin + r.sakit + r.alfa === 0
        ? <span className="text-slate-300">-</span>
        : <Badge color={r.persen_hadir >= 90 ? "green" : r.persen_hadir >= 75 ? "amber" : "red"}>{r.persen_hadir}%</Badge>),
    },
  ]

  const adaAlfa = (rekap?.data || []).some((r) => r.alfa > 0)
  const rekapCols = adaAlfa
    ? [...rekapColumns, {
        key: "actions", header: "",
        render: (r) => (r.alfa > 0 ? (
          <WaButton label="Hubungi ortu" href={waPesan(r.nohp_ortu,
            `Yth. Orang tua/wali dari ${r.nama_siswa}, pada ${namaBulan(bulan)} ananda tercatat alfa (tidak hadir tanpa keterangan) sebanyak ${r.alfa} hari. Mohon perhatian dan konfirmasinya. Terima kasih.`)} />
        ) : null),
      }]
    : rekapColumns

  const [exporting, setExporting] = useState("")
  const doExport = async (type) => {
    setExporting(type)
    try {
      const mod = await import("../lib/exportAbsensi")
      const args = { namaKelas: kelasAktif?.nama_kelas || "kelas", rekap }
      if (type === "pdf") await mod.exportAbsensiPDF(args)
      else mod.exportAbsensiCSV(args)
    } catch (err) {
      toast.error("Gagal membuat file: " + err.message)
    } finally {
      setExporting("")
    }
  }

  const kelasLoading = kelas.loading && !kelas.data

  return (
    <>
      <PageHeader
        title="Absensi Siswa"
        subtitle={isAdmin ? "Catat dan pantau kehadiran siswa semua kelas" : "Catat dan pantau kehadiran siswa kelas yang Anda ampu"}
      />

      {kelas.error && !kelas.data ? (
        <Card><ErrorState error={kelas.error} onRetry={kelas.refetch} /></Card>
      ) : kelasLoading ? (
        <div className="space-y-4"><Skeleton className="h-20 rounded-2xl" /><Skeleton className="h-72 rounded-2xl" /></div>
      ) : kelasList.length === 0 ? (
        <Card>
          <EmptyState
            icon={HiOutlineClipboardCheck}
            title={isAdmin ? "Belum ada kelas" : "Anda belum menjadi wali kelas"}
            text={isAdmin ? "Tambahkan kelas di menu Data Siswa." : "Absensi diisi oleh wali kelas. Hubungi admin untuk ditetapkan sebagai wali kelas."}
          />
        </Card>
      ) : (
        <>
          <Card className="mb-5 flex flex-col gap-3 p-4 sm:flex-row sm:items-end">
            <Select label="Kelas" value={kelasId} onChange={(e) => setKelasId(e.target.value)} className="sm:w-56">
              {kelasList.map((k) => <option key={k.id_kelas} value={k.id_kelas}>{k.nama_kelas}</option>)}
            </Select>
            {tab === "isi" ? (
              <Input label="Tanggal" type="date" value={tanggal} max={hariIni()} onChange={(e) => e.target.value && setTanggal(e.target.value)} className="sm:w-48" />
            ) : tab === "rekap" ? (
              <Input label="Bulan" type="month" value={bulan} max={bulanIni()} onChange={(e) => e.target.value && setBulan(e.target.value)} className="sm:w-48" />
            ) : null}
            <div className="flex flex-wrap gap-2 sm:ml-auto" role="tablist" aria-label="Mode absensi">
              {[
                ["isi", "Isi Absensi"],
                ["rekap", "Rekap Bulanan"],
                ["izin", "Pengajuan Izin"],
              ].map(([k, label]) => (
                <button
                  key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
                  className={clsx("inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold transition",
                    tab === k ? "bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-sm" : "bg-slate-100 text-slate-600 hover:bg-slate-200")}
                >
                  {label}
                  {k === "izin" && izinMenungguCount > 0 && (
                    <span className={clsx("inline-flex h-5 min-w-[1.25rem] items-center justify-center rounded-full px-1.5 text-[11px] font-bold",
                      tab === k ? "bg-white/25 text-white" : "bg-amber-500 text-white")}>
                      {izinMenungguCount}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </Card>

          {tab === "isi" ? (
            error ? (
              <Card><ErrorState error={error} onRetry={() => setReload((n) => n + 1)} /></Card>
            ) : loading ? (
              <div className="space-y-3">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-16 rounded-2xl" />)}</div>
            ) : rows.length === 0 ? (
              <Card><EmptyState icon={HiOutlineClipboardCheck} title="Belum ada siswa di kelas ini" text="Tambahkan siswa di menu Data Siswa terlebih dahulu." /></Card>
            ) : (
              <>
                <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">Kelas {kelasAktif?.nama_kelas}</h2>
                    <p className="text-xs text-slate-500">
                      {rows.length} siswa · {sudahDiisi ? "Sudah pernah disimpan, perubahan akan memperbarui data" : "Belum diisi untuk tanggal ini"}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge color="green">Hadir {hitung.hadir}</Badge>
                    <Badge color="blue">Izin {hitung.izin}</Badge>
                    <Badge color="amber">Sakit {hitung.sakit}</Badge>
                    <Badge color="red">Alfa {hitung.alfa}</Badge>
                  </div>
                </div>

                <Card className="divide-y divide-slate-100 overflow-hidden p-0">
                  {rows.map((r, i) => (
                    <div key={r.id_siswa} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:gap-4">
                      <div className="min-w-0 sm:w-64 sm:shrink-0">
                        <p className="truncate text-sm font-semibold text-slate-900">{i + 1}. {r.nama_siswa}</p>
                        {r.nisn && <p className="text-xs text-slate-400">NISN {r.nisn}</p>}
                      </div>
                      <div className="flex gap-1.5" role="radiogroup" aria-label={`Status ${r.nama_siswa}`}>
                        {STATUS.map((s) => (
                          <button
                            key={s.key} type="button" role="radio" aria-checked={r.status === s.key}
                            onClick={() => setStatus(r.id_siswa, s.key)}
                            className={clsx("min-w-[3.5rem] rounded-lg border px-3 py-1.5 text-xs font-semibold transition",
                              r.status === s.key ? s.on : clsx("border-slate-200 bg-white", s.off))}
                          >
                            {s.label}
                          </button>
                        ))}
                      </div>
                      {r.status !== "hadir" && (
                        <input
                          type="text" value={r.keterangan || ""} maxLength={200}
                          onChange={(e) => setKet(r.id_siswa, e.target.value)}
                          placeholder="Keterangan (opsional)" aria-label={`Keterangan ${r.nama_siswa}`}
                          className="input min-w-0 flex-1 py-1.5 text-sm"
                        />
                      )}
                      {r.status === "alfa" && (
                        <WaButton href={waPesan(r.nohp_ortu,
                          `Yth. Orang tua/wali dari ${r.nama_siswa}, kami informasikan bahwa ananda tercatat tidak hadir tanpa keterangan (alfa) pada ${new Date(tanggal + "T00:00:00").toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}. Mohon konfirmasinya. Terima kasih.`)} />
                      )}
                    </div>
                  ))}
                </Card>

                <div className="sticky bottom-0 z-10 -mx-4 mt-4 flex flex-col gap-2 border-t border-slate-200 bg-white/90 px-4 py-3 backdrop-blur sm:mx-0 sm:flex-row sm:justify-end sm:rounded-2xl sm:border">
                  <Button variant="secondary" onClick={semuaHadir}>Tandai semua hadir</Button>
                  <Button icon={HiOutlineCheck} loading={saving} onClick={simpan}>Simpan Absensi</Button>
                </div>
              </>
            )
          ) : tab === "rekap" ? (
            rekapError ? (
              <Card><ErrorState error={rekapError} onRetry={() => setReload((n) => n + 1)} /></Card>
            ) : (
              <>
                <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">Rekap {namaBulan(bulan)} · Kelas {kelasAktif?.nama_kelas}</h2>
                    <p className="text-xs text-slate-500">
                      {rekap ? `${rekap.hari_tercatat} hari absensi tercatat bulan ini` : "Memuat..."}
                    </p>
                  </div>
                  {rekap?.data?.length > 0 && (
                    <div className="flex gap-2">
                      <Button variant="secondary" size="sm" icon={HiOutlineDocumentDownload} loading={exporting === "pdf"} onClick={() => doExport("pdf")}>PDF</Button>
                      <Button variant="secondary" size="sm" icon={HiOutlineDocumentDownload} loading={exporting === "csv"} onClick={() => doExport("csv")}>Excel (CSV)</Button>
                    </div>
                  )}
                </div>
                <ResponsiveTable
                  columns={rekapCols}
                  rows={rekap?.data || []}
                  rowKey={(r) => r.id_siswa}
                  loading={rekapLoading}
                  empty={<EmptyState icon={HiOutlineClipboardCheck} title="Belum ada data" text="Belum ada siswa atau absensi pada bulan ini." />}
                />
              </>
            )
          ) : izinError ? (
            <Card><ErrorState error={izinError} onRetry={() => setReload((n) => n + 1)} /></Card>
          ) : izinLoading && izinList.length === 0 ? (
            <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-24 rounded-2xl" />)}</div>
          ) : izinList.length === 0 ? (
            <Card>
              <EmptyState
                icon={HiOutlineDocumentText}
                title="Belum ada pengajuan izin"
                text="Pengajuan izin atau sakit dari orang tua di kelas ini akan tampil di sini."
              />
            </Card>
          ) : (
            <div className="space-y-3">
              {izinList.map((item) => {
                const rentang = item.tanggal_selesai && item.tanggal_selesai !== item.tanggal_mulai
                  ? `${fmtTanggal(item.tanggal_mulai)} – ${fmtTanggal(item.tanggal_selesai)}`
                  : fmtTanggal(item.tanggal_mulai)
                const pending = item.status === "menunggu"
                return (
                  <Card key={item.id} className="p-4 sm:p-5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-base font-bold text-slate-900">{item.nama_siswa}</p>
                        <p className="text-xs text-slate-500">
                          {item.nisn ? `NISN ${item.nisn} · ` : ""}Kelas {item.nama_kelas || kelasAktif?.nama_kelas || "-"} · {rentang}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge color={item.jenis === "sakit" ? "amber" : "blue"}>
                          {item.jenis === "sakit" ? "Sakit" : "Izin"}
                        </Badge>
                        <Badge color={item.status === "disetujui" ? "green" : item.status === "ditolak" ? "red" : "amber"}>
                          {item.status === "disetujui" ? "Disetujui" : item.status === "ditolak" ? "Ditolak" : "Menunggu"}
                        </Badge>
                      </div>
                    </div>

                    <p className="mt-2.5 text-sm leading-relaxed text-slate-700">{item.alasan}</p>

                    <div className="mt-2.5 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                      {item.ada_lampiran && (
                        <button
                          type="button"
                          disabled={lampiranBusy === item.id}
                          onClick={() => bukaLampiran(item)}
                          className="inline-flex items-center gap-1 font-semibold text-blue-600 hover:underline disabled:opacity-60"
                        >
                          <HiOutlinePaperClip className="h-3.5 w-3.5" aria-hidden="true" />
                          {lampiranBusy === item.id ? "Membuka..." : (item.lampiran_nama || "Lihat lampiran")}
                        </button>
                      )}
                      {item.nohp_ortu && (
                        <WaButton
                          label="Hubungi ortu"
                          href={waPesan(item.nohp_ortu, `Yth. Orang tua/wali dari ${item.nama_siswa}, kami mengonfirmasi pengajuan ${item.jenis} tanggal ${rentang}.`)}
                        />
                      )}
                      {item.dibuat && <span className="text-slate-400">Dikirim {item.dibuat}</span>}
                    </div>

                    {pending ? (
                      <div className="mt-4 flex flex-col gap-2 border-t border-slate-100 pt-3 sm:flex-row sm:items-center">
                        <input
                          type="text"
                          maxLength={400}
                          value={izinCatatan[item.id] || ""}
                          onChange={(e) => setIzinCatatan((m) => ({ ...m, [item.id]: e.target.value }))}
                          placeholder="Catatan verifikasi untuk orang tua (opsional)"
                          aria-label={`Catatan verifikasi ${item.nama_siswa}`}
                          className="input min-w-0 flex-1 py-1.5 text-sm"
                        />
                        <div className="flex shrink-0 gap-2">
                          <Button
                            size="sm"
                            variant="danger"
                            icon={HiOutlineX}
                            loading={izinBusy === item.id}
                            onClick={() => handleVerifikasi(item.id, "ditolak")}
                          >
                            Tolak
                          </Button>
                          <Button
                            size="sm"
                            variant="success"
                            icon={HiOutlineCheck}
                            loading={izinBusy === item.id}
                            onClick={() => handleVerifikasi(item.id, "disetujui")}
                          >
                            Setujui
                          </Button>
                        </div>
                      </div>
                    ) : item.catatan_verifikasi ? (
                      <p className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
                        <span className="font-semibold text-slate-700">Catatan{item.diverifikasi_oleh ? ` (${item.diverifikasi_oleh})` : ""}:</span>{" "}
                        {item.catatan_verifikasi}
                      </p>
                    ) : null}
                  </Card>
                )
              })}
            </div>
          )}

          <Modal open={!!lampiranPreview} onClose={tutupLampiran} title={lampiranPreview?.nama || "Lampiran Izin"}>
            {lampiranPreview && (
              <div className="space-y-3">
                <img src={lampiranPreview.url} alt={lampiranPreview.nama || "Lampiran"} className="max-h-[70vh] w-full rounded-xl bg-slate-50 object-contain" />
                <div className="flex justify-end">
                  <a href={lampiranPreview.url} download={lampiranPreview.nama || "lampiran"} className="btn btn-secondary btn-sm">
                    Unduh File
                  </a>
                </div>
              </div>
            )}
          </Modal>
        </>
      )}
    </>
  )
}
