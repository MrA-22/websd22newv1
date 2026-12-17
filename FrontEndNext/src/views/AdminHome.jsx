"use client"

import dynamic from "next/dynamic"
import Link from "next/link"
import { HiOutlineBookOpen, HiOutlineCalendar, HiOutlineOfficeBuilding, HiOutlinePlus, HiOutlineUserGroup, HiOutlineUsers } from "react-icons/hi"
import { getAkunTerkunci, getDashboard, getStatusRingkas, jadwalHariIni } from "../lib/api"
import { useAuth } from "../lib/auth"
import { useQuery } from "../lib/hooks"
import { hhmm } from "../lib/format"
import { Badge, Button, Card, EmptyState, ErrorState, PageHeader, Skeleton, StatCard } from "../components/ui"

const SiswaChart = dynamic(() => import("../components/charts/SiswaChart"), { ssr: false, loading: () => <Skeleton className="h-[280px] w-full rounded-xl" /> })

export default function AdminHome() {
  const { user } = useAuth()
  const dash = useQuery("/dashboard", getDashboard)
  const today = useQuery("/jadwal-hari-ini", () => jadwalHariIni(false))
  const kunci = useQuery("/akun-terkunci", getAkunTerkunci)
  const stat = useQuery("/status/ringkas", getStatusRingkas)
  const jumlahTerkunci = (kunci.data || []).filter((k) => k.terkunci).length

  const d = dash.data?.data
  const chart = (dash.data?.chart || []).map((k) => ({ label: k.kelas, total: k.total }))
  const jadwal = today.data?.data || []

  return (
    <>
      <PageHeader
        title={`Halo, ${user?.username || "Admin"}!`}
        subtitle="Ringkasan data sekolah dan jadwal hari ini"
        actions={<>
          <Button to="/addsiswa" icon={HiOutlinePlus} size="sm">Siswa</Button>
          <Button to="/addguru" icon={HiOutlinePlus} size="sm" variant="secondary">Guru</Button>
          <Button to="/addartikel" icon={HiOutlinePlus} size="sm" variant="secondary">Artikel</Button>
        </>}
      />

      {stat.data?.jumlah > 0 && (
        <Link href="/statuspanel" className={`mb-4 flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm ${stat.data.status === "bahaya" ? "border-red-200 bg-red-50 text-red-900 hover:bg-red-100" : "border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100"}`}>
          <span><b>Status sistem: {stat.data.status === "bahaya" ? "ada masalah" : "perlu perhatian"}</b> ({stat.data.jumlah} hal, mis. galat server atau cadangan data belum diunduh).</span>
          <span className="font-semibold">Lihat →</span>
        </Link>
      )}

      {jumlahTerkunci > 0 && (
        <Link href="/logaktivitas" className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 hover:bg-amber-100">
          <span><b>{jumlahTerkunci} akun terkunci</b> karena terlalu banyak gagal login.</span>
          <span className="font-semibold">Lihat →</span>
        </Link>
      )}

      {dash.error && !dash.data ? <Card><ErrorState error={dash.error} onRetry={dash.refetch} /></Card> : (
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <StatCard label="Siswa" value={d?.total_siswa} icon={HiOutlineUserGroup} loading={!d} />
          <StatCard label="Guru" value={d?.total_guru} icon={HiOutlineUsers} tone="indigo" loading={!d} />
          <StatCard label="Kelas" value={d?.total_kelas} icon={HiOutlineOfficeBuilding} tone="emerald" loading={!d} />
          <StatCard label="Mapel" value={d?.total_mapel} icon={HiOutlineBookOpen} tone="amber" loading={!d} />
        </div>
      )}

      <div className="mt-6 grid gap-6 xl:grid-cols-5">
        <Card className="p-4 sm:p-6 xl:col-span-3">
          <h2 className="mb-4 font-bold text-slate-900">Siswa per Kelas</h2>
          {!dash.data ? <Skeleton className="h-[280px] rounded-xl" /> : chart.length === 0 ? (
            <EmptyState title="Belum ada kelas" />
          ) : (
            <SiswaChart data={chart} />
          )}
        </Card>

        <Card className="p-4 sm:p-6 xl:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-bold text-slate-900">Jadwal Hari Ini{today.data?.hari ? ` · ${today.data.hari}` : ""}</h2>
            <Link href="/jadwalpanel" className="text-xs font-semibold text-blue-600 hover:underline">Kelola</Link>
          </div>
          {today.loading && !today.data ? (
            <div className="space-y-3">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-12" />)}</div>
          ) : jadwal.length === 0 ? (
            <EmptyState icon={HiOutlineCalendar} title="Tidak ada jadwal hari ini" />
          ) : (
            <ul className="max-h-[320px] space-y-2 overflow-y-auto pr-1">
              {jadwal.map((j) => (
                <li key={j.id} className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3">
                  <span className="shrink-0 text-xs font-bold text-blue-700">{hhmm(j.jam_mulai)}<br />{hhmm(j.jam_selesai)}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-slate-900">{j.mapel?.mapel || "-"}</p>
                    <p className="truncate text-xs text-slate-500">{j.guru?.nama_guru || "-"}</p>
                  </div>
                  <Badge color="blue">{j.kelas?.nama_kelas}</Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  )
}
