"use client"

import { useState } from "react"
import Link from "next/link"
import { HiOutlineChevronLeft, HiOutlineChevronRight, HiOutlinePhotograph } from "react-icons/hi"
import { getAlbum } from "../lib/api"
import { useQuery } from "../lib/hooks"
import { tanggal } from "../lib/format"
import { Button, Card, EmptyState, ErrorState, Modal, Skeleton } from "../components/ui"

export default function AlbumDetail({ id, initial = null }) {
  const { data, loading, error, refetch } = useQuery(`/album/${id}`, () => getAlbum(id), { initialData: initial })
  const [aktif, setAktif] = useState(null) // indeks foto yang dibuka
  const foto = data?.foto || []

  const geser = (d) => setAktif((i) => (i + d + foto.length) % foto.length)

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <Link href="/galery" className="text-sm font-medium text-blue-600 hover:underline">← Semua album</Link>

      {error && !data ? <div className="mt-4"><ErrorState error={error} onRetry={refetch} /></div> : loading && !data ? (
        <div className="mt-4 space-y-4"><Skeleton className="h-10 w-64" /><Skeleton className="h-64 rounded-2xl" /></div>
      ) : data && (
        <>
          <h1 className="gradient-text mt-3 text-3xl font-extrabold">{data.judul}</h1>
          <p className="mt-1 text-sm text-slate-500">{tanggal(data.tanggal)} · {foto.length} foto</p>
          {data.deskripsi && <p className="mt-3 max-w-3xl whitespace-pre-line text-slate-700">{data.deskripsi}</p>}

          {foto.length === 0 ? (
            <Card className="mt-6"><EmptyState icon={HiOutlinePhotograph} title="Album ini belum berisi foto" /></Card>
          ) : (
            <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
              {foto.map((f, i) => (
                <button key={f.id} onClick={() => setAktif(i)} className="group aspect-square overflow-hidden rounded-2xl bg-slate-100 shadow-soft" aria-label={`Buka foto ${i + 1}`}>
                  <img src={f.url} alt={f.keterangan || `${data.judul} ${i + 1}`} loading="lazy" decoding="async" className="h-full w-full object-cover transition duration-500 group-hover:scale-110" />
                </button>
              ))}
            </div>
          )}

          <Modal open={aktif != null} onClose={() => setAktif(null)} title={`${data.judul} (${(aktif ?? 0) + 1}/${foto.length})`} size="lg"
            footer={foto.length > 1 && <>
              <Button variant="secondary" icon={HiOutlineChevronLeft} onClick={() => geser(-1)}>Sebelumnya</Button>
              <Button variant="secondary" onClick={() => geser(1)}>Berikutnya <HiOutlineChevronRight className="h-4 w-4" aria-hidden="true" /></Button>
            </>}>
            {aktif != null && foto[aktif] && <img src={foto[aktif].url} alt={foto[aktif].keterangan || data.judul} className="max-h-[65vh] w-full rounded-xl object-contain" />}
          </Modal>
        </>
      )}
    </div>
  )
}
