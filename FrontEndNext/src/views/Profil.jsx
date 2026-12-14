"use client"

import { HiOutlineAcademicCap, HiOutlineEye, HiOutlineFlag, HiOutlineOfficeBuilding, HiOutlineStar } from "react-icons/hi"
import { getProfil } from "../lib/api"
import { useQuery } from "../lib/hooks"
import { Badge, Card, ErrorState, Skeleton } from "../components/ui"

const baris = (t) => String(t || "").split("\n").map((s) => s.replace(/^\s*[-•*\d.)]+\s*/, "").trim()).filter(Boolean)

export default function Profil({ initial = null }) {
  const { data, loading, error, refetch } = useQuery("/profil", getProfil, { initialData: initial })
  if (error && !data) return <div className="mx-auto max-w-3xl py-16"><ErrorState error={error} onRetry={refetch} /></div>

  const misi = baris(data?.misi)
  return (
    <div className="mx-auto max-w-5xl space-y-10 px-4 py-10 sm:px-6">
      <div>
        <h1 className="gradient-text text-3xl font-extrabold">Profil Sekolah</h1>
        <p className="mt-1 text-sm text-slate-500">Visi, misi, sejarah, prestasi, dan fasilitas sekolah kami.</p>
      </div>

      {loading && !data ? <Skeleton className="h-64 rounded-2xl" /> : (
        <>
          <div className="grid gap-4 md:grid-cols-2">
            <Card className="p-6">
              <h2 className="mb-2 flex items-center gap-2 font-bold text-slate-900"><HiOutlineEye className="h-5 w-5 text-blue-600" /> Visi</h2>
              <p className="whitespace-pre-line leading-relaxed text-slate-600">{data.visi || "Belum diisi."}</p>
            </Card>
            <Card className="p-6">
              <h2 className="mb-2 flex items-center gap-2 font-bold text-slate-900"><HiOutlineFlag className="h-5 w-5 text-indigo-600" /> Misi</h2>
              {misi.length ? (
                <ol className="list-decimal space-y-1.5 pl-5 text-slate-600">{misi.map((m, i) => <li key={i}>{m}</li>)}</ol>
              ) : <p className="text-slate-500">Belum diisi.</p>}
            </Card>
          </div>

          {data.sejarah && (
            <Card className="p-6">
              <h2 className="mb-2 flex items-center gap-2 font-bold text-slate-900"><HiOutlineAcademicCap className="h-5 w-5 text-emerald-600" /> Sejarah Singkat</h2>
              <p className="whitespace-pre-line leading-relaxed text-slate-600">{data.sejarah}</p>
            </Card>
          )}

          {data.prestasi.length > 0 && (
            <section>
              <h2 className="mb-4 flex items-center gap-2 text-xl font-bold text-slate-900"><HiOutlineStar className="h-6 w-6 text-amber-500" /> Prestasi</h2>
              <ul className="grid gap-3 sm:grid-cols-2">
                {data.prestasi.map((p) => (
                  <li key={p.id}>
                    <Card className="h-full p-4">
                      <div className="mb-1 flex flex-wrap items-center gap-2">
                        {p.tahun && <Badge color="blue">{p.tahun}</Badge>}
                        {p.tingkat && <Badge color="amber">{p.tingkat}</Badge>}
                      </div>
                      <h3 className="font-semibold text-slate-900">{p.judul}</h3>
                      {p.peraih && <p className="text-sm text-slate-500">{p.peraih}</p>}
                      {p.deskripsi && <p className="mt-1 text-sm text-slate-600">{p.deskripsi}</p>}
                    </Card>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {data.fasilitas.length > 0 && (
            <section>
              <h2 className="mb-4 flex items-center gap-2 text-xl font-bold text-slate-900"><HiOutlineOfficeBuilding className="h-6 w-6 text-blue-600" /> Fasilitas</h2>
              <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {data.fasilitas.map((f) => (
                  <li key={f.id}>
                    <Card className="h-full overflow-hidden">
                      {f.foto_url && <img src={f.foto_url} alt={f.nama} loading="lazy" decoding="async" className="aspect-[16/10] w-full object-cover" />}
                      <div className="p-4">
                        <h3 className="font-semibold text-slate-900">{f.nama}</h3>
                        {f.deskripsi && <p className="mt-1 text-sm text-slate-600">{f.deskripsi}</p>}
                      </div>
                    </Card>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  )
}
