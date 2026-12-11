"use client"

import Link from "next/link"
import { HiOutlineArrowLeft } from "react-icons/hi"
import { getArtikelById } from "../lib/api"
import { useQuery } from "../lib/hooks"
import { tanggal } from "../lib/format"
import { ErrorState, Skeleton } from "../components/ui"

export default function DetailArtikel({ id, initial = null }) {
  const { data: a, loading, error, refetch } = useQuery(`/artikel/${id}`, () => getArtikelById(id), { initialData: initial })

  return (
    <article className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
      <Link href="/artikel" className="mb-6 inline-flex items-center gap-1.5 text-sm font-semibold text-blue-600 hover:underline">
        <HiOutlineArrowLeft className="h-4 w-4" /> Semua artikel
      </Link>

      {loading && !a ? (
        <div className="space-y-4"><Skeleton className="h-10 w-3/4" /><Skeleton className="h-72 rounded-2xl" /><Skeleton className="h-4" /><Skeleton className="h-4" /><Skeleton className="h-4 w-2/3" /></div>
      ) : error && !a ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : (
        <>
          <h1 className="text-2xl font-extrabold leading-tight text-slate-900 sm:text-4xl">{a.judul}</h1>
          <p className="mt-3 text-sm text-slate-500">{a.penulis} · {tanggal(a.tanggal_upload)}</p>
          {a.foto_url && (
            <img src={a.foto_url} alt={a.judul} decoding="async" className="mt-6 max-h-[28rem] w-full rounded-2xl object-cover shadow-soft" />
          )}
          <div className="mt-8 whitespace-pre-line break-words text-base leading-8 text-slate-700">{a.isi}</div>
        </>
      )}
    </article>
  )
}
