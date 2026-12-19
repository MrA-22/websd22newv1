"use client"

import { useCallback, useEffect, useState } from "react"
import { HiOutlineCheckCircle, HiOutlineExclamation, HiOutlineRefresh, HiOutlineXCircle } from "react-icons/hi"
import { getStatusSistem } from "../lib/api"
import { tanggal } from "../lib/format"
import { Badge, Button, Card, EmptyState, ErrorState, PageHeader, Skeleton } from "../components/ui"

const TINGKAT = {
  baik: { Ikon: HiOutlineCheckCircle, kelas: "border-emerald-200 bg-emerald-50 text-emerald-800", judul: "Semua sistem berjalan baik" },
  peringatan: { Ikon: HiOutlineExclamation, kelas: "border-amber-200 bg-amber-50 text-amber-900", judul: "Ada hal yang perlu diperhatikan" },
  bahaya: { Ikon: HiOutlineXCircle, kelas: "border-red-200 bg-red-50 text-red-800", judul: "Ada masalah yang perlu segera ditangani" },
}

function durasi(detik) {
  const h = Math.floor(detik / 86400), j = Math.floor((detik % 86400) / 3600), m = Math.floor((detik % 3600) / 60)
  return [h && `${h} hari`, j && `${j} jam`, `${m} menit`].filter(Boolean).join(" ")
}

function Baris({ label, children }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-slate-100 py-2 text-sm last:border-0">
      <span className="text-slate-500">{label}</span>
      <span className="text-right font-medium text-slate-900">{children}</span>
    </div>
  )
}

function Bagian({ judul, status, children }) {
  return (
    <Card className="p-5">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="font-bold text-slate-900">{judul}</h2>
        {status}
      </div>
      {children}
    </Card>
  )
}

export default function StatusPanel() {
  const [d, setD] = useState(null)
  const [err, setErr] = useState(null)
  const [muat, setMuat] = useState(false)

  const ambil = useCallback(async () => {
    setMuat(true)
    try { setD(await getStatusSistem()); setErr(null) } catch (e) { setErr(e) } finally { setMuat(false) }
  }, [])
  useEffect(() => {
    ambil()
    const t = setInterval(ambil, 30000) // segarkan otomatis selama halaman terbuka
    return () => clearInterval(t)
  }, [ambil])

  const t = d && (TINGKAT[d.status] || TINGKAT.baik)
  const db = d?.database
  const wa = d?.whatsapp
  const perangkat = wa?.perangkat

  return (
    <>
      <PageHeader title="Status Sistem" subtitle="Kondisi database, WhatsApp, keamanan, dan galat server"
        actions={<Button size="sm" variant="secondary" icon={HiOutlineRefresh} loading={muat} onClick={ambil}>Segarkan</Button>} />

      {err && !d ? <Card><ErrorState error={err} onRetry={ambil} /></Card> : !d ? (
        <div className="space-y-4"><Skeleton className="h-24 rounded-2xl" /><Skeleton className="h-48 rounded-2xl" /></div>
      ) : (
        <div className="space-y-5">
          <div className={`flex items-start gap-3 rounded-2xl border p-4 ${t.kelas}`} role="status">
            <t.Ikon className="mt-0.5 h-6 w-6 shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <p className="font-bold">{t.judul}</p>
              {d.peringatan.length > 0 && (
                <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm">
                  {d.peringatan.map((p, i) => <li key={i}>{p.pesan}</li>)}
                </ul>
              )}
              <p className="mt-1 text-xs opacity-70">Diperbarui {tanggal(d.waktu, { hour: "2-digit", minute: "2-digit", second: "2-digit" })} · otomatis tiap 30 detik</p>
            </div>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <Bagian judul="Database" status={<Badge color={db.ok ? "green" : "red"}>{db.ok ? "Terhubung" : "Terputus"}</Badge>}>
              {db.ok ? (
                <>
                  <Baris label="Waktu respons">{db.latensi_ms} ms</Baris>
                  {db.ukuran_mb != null && <Baris label="Ukuran database">{db.ukuran_mb} MB</Baris>}
                  {db.tabel_terbesar?.length > 0 && (
                    <Baris label="Tabel terbesar">{db.tabel_terbesar.map((x) => `${x.nama} (${x.mb} MB)`).join(", ")}</Baris>
                  )}
                </>
              ) : <p className="text-sm text-red-700">{db.galat}</p>}
            </Bagian>

            <Bagian judul="WhatsApp (Fonnte)" status={<Badge color={!wa.tersedia ? "slate" : perangkat?.status === "connect" ? "green" : "red"}>
              {!wa.tersedia ? "Belum aktif" : perangkat?.galat ? "Bermasalah" : perangkat?.status === "connect" ? "Terhubung" : "Terputus"}</Badge>}>
              {!wa.tersedia ? <p className="text-sm text-slate-500">FONNTE_TOKEN belum diisi di server.</p> : (
                <>
                  {perangkat?.galat ? <p className="mb-2 text-sm text-red-700">{perangkat.galat}</p> : (
                    <>
                      <Baris label="Perangkat">{perangkat?.nama || "-"} {perangkat?.perangkat && <span className="text-slate-400">({perangkat.perangkat})</span>}</Baris>
                      <Baris label="Paket">{perangkat?.paket || "-"}{perangkat?.kedaluwarsa ? ` · sampai ${perangkat.kedaluwarsa}` : ""}</Baris>
                      <Baris label="Sisa kuota pesan">{perangkat?.kuota || "-"}</Baris>
                    </>
                  )}
                  <Baris label="Pengiriman otomatis">{wa.otomatis ? "Aktif" : "Dimatikan"}</Baris>
                  <Baris label="24 jam terakhir">{wa.terkirim_24j} terkirim · <span className={wa.gagal_24j ? "text-red-600" : ""}>{wa.gagal_24j} gagal</span></Baris>
                </>
              )}
            </Bagian>

            <Bagian judul="Keamanan login">
              <Baris label="Login gagal (24 jam)">{d.keamanan.login_gagal_24j}</Baris>
              <Baris label="Akun terkunci sekarang">{d.keamanan.akun_terkunci > 0 ? <span className="text-amber-600">{d.keamanan.akun_terkunci}</span> : 0}</Baris>
            </Bagian>

            <Bagian judul="Server & cadangan">
              <Baris label="Aktif sejak">{durasi(d.server.uptime_detik)} lalu</Baris>
              <Baris label="Memori terpakai">{d.server.memori_mb} MB · {d.server.goroutine} proses</Baris>
              <Baris label="Versi Go · zona waktu">{d.server.go} · {d.server.zona}</Baris>
              <Baris label="Cadangan data">{d.cadangan?.hari_lalu == null ? <span className="text-amber-600">Belum pernah</span> : `${d.cadangan.hari_lalu} hari lalu`}</Baris>
              {d.langganan && (
                <Baris label="Masa aktif langganan">
                  <span className={d.langganan.pengingat_aktif ? "text-amber-600" : "text-emerald-700"}>
                    {d.langganan.sisa_hari >= 0 ? `${d.langganan.sisa_hari} hari lagi` : "Kadaluarsa"} ({tanggal(d.langganan.tanggal_berakhir)})
                  </span>
                </Baris>
              )}
            </Bagian>
          </div>

          <Card className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3">
              <h2 className="font-bold text-slate-900">Galat server terakhir</h2>
              <Badge color={d.galat.jumlah_24j ? "amber" : "green"}>{d.galat.jumlah_24j} dalam 24 jam</Badge>
            </div>
            {d.galat.terakhir.length === 0 ? (
              <EmptyState title="Tidak ada galat tercatat" text="Galat server (HTTP 5xx dan panic) akan muncul di sini." />
            ) : (
              <ul className="divide-y divide-slate-100 text-sm">
                {d.galat.terakhir.map((g, i) => (
                  <li key={i} className="px-5 py-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge color="red">{g.status}</Badge>
                      <code className="text-xs text-slate-700">{g.metode} {g.path}</code>
                      <span className="ml-auto text-xs text-slate-400">{tanggal(g.waktu, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
                    </div>
                    {g.pesan && <p className="mt-1 break-words text-xs text-slate-500">{g.pesan}</p>}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}
    </>
  )
}
