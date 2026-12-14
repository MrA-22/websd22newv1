"use client"

import { useMemo, useState } from "react"
import clsx from "clsx"
import { HiOutlineCalendar, HiOutlineChevronLeft, HiOutlineChevronRight, HiOutlineLocationMarker } from "react-icons/hi"
import { getKegiatan } from "../lib/api"
import { useQuery } from "../lib/hooks"
import { tanggal } from "../lib/format"
import { Badge, Button, Card, ErrorState, Skeleton } from "../components/ui"

export const KATEGORI = {
  kegiatan: { label: "Kegiatan", dot: "bg-blue-500", badge: "blue" },
  libur: { label: "Libur", dot: "bg-red-500", badge: "red" },
  ujian: { label: "Ujian", dot: "bg-amber-500", badge: "amber" },
  rapat: { label: "Rapat", dot: "bg-indigo-500", badge: "indigo" },
}
const HARI = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"]
const pad = (n) => String(n).padStart(2, "0")
const iso = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`

export default function Kalender() {
  const { data, loading, error, refetch } = useQuery("/kegiatan", getKegiatan)
  const sekarang = new Date()
  const hariIni = iso(sekarang.getFullYear(), sekarang.getMonth(), sekarang.getDate())
  const [bulan, setBulan] = useState({ y: sekarang.getFullYear(), m: sekarang.getMonth() })
  const [dipilih, setDipilih] = useState(hariIni)

  const sel = (tgl) => (data || []).filter((k) => k.tanggal_mulai <= tgl && (k.tanggal_selesai || k.tanggal_mulai) >= tgl)

  const sel42 = useMemo(() => {
    const awal = new Date(bulan.y, bulan.m, 1)
    const offset = (awal.getDay() + 6) % 7 // Senin = 0
    const jumlah = new Date(bulan.y, bulan.m + 1, 0).getDate()
    return Array.from({ length: Math.ceil((offset + jumlah) / 7) * 7 }, (_, i) => {
      const d = i - offset + 1
      return d >= 1 && d <= jumlah ? iso(bulan.y, bulan.m, d) : null
    })
  }, [bulan])

  const pindah = (n) => setBulan(({ y, m }) => { const t = new Date(y, m + n, 1); return { y: t.getFullYear(), m: t.getMonth() } })
  const namaBulan = new Date(bulan.y, bulan.m, 1).toLocaleDateString("id-ID", { month: "long", year: "numeric" })
  const awalBulan = iso(bulan.y, bulan.m, 1)
  const akhirBulan = iso(bulan.y, bulan.m, new Date(bulan.y, bulan.m + 1, 0).getDate())
  const bulanIni = (data || []).filter((k) => k.tanggal_mulai <= akhirBulan && (k.tanggal_selesai || k.tanggal_mulai) >= awalBulan)
  const terpilih = sel(dipilih)

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <h1 className="gradient-text text-3xl font-extrabold">Kalender Kegiatan</h1>
      <p className="mb-6 mt-1 text-sm text-slate-500">Agenda sekolah, ujian, rapat, dan hari libur.</p>

      {error && !data ? <ErrorState error={error} onRetry={refetch} /> : (
        <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
          <Card className="p-4 sm:p-5">
            <div className="mb-4 flex items-center justify-between">
              <Button variant="secondary" size="sm" icon={HiOutlineChevronLeft} onClick={() => pindah(-1)} aria-label="Bulan sebelumnya" />
              <h2 className="text-lg font-bold capitalize text-slate-900">{namaBulan}</h2>
              <Button variant="secondary" size="sm" icon={HiOutlineChevronRight} onClick={() => pindah(1)} aria-label="Bulan berikutnya" />
            </div>
            {loading && !data ? <Skeleton className="h-72 rounded-xl" /> : (
              <>
                <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-slate-400">{HARI.map((h) => <div key={h} className="py-1">{h}</div>)}</div>
                <div className="grid grid-cols-7 gap-1">
                  {sel42.map((tgl, i) => {
                    if (!tgl) return <div key={i} />
                    const acara = sel(tgl)
                    const aktif = tgl === dipilih
                    return (
                      <button key={tgl} onClick={() => setDipilih(tgl)} aria-label={`${tanggal(tgl)}${acara.length ? `, ${acara.length} acara` : ""}`}
                        className={clsx("flex min-h-[3.25rem] flex-col items-center rounded-xl border p-1 text-sm transition sm:min-h-[4.25rem]",
                          aktif ? "border-blue-500 bg-blue-50" : "border-transparent hover:bg-slate-50",
                          tgl === hariIni && !aktif && "border-blue-200")}>
                        <span className={clsx("font-semibold", tgl === hariIni ? "text-blue-700" : "text-slate-700")}>{Number(tgl.slice(8))}</span>
                        <span className="mt-1 flex flex-wrap justify-center gap-0.5">
                          {acara.slice(0, 3).map((k) => <span key={k.id} className={clsx("h-1.5 w-1.5 rounded-full", KATEGORI[k.kategori]?.dot || "bg-slate-400")} />)}
                        </span>
                      </button>
                    )
                  })}
                </div>
                <div className="mt-4 flex flex-wrap gap-3 text-xs text-slate-500">
                  {Object.entries(KATEGORI).map(([k, v]) => <span key={k} className="flex items-center gap-1.5"><span className={clsx("h-2 w-2 rounded-full", v.dot)} />{v.label}</span>)}
                </div>
              </>
            )}
          </Card>

          <div className="space-y-4">
            <Card className="p-4">
              <h3 className="mb-3 font-bold text-slate-900">{tanggal(dipilih)}</h3>
              {terpilih.length === 0 ? <p className="text-sm text-slate-500">Tidak ada agenda pada tanggal ini.</p> : (
                <ul className="space-y-3">
                  {terpilih.map((k) => <Acara key={k.id} k={k} />)}
                </ul>
              )}
            </Card>
            <Card className="p-4">
              <h3 className="mb-3 font-bold text-slate-900">Agenda bulan ini</h3>
              {bulanIni.length === 0 ? <p className="text-sm text-slate-500">Belum ada agenda.</p> : (
                <ul className="space-y-2.5">
                  {bulanIni.map((k) => (
                    <li key={k.id} className="flex items-start gap-2.5 text-sm">
                      <span className={clsx("mt-1.5 h-2 w-2 shrink-0 rounded-full", KATEGORI[k.kategori]?.dot)} />
                      <div className="min-w-0"><p className="font-medium text-slate-800">{k.judul}</p>
                        <p className="text-xs text-slate-500">{tanggal(k.tanggal_mulai, { day: "2-digit", month: "short" })}{k.tanggal_selesai ? ` – ${tanggal(k.tanggal_selesai, { day: "2-digit", month: "short" })}` : ""}</p></div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </div>
      )}
    </div>
  )
}

function Acara({ k }) {
  return (
    <li className="rounded-xl bg-slate-50 p-3">
      <div className="flex items-center gap-2"><Badge color={KATEGORI[k.kategori]?.badge}>{KATEGORI[k.kategori]?.label}</Badge><p className="font-semibold text-slate-900">{k.judul}</p></div>
      {k.lokasi && <p className="mt-1 flex items-center gap-1 text-xs text-slate-500"><HiOutlineLocationMarker className="h-3.5 w-3.5" />{k.lokasi}</p>}
      {k.deskripsi && <p className="mt-1 text-sm text-slate-600">{k.deskripsi}</p>}
    </li>
  )
}
