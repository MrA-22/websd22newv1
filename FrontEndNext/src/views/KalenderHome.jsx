"use client"

import { useState } from "react"
import clsx from "clsx"
import { HiOutlineCalendar, HiOutlineChevronLeft, HiOutlineChevronRight, HiOutlineLocationMarker } from "react-icons/hi"
import { geserBulan, hariCakup, hariIniStr, bulanSekarang, namaBulan, rentangTanggal, JENIS, useKegiatanBulan } from "../lib/kegiatan"
import { Badge, Button, Card, EmptyState, ErrorState, Skeleton } from "../components/ui"

const HARI = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"]

export default function KalenderHome() {
  const [bulan, setBulan] = useState(bulanSekarang())
  const [dipilih, setDipilih] = useState(null)
  const [reload, setReload] = useState(0)
  const { data, loading, error } = useKegiatanBulan(bulan, reload)

  const hariIni = hariIniStr()
  const [y, m] = bulan.split("-").map(Number)
  const offset = (new Date(y, m - 1, 1).getDay() + 6) % 7 // pekan dimulai Senin
  const jumlahHari = new Date(y, m, 0).getDate()
  const tgl = (d) => `${bulan}-${String(d).padStart(2, "0")}`
  const events = data || []
  const daftar = dipilih ? events.filter((e) => hariCakup(e, dipilih)) : events
  const sel = [...Array(offset).fill(null), ...Array.from({ length: jumlahHari }, (_, i) => i + 1)]

  const pindah = (delta) => { setBulan(geserBulan(bulan, delta)); setDipilih(null) }

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <h1 className="gradient-text text-3xl font-extrabold">Kalender Kegiatan</h1>
      <p className="mb-6 mt-1 text-sm text-slate-500">Agenda, ujian, rapat, dan hari libur sekolah.</p>

      <div className="mb-4 flex items-center justify-between gap-2">
        <Button variant="secondary" size="sm" icon={HiOutlineChevronLeft} onClick={() => pindah(-1)} aria-label="Bulan sebelumnya" />
        <h2 className="text-lg font-bold capitalize text-slate-900">{namaBulan(bulan)}</h2>
        <div className="flex gap-2">
          {bulan !== bulanSekarang() && <Button variant="soft" size="sm" onClick={() => { setBulan(bulanSekarang()); setDipilih(null) }}>Hari ini</Button>}
          <Button variant="secondary" size="sm" icon={HiOutlineChevronRight} onClick={() => pindah(1)} aria-label="Bulan berikutnya" />
        </div>
      </div>

      {error ? (
        <Card><ErrorState error={error} onRetry={() => setReload((n) => n + 1)} /></Card>
      ) : (
        <>
          <Card className="mb-3 p-2 sm:p-4">
            <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-slate-400">
              {HARI.map((h) => <div key={h} className="py-1">{h}</div>)}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {sel.map((d, i) => {
                if (d == null) return <div key={`k${i}`} />
                const hari = tgl(d)
                const ev = events.filter((e) => hariCakup(e, hari))
                const jenis = [...new Set(ev.map((e) => e.jenis))].slice(0, 3)
                const aktif = dipilih === hari
                return (
                  <button key={hari} type="button" onClick={() => setDipilih(aktif ? null : hari)}
                    aria-pressed={aktif} aria-label={`${d} ${namaBulan(bulan)}${ev.length ? `, ${ev.length} kegiatan` : ""}`}
                    className={clsx("flex h-12 flex-col items-center justify-center rounded-xl text-sm font-medium transition sm:h-16",
                      aktif ? "bg-blue-600 text-white" : hari === hariIni ? "bg-blue-50 text-blue-700 ring-1 ring-blue-300" : "text-slate-700 hover:bg-slate-100")}>
                    <span>{d}</span>
                    <span className="mt-1 flex h-1.5 gap-0.5">
                      {jenis.map((j) => <span key={j} className={clsx("h-1.5 w-1.5 rounded-full", aktif ? "bg-white" : JENIS[j]?.dot)} />)}
                    </span>
                  </button>
                )
              })}
            </div>
            <div className="mt-3 flex flex-wrap gap-3 border-t border-slate-100 pt-3 text-xs text-slate-500">
              {Object.entries(JENIS).map(([k, j]) => <span key={k} className="flex items-center gap-1.5"><span className={clsx("h-2 w-2 rounded-full", j.dot)} />{j.label}</span>)}
            </div>
          </Card>

          <div className="mb-2 flex items-center justify-between">
            <h3 className="font-bold text-slate-900">{dipilih ? `Kegiatan tanggal ${Number(dipilih.slice(8))} ${namaBulan(bulan)}` : `Semua kegiatan ${namaBulan(bulan)}`}</h3>
            {dipilih && <Button variant="ghost" size="sm" onClick={() => setDipilih(null)}>Tampilkan semua</Button>}
          </div>

          {loading ? (
            <div className="space-y-3">{[0, 1].map((i) => <Skeleton key={i} className="h-20 rounded-2xl" />)}</div>
          ) : daftar.length === 0 ? (
            <Card><EmptyState icon={HiOutlineCalendar} title="Tidak ada kegiatan" text={dipilih ? "Belum ada agenda pada tanggal ini." : "Belum ada agenda pada bulan ini."} /></Card>
          ) : (
            <ul className="space-y-3">
              {daftar.map((e) => (
                <li key={e.id}>
                  <Card className="p-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="font-semibold text-slate-900">{e.judul}</h4>
                      <Badge color={JENIS[e.jenis]?.color}>{JENIS[e.jenis]?.label || e.jenis}</Badge>
                    </div>
                    <p className="mt-1 text-sm text-slate-600">{rentangTanggal(e)}</p>
                    {e.lokasi && <p className="mt-1 flex items-center gap-1 text-sm text-slate-500"><HiOutlineLocationMarker className="h-4 w-4" aria-hidden="true" />{e.lokasi}</p>}
                    {e.deskripsi && <p className="mt-2 whitespace-pre-line text-sm text-slate-600">{e.deskripsi}</p>}
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  )
}
