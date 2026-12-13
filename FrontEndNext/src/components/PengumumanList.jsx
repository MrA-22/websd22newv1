"use client"

import { HiOutlineSpeakerphone } from "react-icons/hi"
import { getPengumuman } from "../lib/api"
import { useQuery } from "../lib/hooks"
import { tanggal } from "../lib/format"
import { Badge, Card, Skeleton } from "./ui"

/** Daftar pengumuman terbaru. Tanpa pengumuman: bagian disembunyikan (kecuali showEmpty). */
export default function PengumumanList({ title = "Pengumuman", limit = 3, showEmpty = false }) {
  const { data, loading } = useQuery("/pengumuman", getPengumuman)
  const list = (data || []).slice(0, limit)

  if (loading && !data) return <Skeleton className="h-28 rounded-2xl" />
  if (!list.length && !showEmpty) return null

  return (
    <section aria-label={title}>
      <h2 className="mb-3 flex items-center gap-2 text-lg font-bold text-slate-900">
        <HiOutlineSpeakerphone className="h-5 w-5 text-blue-600" /> {title}
      </h2>
      {!list.length ? (
        <Card className="p-5 text-sm text-slate-500">Belum ada pengumuman.</Card>
      ) : (
        <ul className="space-y-3">
          {list.map((p) => (
            <li key={p.id}>
              <Card className={p.penting ? "border-amber-300 bg-amber-50/60 p-4" : "p-4"}>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-semibold text-slate-900">{p.judul}</h3>
                  {p.penting && <Badge color="amber">Penting</Badge>}
                </div>
                <p className="mt-1 whitespace-pre-line break-words text-sm leading-relaxed text-slate-600">{p.isi}</p>
                <p className="mt-2 text-xs text-slate-400">{tanggal(p.dibuat)}{p.berlaku_sampai ? ` · berlaku s.d. ${tanggal(p.berlaku_sampai)}` : ""}</p>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
