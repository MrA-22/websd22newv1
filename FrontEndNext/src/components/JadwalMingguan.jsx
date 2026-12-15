"use client"

import clsx from "clsx"
import { HiOutlineCalendar } from "react-icons/hi"
import { HARI, hhmm } from "../lib/format"
import { Badge, Card, EmptyState } from "./ui"

/** Jadwal per hari (Senin–Sabtu). hariIni disorot. tampilKelas=true untuk jadwal guru (menampilkan nama kelas). */
export default function JadwalMingguan({ data = [], hariIni, tampilKelas = false }) {
  if (!data.length) return <Card><EmptyState icon={HiOutlineCalendar} title="Belum ada jadwal" text="Jadwal akan tampil setelah diatur oleh admin." /></Card>

  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {HARI.map((h) => {
        const items = data.filter((j) => j.hari === h)
        if (!items.length) return null
        const sekarang = h === hariIni
        return (
          <Card key={h} className={clsx("p-4", sekarang && "ring-2 ring-blue-500/60")}>
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-bold text-slate-900">{h}</h3>
              {sekarang && <Badge color="blue">Hari ini</Badge>}
            </div>
            <ul className="space-y-2">
              {items.map((j) => (
                <li key={j.id} className="flex items-center gap-3 rounded-xl bg-slate-50 px-3 py-2">
                  <span className="w-[4.5rem] shrink-0 text-xs font-bold text-blue-700">{hhmm(j.jam_mulai)}–{hhmm(j.jam_selesai)}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-slate-900">{j.mapel?.mapel || "-"}</p>
                    <p className="truncate text-xs text-slate-500">{tampilKelas ? `Kelas ${j.kelas?.nama_kelas || "-"}` : j.guru?.nama_guru || "-"}</p>
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        )
      })}
    </div>
  )
}
