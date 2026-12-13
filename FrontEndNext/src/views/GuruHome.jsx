"use client"

import { HiOutlineCalendar, HiOutlineChartBar } from "react-icons/hi"
import { jadwalHariIni } from "../lib/api"
import { useAuth } from "../lib/auth"
import { useQuery } from "../lib/hooks"
import { hhmm } from "../lib/format"
import { Badge, Button, Card, EmptyState, ErrorState, PageHeader, Skeleton } from "../components/ui"
import PengumumanList from "../components/PengumumanList"

export default function GuruHome() {
  const { user } = useAuth()
  const { data, loading, error, refetch } = useQuery("/jadwal-hari-ini?mine=1", () => jadwalHariIni(true))
  const list = data?.data || []

  return (
    <>
      <PageHeader title="Dashboard Guru" subtitle={`Halo, ${user?.nama_guru || ""}`}
        actions={<Button to="/nilaispanel" icon={HiOutlineChartBar} size="sm">Nilai Siswa</Button>} />

      <Card className="p-4 sm:p-6">
        <h2 className="mb-4 font-bold text-slate-900">Jadwal Mengajar Hari Ini{data?.hari ? ` · ${data.hari}` : ""}</h2>
        {error && !data ? <ErrorState error={error} onRetry={refetch} /> : loading && !data ? (
          <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-16" />)}</div>
        ) : list.length === 0 ? (
          <EmptyState icon={HiOutlineCalendar} title="Tidak ada jadwal mengajar hari ini" text="Selamat beristirahat 🎉" />
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {list.map((j) => (
              <li key={j.id} className="flex items-center gap-4 rounded-2xl border border-slate-100 bg-slate-50/70 p-4">
                <div className="shrink-0 rounded-xl bg-blue-600 px-3 py-2 text-center text-xs font-bold text-white">{hhmm(j.jam_mulai)}<br />{hhmm(j.jam_selesai)}</div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-slate-900">{j.mapel?.mapel}</p>
                  <Badge color="indigo" className="mt-1">Kelas {j.kelas?.nama_kelas}</Badge>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <div className="mt-6"><PengumumanList title="Pengumuman untuk Guru" limit={5} /></div>
    </>
  )
}
