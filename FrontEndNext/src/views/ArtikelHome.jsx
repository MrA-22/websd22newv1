"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { HiOutlineNewspaper } from "react-icons/hi"
import { getArtikel } from "../lib/api"
import { useQuery, usePagination } from "../lib/hooks"
import { tanggal } from "../lib/format"
import { Card, EmptyState, ErrorState, Pagination, SearchBox, Skeleton } from "../components/ui"

function getArticleId(a) {
  return a?.id_artikel ?? a?.id ?? a?.slug ?? null
}

export default function ArtikelHome({ initial = null }) {
  const { data, loading, error, refetch } = useQuery("/artikel", getArtikel, { persist: true, initialData: initial })
  const [q, setQ] = useState("")

  const list = useMemo(() => {
    if (Array.isArray(data)) return data
    if (Array.isArray(data?.artikel)) return data.artikel
    return []
  }, [data])

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase()
    if (!term) return list
    return list.filter((a) => `${a?.judul ?? ""} ${a?.penulis ?? ""} ${a?.ringkasan ?? ""}`.toLowerCase().includes(term))
  }, [list, q])

  const pg = usePagination(filtered, 9)

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="gradient-text text-3xl font-extrabold">Artikel Sekolah</h1>
          <p className="mt-1 text-sm text-slate-500">Kabar, kegiatan, dan informasi terbaru dari sekolah.</p>
        </div>
        <SearchBox value={q} onChange={(v) => { setQ(v); pg.setPage(1) }} placeholder="Cari artikel..." className="w-full sm:w-72" />
      </div>

      {error && !list.length ? <ErrorState error={error} onRetry={refetch} /> : loading && !list.length ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-72 rounded-2xl" />)}</div>
      ) : filtered.length === 0 ? (
        <Card><EmptyState icon={HiOutlineNewspaper} title={q ? "Artikel tidak ditemukan" : "Belum ada artikel"} text={q ? "Coba kata kunci lain." : "Artikel akan tampil di sini."} /></Card>
      ) : (
        <>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {pg.slice.map((a, idx) => {
              const articleId = getArticleId(a)
              const cardContent = (
                <>
                  <div className="aspect-[16/10] overflow-hidden bg-slate-100">
                    {a?.foto_url ? (
                      <img src={a.foto_url} alt={a?.judul || "Artikel"} loading="lazy" decoding="async" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
                    ) : (
                      <div className="flex h-full items-center justify-center bg-gradient-to-br from-blue-100 to-indigo-100 text-4xl">📰</div>
                    )}
                  </div>
                  <div className="p-4">
                    <p className="text-xs font-medium text-blue-600">{tanggal(a?.tanggal_upload)} · {a?.penulis}</p>
                    <h2 className="mt-1 line-clamp-2 font-bold text-slate-900">{a?.judul || "Tanpa Judul"}</h2>
                    <p className="mt-1.5 line-clamp-3 text-sm text-slate-500">{a?.ringkasan}</p>
                  </div>
                </>
              )

              return articleId ? (
                <Link key={articleId} href={`/artikel/${articleId}`} className="card group block overflow-hidden transition hover:-translate-y-1 hover:shadow-lift">
                  {cardContent}
                </Link>
              ) : (
                <div key={idx} className="card group block overflow-hidden">
                  {cardContent}
                </div>
              )
            })}
          </div>
          <Pagination {...pg} onPage={pg.setPage} />
        </>
      )}
    </div>
  )
}