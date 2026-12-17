"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import clsx from "clsx"
import { HiOutlineClipboardCheck } from "react-icons/hi"
import { getAbsensi, getKelasSaya, getRekapAbsensi, simpanAbsensi } from "../lib/api"
import { useQuery } from "../lib/hooks"
import { tanggal as fmtTanggal } from "../lib/format"
import { Badge, Button, Card, EmptyState, ErrorState, Input, PageHeader, ResponsiveTable, Select, Skeleton, useToast } from "../components/ui"

const STATUS = [
  { key: "hadir", label: "Hadir", on: "bg-emerald-600 text-white", off: "text-emerald-700 hover:bg-emerald-50" },
  { key: "izin", label: "Izin", on: "bg-blue-600 text-white", off: "text-blue-700 hover:bg-blue-50" },
  { key: "sakit", label: "Sakit", on: "bg-amber-500 text-white", off: "text-amber-700 hover:bg-amber-50" },
  { key: "alfa", label: "Alfa", on: "bg-red-600 text-white", off: "text-red-700 hover:bg-red-50" },
]

const today = () => new Date().toLocaleDateString("en-CA") // YYYY-MM-DD (waktu lokal perangkat)
const thisMonth = () => today().slice(0, 7)

export default function Absensi() {
  const toast = useToast()
  const kelas = useQuery("/kelas-saya", getKelasSaya)
  const [kelasId, setKelasId] = useState("")
  const [tab, setTab] = useState("harian")
  const [tanggal, setTanggal] = useState(today())
  const [bulan, setBulan] = useState(thisMonth())
  const [periode, setPeriode] = useState("bulan") // rekap: per bulan atau per semester

  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [sudahDiisi, setSudahDiisi] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [rekap, setRekap] = useState(null)

  const kelasList = kelas.data || []
  const selected = kelasId || String(kelasList[0]?.id_kelas || "")

  const muat = useCallback(async () => {
    if (!selected) return
    setLoading(true)
    setError(null)
    try {
      if (tab === "harian") {
        const res = await getAbsensi(selected, tanggal)
        // Siswa yang belum pernah diabsen diisi "hadir" sebagai awal (belum tersimpan sampai tombol Simpan ditekan)
        setRows(res.data.map((r) => ({ ...r, status: r.status || "hadir" })))
        setSudahDiisi(res.sudah_diisi)
        setDirty(!res.sudah_diisi)
      } else {
        setRekap(await getRekapAbsensi(selected, bulan, periode === "semester" ? "semester" : undefined))
      }
    } catch (err) {
      setError(err)
    } finally {
      setLoading(false)
    }
  }, [selected, tanggal, bulan, tab, periode])

  useEffect(() => { muat() }, [muat])

  const ubah = (id, patch) => { setRows((r) => r.map((x) => (x.id_siswa === id ? { ...x, ...patch } : x))); setDirty(true) }
  const semuaHadir = () => { setRows((r) => r.map((x) => ({ ...x, status: "hadir", keterangan: "" }))); setDirty(true) }

  const ringkas = useMemo(() => {
    const c = { hadir: 0, izin: 0, sakit: 0, alfa: 0 }
    rows.forEach((r) => { c[r.status] = (c[r.status] || 0) + 1 })
    return c
  }, [rows])

  const simpan = async () => {
    setSaving(true)
    try {
      const res = await simpanAbsensi({
        kelas_id: Number(selected), tanggal,
        items: rows.map((r) => ({ id_siswa: r.id_siswa, status: r.status, keterangan: r.status === "hadir" ? "" : r.keterangan || "" })),
      })
      toast.success(res?.wa_dijadwalkan > 0
        ? `Absensi tersimpan. ${res.wa_dijadwalkan} orang tua siswa alfa akan dikabari lewat WhatsApp sekitar 3 menit lagi.`
        : "Absensi tersimpan")
      setSudahDiisi(true)
      setDirty(false)
    } catch (err) {
      toast.error(err.message)
    } finally {
      setSaving(false)
    }
  }

  const kolomRekap = [
    { key: "nama", header: "Siswa", primary: true, render: (r) => <span className="font-semibold text-slate-900">{r.nama_siswa}</span> },
    { key: "hadir", header: "Hadir", align: "center" },
    { key: "izin", header: "Izin", align: "center" },
    { key: "sakit", header: "Sakit", align: "center" },
    { key: "alfa", header: "Alfa", align: "center", render: (r) => <span className={r.alfa > 0 ? "font-bold text-red-600" : ""}>{r.alfa}</span> },
    { key: "persen", header: "Kehadiran", align: "center", render: (r) => <Badge color={r.persen >= 90 ? "green" : r.persen >= 75 ? "amber" : "red"}>{r.persen}%</Badge> },
  ]

  return (
    <>
      <PageHeader title="Absensi Siswa" subtitle="Catat kehadiran harian dan lihat rekap per bulan atau per semester" />

      {kelas.error && !kelas.data ? <Card><ErrorState error={kelas.error} onRetry={kelas.refetch} /></Card> : kelas.loading && !kelas.data ? (
        <Skeleton className="h-40 rounded-2xl" />
      ) : kelasList.length === 0 ? (
        <Card><EmptyState icon={HiOutlineClipboardCheck} title="Belum ada kelas"
          text="Absensi muncul bila Anda wali kelas atau punya jadwal mengajar di suatu kelas." /></Card>
      ) : (
        <>
          <Card className="mb-4 grid gap-3 p-4 sm:grid-cols-3">
            <Select label="Kelas" value={selected} onChange={(e) => setKelasId(e.target.value)}>
              {kelasList.map((k) => <option key={k.id_kelas} value={k.id_kelas}>{k.nama_kelas}</option>)}
            </Select>
            {tab === "harian"
              ? <Input label="Tanggal" type="date" max={today()} value={tanggal} onChange={(e) => e.target.value && setTanggal(e.target.value)} />
              : <Select label="Periode rekap" value={periode} onChange={(e) => setPeriode(e.target.value)}>
                <option value="bulan">Per bulan</option>
                <option value="semester">Per semester</option>
              </Select>}
            <div className="flex items-end gap-2">
              {[["harian", "Input harian"], ["rekap", "Rekap"]].map(([k, l]) => (
                <button key={k} onClick={() => setTab(k)}
                  className={clsx("flex-1 rounded-xl px-3 py-2.5 text-sm font-semibold transition",
                    tab === k ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200")}>{l}</button>
              ))}
            </div>
            {tab === "rekap" && periode === "bulan" && (
              <Input label="Bulan" type="month" max={thisMonth()} value={bulan} onChange={(e) => e.target.value && setBulan(e.target.value)} />
            )}
          </Card>

          {error ? <Card><ErrorState error={error} onRetry={muat} /></Card> : loading ? (
            <div className="space-y-3">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-16 rounded-2xl" />)}</div>
          ) : tab === "harian" ? (
            rows.length === 0 ? (
              <Card><EmptyState icon={HiOutlineClipboardCheck} title="Kelas ini belum punya siswa" /></Card>
            ) : (
              <>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap gap-2 text-xs font-semibold">
                    <Badge color="green">Hadir {ringkas.hadir}</Badge><Badge color="blue">Izin {ringkas.izin}</Badge>
                    <Badge color="amber">Sakit {ringkas.sakit}</Badge><Badge color="red">Alfa {ringkas.alfa}</Badge>
                    {!sudahDiisi && <Badge color="slate">Belum disimpan</Badge>}
                  </div>
                  <Button variant="secondary" size="sm" onClick={semuaHadir}>Semua hadir</Button>
                </div>

                <ul className="space-y-2">
                  {rows.map((r, i) => (
                    <li key={r.id_siswa} className="card p-3 sm:p-4">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <p className="min-w-0 font-semibold text-slate-900"><span className="mr-2 text-slate-400">{i + 1}.</span>{r.nama_siswa}</p>
                        <div className="grid grid-cols-4 gap-1 rounded-xl bg-slate-50 p-1 sm:w-80">
                          {STATUS.map((s) => (
                            <button key={s.key} type="button" onClick={() => ubah(r.id_siswa, { status: s.key })} aria-pressed={r.status === s.key}
                              className={clsx("rounded-lg py-2 text-xs font-bold transition", r.status === s.key ? s.on : s.off)}>{s.label}</button>
                          ))}
                        </div>
                      </div>
                      {r.status !== "hadir" && (
                        <input className="input mt-3" placeholder="Keterangan (opsional)" value={r.keterangan || ""} maxLength={300}
                          onChange={(e) => ubah(r.id_siswa, { keterangan: e.target.value })} aria-label={`Keterangan ${r.nama_siswa}`} />
                      )}
                    </li>
                  ))}
                </ul>

                <div className="sticky bottom-0 -mx-4 mt-4 border-t border-slate-200 bg-white/90 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-2xl sm:border">
                  <Button onClick={simpan} loading={saving} disabled={!dirty} className="w-full sm:w-auto">{sudahDiisi ? "Simpan Perubahan" : "Simpan Absensi"}</Button>
                </div>
              </>
            )
          ) : (
            <>
              <p className="mb-3 text-sm text-slate-500">
                {periode === "semester" && rekap?.dari ? `Semester ${fmtTanggal(rekap.dari)} – ${fmtTanggal(rekap.sampai)} · ` : ""}
                Hari yang sudah tercatat {periode === "semester" ? "dalam semester ini" : "bulan ini"}: <b>{rekap?.hari_tercatat ?? 0}</b>
              </p>
              <ResponsiveTable columns={kolomRekap} rows={rekap?.data || []} rowKey={(r) => r.id_siswa}
                empty={<EmptyState icon={HiOutlineClipboardCheck} title="Belum ada data absensi" />} />
            </>
          )}
        </>
      )}
    </>
  )
}
