"use client"

import { useState } from "react"
import Link from "next/link"
import { HiOutlineArrowLeft } from "react-icons/hi"
import { getAlbumById } from "../lib/api"
import { useQuery } from "../lib/hooks"
import { tanggal } from "../lib/format"
import { EmptyState, ErrorState, Modal, Skeleton } from "../components/ui"

export default function AlbumDetail({ id, initial = null }) {
  const { data, loading, error, refetch } = useQuery(`/album/${id}`, () => getAlbumById(id), { initialData: initial })
  const [aktif, setAktif] = useState(null)

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12">
      <Link href="/galery" className="mb-6 inline-flex items-center gap-1.5 text-sm font-semibold text-blue-600 hover:underline">
        <HiOutlineArrowLeft className="h-4 w-4" /> Semua album
      </Link>
      {loading && !data ? <Skeleton className="h-64 rounded-2xl" /> : error && !data ? <ErrorState error={error} onRetry={refetch} /> : (
        <>
          <h1 className="gradient-text text-3xl font-extrabold">{data.judul}</h1>
          <p className="mb-6 mt-1 text-sm text-slate-500">{data.tanggal ? tanggal(data.tanggal) : ""}{data.deskripsi ? ` · ${data.deskripsi}` : ""}</p>
          {!data.foto.length ? <EmptyState title="Album ini belum berisi foto" /> : (
            <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
              {data.foto.map((f) => (
                <button key={f.id} onClick={() => setAktif(f)} className="group aspect-square overflow-hidden rounded-2xl bg-slate-100 shadow-soft">
                  <img src={f.url} alt={f.keterangan || data.judul} loading="lazy" decoding="async" className="h-full w-full object-cover transition duration-500 group-hover:scale-110" />
                </button>
              ))}
            </div>
          )}
          <Modal open={!!aktif} onClose={() => setAktif(null)} title={data.judul} size="lg">
            {aktif && <img src={aktif.url} alt={aktif.keterangan || data.judul} className="max-h-[70vh] w-full rounded-xl object-contain" />}
          </Modal>
        </>
      )}
    </div>
  )
}
