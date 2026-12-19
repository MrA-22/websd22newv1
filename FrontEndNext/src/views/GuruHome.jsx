"use client"

import Link from "next/link"
import {
  HiOutlineAnnotation,
  HiOutlineCalendar,
  HiOutlineChartBar,
  HiOutlineChatAlt2,
  HiOutlineClipboardCheck,
  HiOutlineDocumentText,
  HiOutlineUserGroup,
} from "react-icons/hi"
import { getGuruRingkasan, jadwalHariIni } from "../lib/api"
import { useAuth } from "../lib/auth"
import { useQuery } from "../lib/hooks"
import { hhmm, waLink } from "../lib/format"
import { Avatar, Badge, Button, Card, EmptyState, ErrorState, PageHeader, Skeleton } from "../components/ui"
import AgendaTerdekat from "../components/AgendaTerdekat"
import PengumumanList from "../components/PengumumanList"

function waPesan(phone, text) {
  const base = waLink(phone)
  return base ? `${base}?text=${encodeURIComponent(text)}` : ""
}

export default function GuruHome() {
  const { user } = useAuth()
  const { data, loading, error, refetch } = useQuery("/jadwal-hari-ini?mine=1", () => jadwalHariIni(true))
  const ringkasan = useQuery("/guru/ringkasan", getGuruRingkasan)

  const list = Array.isArray(data) ? data : (data?.data || [])
  const sum = ringkasan.data || {}
  const kelasWali = sum.kelas_wali
  const siswaWali = Array.isArray(sum.siswa_wali) ? sum.siswa_wali : []
  const izinPending = Number(sum.izin_menunggu || 0)

  const stats = [
    { label: "Kelas Diampu", value: sum.jumlah_kelas ?? 0, icon: HiOutlineUserGroup, tone: "bg-blue-50 text-blue-600" },
    { label: "Total Siswa", value: sum.total_siswa ?? 0, icon: HiOutlineChartBar, tone: "bg-indigo-50 text-indigo-600" },
    {
      label: "Izin Menunggu",
      value: izinPending,
      icon: HiOutlineDocumentText,
      tone: izinPending > 0 ? "bg-amber-50 text-amber-600" : "bg-emerald-50 text-emerald-600",
    },
    { label: "Jadwal Hari Ini", value: list.length, icon: HiOutlineCalendar, tone: "bg-sky-50 text-sky-600" },
  ]

  const pintasan = [
    { label: "Isi Absensi", desc: "Catat kehadiran harian", to: "/absensi", icon: HiOutlineClipboardCheck, color: "bg-emerald-50 text-emerald-600" },
    { label: "Input Nilai", desc: "Tugas, UTS, dan UAS", to: "/nilaispanel", icon: HiOutlineChartBar, color: "bg-blue-50 text-blue-600" },
    { label: "Catatan Wali", desc: "Tulis catatan rapor", to: "/catatanwali", icon: HiOutlineAnnotation, color: "bg-indigo-50 text-indigo-600" },
    {
      label: "Verifikasi Izin",
      desc: izinPending > 0 ? `${izinPending} pengajuan menunggu` : "Cek izin & sakit siswa",
      to: "/absensi?tab=izin",
      icon: HiOutlineDocumentText,
      color: izinPending > 0 ? "bg-amber-50 text-amber-600" : "bg-slate-100 text-slate-600",
    },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard Guru"
        subtitle={`Halo, ${user?.nama_guru || user?.name || "Guru"}`}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button to="/absensi" variant="secondary" icon={HiOutlineClipboardCheck} size="sm">Absensi</Button>
            <Button to="/nilaispanel" icon={HiOutlineChartBar} size="sm">Nilai Siswa</Button>
          </div>
        }
      />

      {/* Ringkasan Statistik */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {stats.map((s) => (
          <Card key={s.label} className="flex items-center gap-3 p-4">
            <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${s.tone}`}>
              <s.icon className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-slate-500">{s.label}</p>
              {ringkasan.loading && !ringkasan.data ? (
                <Skeleton className="mt-1 h-6 w-10" />
              ) : (
                <p className="text-2xl font-extrabold text-slate-900">{s.value}</p>
              )}
            </div>
          </Card>
        ))}
      </div>

      {/* Pintasan Cepat */}
      <section aria-label="Pintasan cepat guru">
        <h2 className="mb-3 text-base font-bold text-slate-900">Pintasan Cepat</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {pintasan.map((p) => (
            <Link
              key={p.to}
              href={p.to}
              className="group flex items-center gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-md"
            >
              <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition ${p.color}`}>
                <p.icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-slate-900 group-hover:text-blue-600">{p.label}</p>
                <p className="truncate text-xs text-slate-500">{p.desc}</p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Jadwal Hari Ini */}
      <Card className="p-4 sm:p-6">
        <h2 className="mb-4 font-bold text-slate-900">
          Jadwal Mengajar Hari Ini{data?.hari ? ` · ${data.hari}` : ""}
        </h2>
        {error && !data ? (
          <ErrorState error={error} onRetry={refetch} />
        ) : loading && !data ? (
          <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-16" />)}</div>
        ) : list.length === 0 ? (
          <EmptyState icon={HiOutlineCalendar} title="Tidak ada jadwal mengajar hari ini" text="Gunakan waktu luang untuk memantau absensi atau catatan wali kelas." />
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {list.map((j) => (
              <li key={j.id} className="flex items-center gap-4 rounded-2xl border border-slate-100 bg-slate-50/70 p-4">
                <div className="shrink-0 rounded-xl bg-blue-600 px-3 py-2 text-center text-xs font-bold text-white">
                  {hhmm(j.jam_mulai)}<br />{hhmm(j.jam_selesai)}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-slate-900">{j.mapel?.mapel || j.mapel}</p>
                  <Badge color="indigo" className="mt-1">Kelas {j.kelas?.nama_kelas || j.nama_kelas}</Badge>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {/* Daftar Siswa Kelas Wali */}
      <Card className="overflow-hidden p-0">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-4">
          <div>
            <h2 className="flex items-center gap-2 font-bold text-slate-900">
              <HiOutlineUserGroup className="h-5 w-5 text-blue-600" aria-hidden="true" />
              {kelasWali ? `Daftar Siswa Kelas ${kelasWali.nama_kelas}` : "Daftar Siswa Kelas Wali"}
            </h2>
            <p className="text-xs text-slate-500">
              {kelasWali?.is_wali ? "Kelas yang Anda wali" : "Siswa dari kelas yang Anda ampu"} · {siswaWali.length} siswa ditampilkan
            </p>
          </div>
          {kelasWali && (
            <Button to="/absensi" variant="soft" size="sm">Kelola Absensi</Button>
          )}
        </div>

        {ringkasan.loading && !ringkasan.data ? (
          <div className="space-y-2 p-5">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-12" />)}</div>
        ) : siswaWali.length === 0 ? (
          <div className="p-5">
            <EmptyState
              icon={HiOutlineUserGroup}
              title="Belum ada siswa terdaftar"
              text="Daftar siswa akan tampil setelah Anda ditetapkan sebagai wali kelas atau pengajar."
            />
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {siswaWali.map((s) => {
              const waHref = waPesan(s.nohp_ortu, `Assalamu'alaikum/Selamat pagi, Bapak/Ibu orang tua dari ${s.nama_siswa}.`)
              return (
                <li key={s.id_siswa} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar src={s.foto_url} name={s.nama_siswa} size="h-10 w-10 text-xs" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">{s.nama_siswa}</p>
                      <p className="text-xs text-slate-400">{s.nisn ? `NISN ${s.nisn}` : "NISN belum diisi"}</p>
                    </div>
                  </div>
                  {waHref ? (
                    <a
                      href={waHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100"
                    >
                      <HiOutlineChatAlt2 className="h-4 w-4" aria-hidden="true" /> WA Ortu
                    </a>
                  ) : (
                    <span className="shrink-0 text-xs text-slate-400">No. HP kosong</span>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </Card>

      {/* Agenda Sekolah Terdekat */}
      <AgendaTerdekat limit={3} />

      {/* Pengumuman */}
      <PengumumanList title="Pengumuman untuk Guru" limit={5} />
    </div>
  )
}
