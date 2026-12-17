"use client"

import { useState } from "react"
import clsx from "clsx"
import { HiOutlineCalendar } from "react-icons/hi"
import { getJadwalSaya } from "../lib/api"
import { useQuery } from "../lib/hooks"
import { HARI, hhmm } from "../lib/format"
import { Card, EmptyState, Skeleton } from "./ui"

/** Jadwal pelajaran kelas anak di portal orang tua. */
export default function JadwalSaya() {
  const { data, loading } = useQuery("/jadwal-saya", getJadwalSaya)
  const hariIni = HARI[(new Date().getDay() + 6) % 7] // Senin = indeks 0
  const [hari, setHari] = useState(HARI.includes(hariIni) ? hariIni : HARI[0])
  const list = data?.data || []
  const hariAda = HARI.filter((h) => list.some((j) => j.hari === h))
  const aktif = hariAda.includes(hari) ? hari : hariAda[0]
  const isi = list.filter((j) => j.hari === aktif).sort((a, b) => String(a.jam_mulai).localeCompare(String(b.jam_mulai)))

  return (
    <Card className="overflow-hidden">
      <div className="border-b border-slate-100 px-5 py-4">
        <h2 className="flex items-center gap-2 font-bold text-slate-900"><HiOutlineCalendar className="h-5 w-5 text-indigo-600" aria-hidden="true" /> Jadwal Pelajaran{data?.kelas ? ` · Kelas ${data.kelas}` : ""}</h2>
      </div>
      {loading && !data ? <div className="p-5"><Skeleton className="h-24" /></div> : hariAda.length === 0 ? (
        <EmptyState icon={HiOutlineCalendar} title="Jadwal belum tersedia" text="Jadwal akan tampil setelah diatur oleh admin." />
      ) : (
        <>
          <div className="flex gap-1.5 overflow-x-auto px-5 pt-4" role="tablist" aria-label="Pilih hari">
            {hariAda.map((h) => (
              <button key={h} type="button" role="tab" aria-selected={aktif === h} onClick={() => setHari(h)}
                className={clsx("shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold transition", aktif === h ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200")}>
                {h}{h === hariIni ? " · hari ini" : ""}
              </button>
            ))}
          </div>
          <ul className="divide-y divide-slate-100 px-5 pb-2 pt-2">
            {isi.map((j) => (
              <li key={j.id} className="flex items-center gap-3 py-3">
                <span className="shrink-0 rounded-lg bg-blue-50 px-2.5 py-1.5 text-center text-xs font-bold leading-tight text-blue-700">{hhmm(j.jam_mulai)}<br />{hhmm(j.jam_selesai)}</span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-slate-900">{j.mapel?.mapel || "Istirahat"}</span>
                  {j.guru?.nama_guru && <span className="block truncate text-xs text-slate-500">{j.guru.nama_guru}</span>}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  )
}
