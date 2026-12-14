"use client"

import Link from "next/link"
import { HiOutlinePhotograph } from "react-icons/hi"
import { getAlbum } from "../lib/api"
import { useQuery } from "../lib/hooks"
import { tanggal } from "../lib/format"
import { Card, EmptyState, ErrorState, Skeleton } from "./ui"

export default function AlbumGrid({ initial = null, showEmpty = true }) {
  const { data, loading, error, refetch } = useQuery("/album", getAlbum, { initialData: initial })

  if (error && !data) return <ErrorState error={error} onRetry={refetch} />
  if (loading && !data) return <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-64 rounded-2xl" />)}</div>
  if (!data?.length) return showEmpty ? <Card><EmptyState icon={HiOutlinePhotograph} title="Belum ada album" /></Card> : null

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {data.map((a) => (
        <Link key={a.id} href={`/album/${a.id}`} className="card group overflow-hidden transition hover:-translate-y-1 hover:shadow-lift">
          <div className="aspect-[4/3] overflow-hidden bg-slate-100">
            {a.sampul_url
              ? <img src={a.sampul_url} alt={a.judul} loading="lazy" decoding="async" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
              : <div className="flex h-full items-center justify-center text-slate-300"><HiOutlinePhotograph className="h-12 w-12" /></div>}
          </div>
          <div className="p-4">
            <h3 className="line-clamp-1 font-bold text-slate-900">{a.judul}</h3>
            <p className="mt-0.5 text-xs text-slate-500">{a.jumlah_foto} foto{a.tanggal ? ` · ${tanggal(a.tanggal)}` : ""}</p>
          </div>
        </Link>
      ))}
    </div>
  )
}
