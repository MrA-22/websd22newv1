"use client"

import { useEffect, useState } from "react"
import { HiOutlineBell, HiOutlineCheck, HiOutlineX } from "react-icons/hi"
import { getNotifikasi, izinkanSandi, tolakSandi } from "../lib/api"
import { tanggal } from "../lib/format"
import { Avatar, Badge, Button, Card, EmptyState, ErrorState, PageHeader, Skeleton, useToast } from "../components/ui"

const STATUS = {
  menunggu: ["amber", "Menunggu izin"],
  disetujui: ["blue", "Diizinkan, menunggu pengguna mengganti sandi"],
  selesai: ["green", "Sandi sudah diubah"],
  ditolak: ["red", "Ditolak"],
  kedaluwarsa: ["slate", "Kedaluwarsa"],
}

const WAKTU = { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }

export default function Notifikasi() {
  const toast = useToast()
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [busyId, setBusyId] = useState(null)

  const load = async () => {
    try {
      setData(await getNotifikasi())
      setError(null)
      window.dispatchEvent(new Event("notif:refresh"))
    } catch (err) {
      setError(err)
    }
  }

  useEffect(() => {
    load()
    const timer = setInterval(load, 15000)
    return () => clearInterval(timer)
  }, [])

  const act = async (item, fn, next) => {
    setBusyId(item.id)
    try {
      const res = await fn(item.id)
      setData((d) => d.map((x) => (x.id === item.id ? { ...x, status: next } : x)))
      window.dispatchEvent(new Event("notif:refresh"))
      toast.success(res.message)
    } catch (err) {
      toast.error(err.message)
      load()
    } finally {
      setBusyId(null)
    }
  }

  if (error && !data) return <ErrorState error={error} onRetry={load} />

  return (
    <>
      <PageHeader title="Notifikasi" subtitle="Permintaan ganti sandi dari guru dan orang tua murid" />

      {!data ? (
        <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-24 rounded-2xl" />)}</div>
      ) : !data.length ? (
        <Card><EmptyState icon={HiOutlineBell} title="Belum ada permintaan" text="Permintaan ganti sandi dari guru atau orang tua akan muncul di sini." /></Card>
      ) : (
        <ul className="space-y-3">
          {data.map((n) => {
            const [color, label] = STATUS[n.status] || ["slate", n.status]
            return (
              <li key={n.id}>
                <Card className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar name={n.nama} />
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-900">{n.tipe === "guru" ? "Guru" : "Orang tua"} {n.nama}</p>
                      <p className="text-xs text-slate-500">{n.tipe === "guru" ? `NUPTK ${n.pengenal || n.nisn}` : `NISN ${n.nisn} · Kelas ${n.kelas || "-"}`} · {tanggal(n.dibuat, WAKTU)}</p>
                      <Badge color={color} className="mt-1.5">{label}</Badge>
                    </div>
                  </div>
                  {n.status === "menunggu" && (
                    <div className="flex gap-2">
                      <Button size="sm" variant="danger" icon={HiOutlineX} className="flex-1 sm:flex-none" disabled={busyId === n.id} onClick={() => act(n, tolakSandi, "ditolak")}>Tolak</Button>
                      <Button size="sm" variant="success" icon={HiOutlineCheck} className="flex-1 sm:flex-none" loading={busyId === n.id} onClick={() => act(n, izinkanSandi, "disetujui")}>Izinkan</Button>
                    </div>
                  )}
                </Card>
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}
