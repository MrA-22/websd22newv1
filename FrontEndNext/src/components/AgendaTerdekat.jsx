"use client"

import Link from "next/link"
import clsx from "clsx"
import { HiOutlineCalendar } from "react-icons/hi"
import { getKegiatan } from "../lib/api"
import { useQuery } from "../lib/hooks"
import { tanggal } from "../lib/format"
import { Card, Skeleton } from "./ui"

const DOT = { kegiatan: "bg-blue-500", libur: "bg-red-500", ujian: "bg-amber-500", rapat: "bg-indigo-500" }

/** Beberapa agenda terdekat untuk beranda. Disembunyikan bila tidak ada agenda. */
export default function AgendaTerdekat({ limit = 4 }) {
  const { data, loading } = useQuery("/kegiatan?mendatang=12", () => getKegiatan({ mendatang: 12 }))
  const hari = new Date().toLocaleDateString("en-CA")
  const list = (data || [])
    .filter((k) => (k.tanggal_selesai || k.selesai || k.tanggal_mulai || k.mulai || "") >= hari)
    .slice(0, limit)
  if (loading && !data) return <Skeleton className="h-32 rounded-2xl" />
  if (!list.length) return null
  return (
    <section aria-label="Agenda terdekat">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900 sm:text-xl">
          <HiOutlineCalendar className="h-5 w-5 text-blue-600" /> Agenda Terdekat
        </h2>
        <Link href="/kalender" className="text-sm font-semibold text-blue-600 hover:underline">Lihat kalender →</Link>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2">
        {list.map((k) => {
          const mulai = k.tanggal_mulai || k.mulai || ""
          const kat = k.kategori || k.jenis || "kegiatan"
          return (
            <li key={k.id}>
              <Card className="flex items-start gap-3 p-4">
                <span className="flex w-14 shrink-0 flex-col items-center rounded-xl bg-blue-50 py-1.5 text-blue-700">
                  <span className="text-xl font-extrabold leading-none">{Number(mulai.slice(8, 10))}</span>
                  <span className="text-[10px] font-semibold uppercase">{tanggal(mulai, { month: "short" })}</span>
                </span>
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 font-semibold text-slate-900">
                    <span className={clsx("h-2 w-2 shrink-0 rounded-full", DOT[kat] || "bg-blue-500")} />
                    <span className="truncate">{k.judul}</span>
                  </p>
                  {k.lokasi && <p className="mt-0.5 text-xs text-slate-500">{k.lokasi}</p>}
                  {k.deskripsi && <p className="mt-1 line-clamp-1 text-xs text-slate-500">{k.deskripsi}</p>}
                </div>
              </Card>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
