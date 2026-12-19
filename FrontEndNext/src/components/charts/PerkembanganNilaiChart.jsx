"use client"

import { useEffect, useState } from "react"
import clsx from "clsx"
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { HiOutlineTrendingUp, HiOutlineArchive } from "react-icons/hi"
import { getRiwayatNilaiSaya } from "../../lib/api"
import { useQuery } from "../../lib/hooks"
import { nilaiColor } from "../../lib/format"
import { Badge, Card, EmptyState, Skeleton } from "../ui"

export default function PerkembanganNilaiChart() {
  const { data, loading } = useQuery("/riwayat-nilai-saya", getRiwayatNilaiSaya)
  const seri = Array.isArray(data?.seri) ? data.seri : []
  const detail = Array.isArray(data?.detail) ? data.detail : []

  const [aktifKey, setAktifKey] = useState("")

  useEffect(() => {
    if (!aktifKey && detail.length > 0) {
      setAktifKey(detail[detail.length - 1].key)
    }
  }, [detail, aktifKey])

  const terpilih = detail.find((d) => d.key === aktifKey) || detail[detail.length - 1]
  const delta = seri.length >= 2
    ? Math.round((seri[seri.length - 1].rata_rata - seri[seri.length - 2].rata_rata) * 10) / 10
    : null

  return (
    <Card className="p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 font-bold text-slate-900">
            <HiOutlineTrendingUp className="h-5 w-5 text-indigo-600" aria-hidden="true" />
            Perkembangan Nilai &amp; Arsip Rapor
          </h2>
          <p className="text-xs text-slate-500">Perbandingan rata-rata nilai antar semester</p>
        </div>
        {delta != null && (
          <Badge color={delta >= 0 ? "green" : "amber"}>
            {delta > 0 ? `+${delta}` : delta} poin vs semester lalu
          </Badge>
        )}
      </div>

      {loading && !data ? (
        <Skeleton className="h-56 w-full rounded-xl" />
      ) : seri.length === 0 ? (
        <EmptyState
          icon={HiOutlineArchive}
          title="Belum ada riwayat nilai"
          text="Grafik perkembangan dan arsip rapor lama akan muncul otomatis setelah semester diarsipkan."
        />
      ) : (
        <div className="space-y-5">
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={seri} margin={{ top: 10, right: 12, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="nilaiTrendGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#4f46e5" stopOpacity={0.28} />
                    <stop offset="100%" stopColor="#4f46e5" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="label" stroke="#64748b" tickLine={false} axisLine={false} fontSize={11} />
                <YAxis domain={[0, 100]} stroke="#64748b" tickLine={false} axisLine={false} fontSize={11} />
                <Tooltip
                  formatter={(v) => [`${v}`, "Rata-rata"]}
                  contentStyle={{ borderRadius: 12, border: "1px solid #e2e8f0", boxShadow: "0 8px 30px rgb(15 23 42 / .1)" }}
                />
                <Area
                  type="monotone"
                  dataKey="rata_rata"
                  name="Rata-rata"
                  stroke="#4f46e5"
                  strokeWidth={2.5}
                  fill="url(#nilaiTrendGrad)"
                  dot={{ r: 4, fill: "#4f46e5", stroke: "#fff", strokeWidth: 2 }}
                  activeDot={{ r: 6 }}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div>
            <div className="mb-3 flex flex-wrap gap-2" role="tablist" aria-label="Pilih semester rapor">
              {detail.map((d) => (
                <button
                  key={d.key}
                  type="button"
                  role="tab"
                  aria-selected={terpilih?.key === d.key}
                  onClick={() => setAktifKey(d.key)}
                  className={clsx(
                    "rounded-xl px-3 py-1.5 text-xs font-semibold transition",
                    terpilih?.key === d.key
                      ? "bg-indigo-600 text-white shadow-sm"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  )}
                >
                  {d.label}{d.aktif ? " (Aktif)" : ""}
                </button>
              ))}
            </div>

            {terpilih && (
              <div className="rounded-2xl border border-slate-100 bg-slate-50/70 p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-slate-900">
                      {terpilih.label} {terpilih.nama_kelas ? `· Kelas ${terpilih.nama_kelas}` : ""}
                    </p>
                    <p className="text-xs text-slate-500">
                      {terpilih.aktif ? "Semester berjalan" : "Arsip rapor lama"} · {terpilih.nilai?.length || 0} mata pelajaran
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Rata-rata</p>
                    <p className={`text-xl font-extrabold ${nilaiColor(terpilih.rata_rata)}`}>{terpilih.rata_rata}</p>
                  </div>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {(terpilih.nilai || []).map((n) => (
                    <div key={n.mata_pelajaran} className="flex items-center justify-between rounded-xl bg-white px-3 py-2 text-sm shadow-sm ring-1 ring-slate-100">
                      <span className="truncate text-slate-700">{n.mata_pelajaran}</span>
                      <span className={`ml-2 shrink-0 font-bold ${nilaiColor(n.nilai)}`}>{n.nilai}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </Card>
  )
}
