"use client"

import { useState } from "react"
import Link from "next/link"
import { HiOutlinePhotograph } from "react-icons/hi"
import { getAlbumList, getArtikel } from "../lib/api"
import { tanggal } from "../lib/format"
import { useQuery } from "../lib/hooks"
import { Card, EmptyState, ErrorState, Modal, Skeleton } from "../components/ui"

export default function GaleryHome({ initial = null }) {
  const { data, loading, error, refetch } = useQuery("/artikel", getArtikel, { persist: true, initialData: initial })
  const album = useQuery("/album", getAlbumList, { persist: true })
  const [active, setActive] = useState(null)
  const photos = (data || []).filter((a) => a.foto_url)

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <h1 className="gradient-text text-3xl font-extrabold">Galeri</h1>
      <p className="mb-8 mt-1 text-sm text-slate-500">Dokumentasi kegiatan sekolah.</p>

      {album.data?.length > 0 && (
        <section className="mb-12" aria-labelledby="judul-album">
          <h2 id="judul-album" className="mb-4 text-xl font-bold text-slate-900">Album Kegiatan</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {album.data.map((a) => (
              <Link key={a.id} href={`/galery/${a.id}`} className="group overflow-hidden rounded-2xl bg-white shadow-soft ring-1 ring-slate-100 transition hover:shadow-lift">
                <div className="aspect-video bg-slate-100">
                  {a.cover_url && <img src={a.cover_url} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />}
                </div>
                <div className="p-4">
                  <h3 className="font-semibold text-slate-900">{a.judul}</h3>
                  <p className="mt-0.5 text-xs text-slate-500">{tanggal(a.tanggal)} · {a.jumlah_foto} foto</p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {album.data?.length > 0 && photos.length > 0 && <h2 className="mb-4 text-xl font-bold text-slate-900">Foto dari Artikel</h2>}

      {error && !data ? <ErrorState error={error} onRetry={refetch} /> : loading && !data ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="aspect-square rounded-2xl" />)}</div>
      ) : photos.length === 0 ? (
        album.data?.length > 0 ? null : <Card><EmptyState icon={HiOutlinePhotograph} title="Belum ada foto" /></Card>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
          {photos.map((p) => (
            <button key={p.id_artikel} onClick={() => setActive(p)} className="group relative aspect-square overflow-hidden rounded-2xl bg-slate-100 shadow-soft">
              <img src={p.foto_url} alt={p.judul} loading="lazy" decoding="async" className="h-full w-full object-cover transition duration-500 group-hover:scale-110" />
              <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-900/70 to-transparent p-3 text-left text-xs font-semibold text-white opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">
                {p.judul}
              </span>
            </button>
          ))}
        </div>
      )}

      <Modal open={!!active} onClose={() => setActive(null)} title={active?.judul || ""} size="lg">
        {active && <img src={active.foto_url} alt={active.judul} className="max-h-[70vh] w-full rounded-xl object-contain" />}
      </Modal>
    </div>
  )
}
