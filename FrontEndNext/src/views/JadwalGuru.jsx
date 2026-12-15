"use client"

import { getJadwalSaya } from "../lib/api"
import { useQuery } from "../lib/hooks"
import JadwalMingguan from "../components/JadwalMingguan"
import { ErrorState, PageHeader, Skeleton } from "../components/ui"

export default function JadwalGuru() {
  const { data, loading, error, refetch } = useQuery("/jadwal-saya", getJadwalSaya)
  return (
    <>
      <PageHeader title="Jadwal Mengajar" subtitle="Jadwal mingguan Anda di seluruh kelas" />
      {error && !data ? <ErrorState error={error} onRetry={refetch} /> : loading && !data ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-48 rounded-2xl" />)}</div>
      ) : <JadwalMingguan data={data?.data} hariIni={data?.hari} tampilKelas />}
    </>
  )
}
