"use client"

import { useState } from "react"
import { HiOutlineAcademicCap, HiOutlineLogout, HiOutlineStar, HiOutlineChartBar, HiOutlineDocumentDownload, HiOutlineClipboardCheck, HiOutlineAnnotation } from "react-icons/hi"
import { getAbsensiSaya, getIdentitas, getSiswaSaya } from "../lib/api"
import { useAuth } from "../lib/auth"
import { useQuery } from "../lib/hooks"
import { nilaiColor, tanggal } from "../lib/format"
import { Avatar, Badge, Button, Card, EmptyState, ErrorState, Skeleton, useToast } from "../components/ui"
import PengumumanList from "../components/PengumumanList"
import JadwalSaya from "../components/JadwalSaya"
import IzinOnlineCard from "../components/IzinOnlineCard"
import PerkembanganNilaiChart from "../components/charts/PerkembanganNilaiChart"
import ThemeToggle from "../components/ThemeToggle"
import PasangAplikasi from "../components/PasangAplikasi"

const PRED_WARNA = { A: "green", B: "blue", C: "amber", D: "red" }

export default function OrangTua() {
  const { logout } = useAuth()
  // Hanya data anak sendiri (bukan seluruh siswa) → cepat & aman
  const { data, loading, error, refetch } = useQuery("/siswa-saya", getSiswaSaya)
  const absensi = useQuery("/absensi-saya", () => getAbsensiSaya())
  const toast = useToast()
  const [unduh, setUnduh] = useState(false)

  const unduhRapor = async () => {
    setUnduh(true)
    try {
      const [{ exportRaporPDF }, identitas] = await Promise.all([import("../lib/exportRapor"), getIdentitas()])
      await exportRaporPDF({ data, absensi: absensi.data, identitas })
    } catch (err) {
      toast.error("Rapor gagal dibuat: " + (err.message || "coba lagi"))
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
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <ThemeToggle className="h-9 w-9" />
          <PasangAplikasi />
          <Button variant="soft" size="sm" icon={HiOutlineDocumentDownload} onClick={unduhRapor} loading={unduh} disabled={!data || !data.nilai?.length}>Rapor PDF</Button>
          <Button variant="secondary" size="sm" icon={HiOutlineLogout} onClick={logout}>Keluar</Button>
        </div>
      </div>

      <PengumumanList title="Pengumuman" limit={3} />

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

      <Card className="p-4 sm:p-5">
        <h2 className="mb-3 flex items-center gap-2 font-bold text-slate-900"><HiOutlineClipboardCheck className="h-5 w-5 text-emerald-600" /> Kehadiran Bulan Ini</h2>
        {absensi.loading && !absensi.data ? <Skeleton className="h-16" /> : (
          <div className="grid grid-cols-4 gap-2 text-center">
            {[["hadir", "Hadir", "text-emerald-600"], ["izin", "Izin", "text-blue-600"], ["sakit", "Sakit", "text-amber-600"], ["alfa", "Alfa", "text-red-600"]].map(([k, l, c]) => (
              <div key={k} className="rounded-xl bg-slate-50 py-3">
                <p className={`text-2xl font-extrabold ${c}`}>{absensi.data?.ringkasan?.[k] ?? 0}</p>
                <p className="text-xs font-medium text-slate-500">{l}</p>
              </div>
            ))}
          </div>
        )}
        {absensi.data?.semester && (
          <p className="mt-3 text-sm text-slate-600">
            Semester ini ({tanggal(absensi.data.semester.dari)} – {tanggal(absensi.data.semester.sampai)}):{" "}
            hadir {absensi.data.semester.ringkasan.hadir}, izin {absensi.data.semester.ringkasan.izin}, sakit {absensi.data.semester.ringkasan.sakit}, alfa {absensi.data.semester.ringkasan.alfa}
            {absensi.data.semester.total > 0 && <> · <b className="text-slate-900">{absensi.data.semester.persen_hadir}% hadir</b></>}
          </p>
        )}
      </Card>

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
                  <span className="min-w-0 text-sm font-medium text-slate-800">
                    {n.mata_pelajaran}
                    {(n.tugas != null || n.uts != null || n.uas != null) && (
                      <span className="block text-xs font-normal text-slate-400">
                        {[["Tugas", n.tugas], ["UTS", n.uts], ["UAS", n.uas]].filter(([, v]) => v != null).map(([l, v]) => `${l} ${v}`).join(" · ")}
                      </span>
                    )}
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    {n.predikat && <Badge color={PRED_WARNA[n.predikat]}>{n.predikat}</Badge>}
                    <span className={`text-lg font-bold ${nilaiColor(n.nilai)}`}>{n.nilai}</span>
                  </span>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
                  <div className="h-full rounded-full bg-gradient-to-r from-blue-500 to-indigo-500" style={{ width: `${Math.min(100, n.nilai)}%` }} />
                </div>
                {n.deskripsi && <p className="mt-1.5 text-xs text-slate-500">{n.deskripsi}</p>}
              </li>
            ))}
          </ul>
        )}
      </Card>

      <IzinOnlineCard />

      <PerkembanganNilaiChart />

      {data?.catatan_wali && (
        <Card className="p-4 sm:p-5">
          <h2 className="mb-2 flex items-center gap-2 font-bold text-slate-900"><HiOutlineAnnotation className="h-5 w-5 text-indigo-600" aria-hidden="true" /> Catatan Wali Kelas</h2>
          <p className="whitespace-pre-line text-sm leading-relaxed text-slate-700">{data.catatan_wali}</p>
        </Card>
      )}

      <JadwalSaya />
    </div>
  )
}