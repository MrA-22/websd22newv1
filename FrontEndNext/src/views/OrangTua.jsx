"use client"

import { useState } from "react"
import { HiOutlineAcademicCap, HiOutlineLogout, HiOutlineStar, HiOutlineChartBar, HiOutlineClipboardCheck, HiOutlineDocumentDownload } from "react-icons/hi"
import { getAbsensiSaya, getRaporSaya, getSiswaSaya } from "../lib/api"
import { useAuth } from "../lib/auth"
import { useQuery } from "../lib/hooks"
import { nilaiColor, tanggal } from "../lib/format"
import { Avatar, Badge, Button, Card, EmptyState, ErrorState, Input, Skeleton, useToast } from "../components/ui"

const ABS = {
  hadir: { label: "Hadir", color: "green" },
  izin: { label: "Izin", color: "blue" },
  sakit: { label: "Sakit", color: "amber" },
  alfa: { label: "Alfa", color: "red" },
}

function bulanSekarang() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`
}

function AbsensiCard() {
  const [bulan, setBulan] = useState(bulanSekarang())
  const { data, loading, error, refetch } = useQuery(`/absensi-saya?bulan=${bulan}`, () => getAbsensiSaya(bulan))
  const b = data?.bulan_ini
  const k = data?.keseluruhan
  const catatan = (data?.catatan || []).filter((c) => c.status !== "hadir")

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="font-bold text-slate-900">Kehadiran</h2>
        <Input type="month" aria-label="Pilih bulan" value={bulan} max={bulanSekarang()} className="sm:w-44"
          onChange={(e) => e.target.value && setBulan(e.target.value)} />
      </div>
      {error && !data ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : loading && !data ? (
        <div className="space-y-3 p-5"><Skeleton className="h-16" /><Skeleton className="h-10" /></div>
      ) : !k?.total ? (
        <EmptyState icon={HiOutlineClipboardCheck} title="Absensi belum tersedia" text="Kehadiran akan tampil setelah dicatat oleh wali kelas." />
      ) : (
        <div className="space-y-4 p-5">
          <div className="grid grid-cols-4 gap-2 text-center">
            {Object.keys(ABS).map((key) => (
              <div key={key} className="rounded-xl bg-slate-50 px-2 py-3">
                <p className="text-xl font-extrabold text-slate-900">{b?.[key] ?? 0}</p>
                <p className="text-xs font-medium text-slate-500">{ABS[key].label}</p>
              </div>
            ))}
          </div>
          <p className="text-sm text-slate-600">
            Bulan ini: {b?.total ? <span className="font-semibold text-slate-900">{b.persen_hadir}% hadir</span> : "belum ada catatan"}
            {" · "}Keseluruhan: <span className="font-semibold text-slate-900">{k.persen_hadir}% hadir</span> dari {k.total} hari tercatat
          </p>
          {catatan.length > 0 && (
            <ul className="divide-y divide-slate-100 rounded-xl border border-slate-100">
              {catatan.slice(0, 10).map((c) => (
                <li key={c.tanggal} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                  <span className="text-slate-700">{tanggal(c.tanggal)}{c.keterangan ? ` · ${c.keterangan}` : ""}</span>
                  <Badge color={ABS[c.status]?.color || "slate"}>{ABS[c.status]?.label || c.status}</Badge>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Card>
  )
}

export default function OrangTua() {
  const { logout } = useAuth()
  const toast = useToast()
  const [unduh, setUnduh] = useState(false)
  // Hanya data anak sendiri (bukan seluruh siswa) → cepat & aman
  const { data, loading, error, refetch } = useQuery("/siswa-saya", getSiswaSaya)

  const unduhRapor = async () => {
    setUnduh(true)
    try {
      const [res, mod] = await Promise.all([getRaporSaya(), import("../lib/exportRapor")])
      mod.exportRaporPDF([res.data], mod.namaFileRapor(res.data))
    } catch (err) {
      toast.error(err.message || "Gagal membuat rapor")
    } finally {
      setUnduh(false)
    }
  }

  if (error && !data) return <div className="mx-auto max-w-2xl py-16"><ErrorState error={error} onRetry={refetch} /></div>

  const s = data?.siswa
  const rata = data?.rata_rata
  const status = rata == null ? null : rata >= 75 ? { text: "Baik", color: "green" } : { text: "Perlu peningkatan", color: "amber" }

  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-8 sm:px-6 sm:py-12">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="gradient-text text-2xl font-extrabold sm:text-3xl">Dashboard Orang Tua</h1>
          <p className="text-sm text-slate-500">Pantau hasil belajar anak Anda</p>
        </div>
        <div className="flex shrink-0 gap-2">
          <Button size="sm" icon={HiOutlineDocumentDownload} loading={unduh} onClick={unduhRapor}>Unduh Rapor</Button>
          <Button variant="secondary" size="sm" icon={HiOutlineLogout} onClick={logout}>Keluar</Button>
        </div>
      </div>

      <Card className="overflow-hidden p-0">
        {loading && !s ? (
          <div className="p-6">
            <Skeleton className="mx-auto h-64 w-52 rounded-2xl" />
            <Skeleton className="mx-auto mt-4 h-6 w-48" />
          </div>
        ) : (
          <div className="flex flex-col items-center text-center">
            <div className="flex w-full justify-center bg-slate-100 p-5 sm:p-6">
              {s?.foto_url ? (
                <img
                  src={s.foto_url}
                  alt={s.nama_siswa || "Foto Siswa"}
                  className="h-64 w-52 rounded-2xl object-cover object-top shadow-sm sm:h-72 sm:w-56"
                />
              ) : (
                <Avatar src={null} name={s?.nama_siswa} size="h-36 w-36 text-3xl" />
              )}
            </div>

            <div className="w-full border-t border-slate-100 px-5 py-4 sm:py-5">
              <p className="text-xl font-bold text-slate-900">{s?.nama_siswa}</p>
              <p className="mt-1 text-sm font-medium text-blue-600">
                NISN {s?.nisn} · Kelas {s?.kelas?.nama_kelas || "-"}
              </p>
              <p className="mt-1 text-xs text-slate-400">Lahir {tanggal(s?.tgll_siswa)}</p>
            </div>
          </div>
        )}
      </Card>

      <div className="grid grid-cols-2 gap-3 sm:gap-4">
        <Card className="p-4 text-center">
          <HiOutlineAcademicCap className="mx-auto h-6 w-6 text-blue-600" />
          <p className="mt-1 text-xs font-medium uppercase tracking-wide text-slate-500">Rata-rata</p>
          {loading && !data ? <Skeleton className="mx-auto mt-1 h-8 w-16" /> : <p className={`text-3xl font-extrabold ${rata == null ? "text-slate-300" : nilaiColor(rata)}`}>{rata ?? "-"}</p>}
          {status && <Badge color={status.color} className="mt-1">{status.text}</Badge>}
        </Card>
        <Card className="p-4 text-center">
          <HiOutlineStar className="mx-auto h-6 w-6 text-amber-500" />
          <p className="mt-1 text-xs font-medium uppercase tracking-wide text-slate-500">Peringkat Kelas</p>
          {loading && !data ? <Skeleton className="mx-auto mt-1 h-8 w-16" /> : (
            <p className="text-3xl font-extrabold text-slate-900">{data?.peringkat ?? "-"}<span className="text-base font-semibold text-slate-400">{data?.jumlah_dinilai ? ` / ${data.jumlah_dinilai}` : ""}</span></p>
          )}
        </Card>
      </div>

      <AbsensiCard />

      <Card className="overflow-hidden">
        <div className="border-b border-slate-100 px-5 py-4"><h2 className="font-bold text-slate-900">Nilai Mata Pelajaran</h2></div>
        {loading && !data ? (
          <div className="space-y-3 p-5">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-10" />)}</div>
        ) : !data.nilai.length ? (
          <EmptyState icon={HiOutlineChartBar} title="Nilai belum tersedia" text="Nilai akan tampil setelah diinput oleh wali kelas." />
        ) : (
          <ul className="divide-y divide-slate-100">
            {data.nilai.map((n) => (
              <li key={n.mata_pelajaran} className="px-5 py-3.5">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm font-medium text-slate-800">{n.mata_pelajaran}</span>
                  <span className={`text-lg font-bold ${nilaiColor(n.nilai)}`}>{n.nilai}</span>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
                  <div className="h-full rounded-full bg-gradient-to-r from-blue-500 to-indigo-500" style={{ width: `${Math.min(100, n.nilai)}%` }} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}