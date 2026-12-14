"use client"

import { HiOutlineAcademicCap, HiOutlineLightBulb, HiOutlineOfficeBuilding, HiOutlineStar } from "react-icons/hi"
import { getProfil } from "../lib/api"
import { useQuery } from "../lib/hooks"
import { Badge, Card, EmptyState, ErrorState, Skeleton } from "../components/ui"

const TINGKAT_WARNA = { Sekolah: "slate", Kecamatan: "blue", "Kabupaten/Kota": "indigo", Provinsi: "amber", Nasional: "green", Internasional: "red" }

// Baris misi: buang penomoran/bullet yang diketik admin agar tidak dobel dengan penomoran otomatis
const barisMisi = (teks) => String(teks || "").split("\n").map((s) => s.trim().replace(/^(\d+[.)]|[-•*])\s*/, "")).filter(Boolean)

function Bagian({ icon: Icon, judul, children }) {
  return (
    <section className="mb-10">
      <h2 className="mb-4 flex items-center gap-2 text-xl font-bold text-slate-900">
        <Icon className="h-6 w-6 text-blue-600" aria-hidden="true" /> {judul}
      </h2>
      {children}
    </section>
  )
}

export default function ProfilHome({ initial = null }) {
  const { data, loading, error, refetch } = useQuery("/profil", getProfil, { persist: true, initialData: initial })

  const kosong = data && !data.visi && !data.misi && !data.sejarah && !data.prestasi?.length && !data.fasilitas?.length
  const misi = barisMisi(data?.misi)

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <h1 className="gradient-text text-3xl font-extrabold">Profil Sekolah</h1>
      <p className="mb-8 mt-1 text-sm text-slate-500">Visi, misi, sejarah, prestasi, dan fasilitas.</p>

      {error && !data ? <ErrorState error={error} onRetry={refetch} /> : loading && !data ? (
        <div className="space-y-4"><Skeleton className="h-32 rounded-2xl" /><Skeleton className="h-48 rounded-2xl" /></div>
      ) : kosong ? (
        <Card><EmptyState icon={HiOutlineOfficeBuilding} title="Profil belum diisi" text="Informasi profil sekolah akan tampil di sini." /></Card>
      ) : (
        <>
          {(data.visi || misi.length > 0) && (
            <div className="mb-10 grid gap-4 md:grid-cols-2">
              {data.visi && (
                <Card className="p-5">
                  <h2 className="mb-2 flex items-center gap-2 text-lg font-bold text-slate-900"><HiOutlineLightBulb className="h-5 w-5 text-amber-500" aria-hidden="true" /> Visi</h2>
                  <p className="whitespace-pre-line leading-relaxed text-slate-700">{data.visi}</p>
                </Card>
              )}
              {misi.length > 0 && (
                <Card className="p-5">
                  <h2 className="mb-2 flex items-center gap-2 text-lg font-bold text-slate-900"><HiOutlineAcademicCap className="h-5 w-5 text-blue-600" aria-hidden="true" /> Misi</h2>
                  <ol className="list-decimal space-y-1.5 pl-5 text-slate-700">{misi.map((s, i) => <li key={i}>{s}</li>)}</ol>
                </Card>
              )}
            </div>
          )}

          {data.sejarah && (
            <Bagian icon={HiOutlineOfficeBuilding} judul="Sejarah Singkat">
              <p className="whitespace-pre-line leading-relaxed text-slate-700">{data.sejarah}</p>
            </Bagian>
          )}

          {data.prestasi?.length > 0 && (
            <Bagian icon={HiOutlineStar} judul="Prestasi">
              <ul className="space-y-3">
                {data.prestasi.map((p) => (
                  <li key={p.id}>
                    <Card className="flex gap-4 p-4">
                      <span className="flex h-12 w-14 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-sm font-bold text-blue-700">{p.tahun}</span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-semibold text-slate-900">{p.judul}</h3>
                          <Badge color={TINGKAT_WARNA[p.tingkat] || "slate"}>{p.tingkat}</Badge>
                        </div>
                        {p.peraih && <p className="mt-0.5 text-sm text-slate-600">{p.peraih}</p>}
                        {p.deskripsi && <p className="mt-1 text-sm text-slate-500">{p.deskripsi}</p>}
                      </div>
                    </Card>
                  </li>
                ))}
              </ul>
            </Bagian>
          )}

          {data.fasilitas?.length > 0 && (
            <Bagian icon={HiOutlineOfficeBuilding} judul="Fasilitas">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {data.fasilitas.map((f) => (
                  <Card key={f.id} className="overflow-hidden">
                    {f.foto_url && <img src={f.foto_url} alt={f.nama} loading="lazy" decoding="async" className="aspect-video w-full object-cover" />}
                    <div className="p-4">
                      <h3 className="font-semibold text-slate-900">{f.nama}</h3>
                      {f.deskripsi && <p className="mt-1 text-sm text-slate-600">{f.deskripsi}</p>}
                    </div>
                  </Card>
                ))}
              </div>
            </Bagian>
          )}
        </>
      )}
    </div>
  )
}
