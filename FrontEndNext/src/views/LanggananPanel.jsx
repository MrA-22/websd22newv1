"use client"

import { useCallback, useEffect, useState } from "react"
import {
  HiOutlineBell,
  HiOutlineCalendar,
  HiOutlineCheckCircle,
  HiOutlineClipboardCopy,
  HiOutlineClock,
  HiOutlineExclamation,
  HiOutlineKey,
  HiOutlineLockClosed,
  HiOutlineRefresh,
  HiOutlineShieldCheck,
} from "react-icons/hi"
import { getIdentitas, getLangganan, simpanPengingatLangganan } from "../lib/api"
import { tanggal } from "../lib/format"
import { useQuery } from "../lib/hooks"
import { Badge, Button, Card, EmptyState, ErrorState, PageHeader, Skeleton, useToast } from "../components/ui"

const STATUS_META = {
  aktif: {
    label: "Aktif",
    color: "green",
    Ikon: HiOutlineCheckCircle,
    box: "border-emerald-200 bg-emerald-50 text-emerald-900",
    judul: "Langganan sekolah aktif",
  },
  segera_berakhir: {
    label: "Segera Berakhir",
    color: "amber",
    Ikon: HiOutlineExclamation,
    box: "border-amber-200 bg-amber-50 text-amber-900",
    judul: "Masa aktif langganan mendekati tanggal kadaluarsa",
  },
  masa_tenggang: {
    label: "Masa Tenggang",
    color: "red",
    Ikon: HiOutlineExclamation,
    box: "border-red-200 bg-red-50 text-red-900",
    judul: "Masa aktif telah lewat — sedang dalam masa tenggang",
  },
  terkunci: {
    label: "Terkunci",
    color: "red",
    Ikon: HiOutlineLockClosed,
    box: "border-red-300 bg-red-50 text-red-900",
    judul: "Akses admin terkunci karena masa aktif berakhir",
  },
}

const AKSI_LABEL = {
  aktivasi: "Aktivasi Awal",
  perpanjang: "Perpanjangan",
  kunci_akses: "Kunci Akses",
  buka_kunci: "Buka Kunci",
  ubah_pengaturan: "Pembaruan Paket",
}

function waHref(kontak, namaSekolah, info) {
  const digits = String(kontak || "").replace(/[^0-9]/g, "")
  if (!digits) return ""
  const intl = digits.startsWith("0") ? `62${digits.slice(1)}` : digits
  const pesan = encodeURIComponent(
    `Halo Pengelola, kami dari ${namaSekolah || "Sekolah"} ingin melakukan perpanjangan langganan.\n` +
      `Kode Lisensi: ${info?.kode_lisensi || "-"}\n` +
      `Paket: ${info?.paket || "Tahunan"}\n` +
      `Berakhir: ${info?.tanggal_berakhir || "-"}`
  )
  return `https://wa.me/${intl}?text=${pesan}`
}

export default function LanggananPanel() {
  const toast = useToast()
  const { data: identitas } = useQuery("/identitas", getIdentitas, { persist: true })
  const [res, setRes] = useState(null)
  const [err, setErr] = useState(null)
  const [loading, setLoading] = useState(true)
  const [hariPengingat, setHariPengingat] = useState(30)
  const [saving, setSaving] = useState(false)

  const muat = useCallback(async () => {
    setLoading(true)
    try {
      const r = await getLangganan()
      setRes(r)
      setHariPengingat(r?.data?.pengingat_hari || 30)
      setErr(null)
    } catch (e) {
      setErr(e)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    muat()
  }, [muat])

  const info = res?.data
  const riwayat = res?.riwayat || []
  const meta = STATUS_META[info?.status_efektif] || STATUS_META.aktif

  const totalDurasi = (() => {
    if (!info?.tanggal_mulai || !info?.tanggal_berakhir) return 365
    const a = Date.parse(`${info.tanggal_mulai}T00:00:00Z`)
    const b = Date.parse(`${info.tanggal_berakhir}T00:00:00Z`)
    const d = Math.round((b - a) / 86400000)
    return d > 0 ? d : 365
  })()

  const persentaseSisa = info
    ? Math.max(0, Math.min(100, Math.round((Math.max(0, info.sisa_hari) / totalDurasi) * 100)))
    : 0

  const copyKode = async () => {
    if (!info?.kode_lisensi) return
    try {
      await navigator.clipboard.writeText(info.kode_lisensi)
      toast.ok("Kode lisensi disalin")
    } catch {
      toast.err("Gagal menyalin kode")
    }
  }

  const simpanPengingat = async (e) => {
    e.preventDefault()
    setSaving(true)
    try {
      const r = await simpanPengingatLangganan({ pengingat_hari: Number(hariPengingat) })
      setRes((prev) => ({ ...(prev || {}), data: r?.data || prev?.data }))
      window.dispatchEvent(new Event("langganan:refresh"))
      toast.ok("Pengaturan pengingat perpanjangan disimpan")
    } catch (e2) {
      toast.err(e2?.message || "Gagal menyimpan pengaturan")
    } finally {
      setSaving(false)
    }
  }

  const linkWa = waHref(info?.kontak_host, identitas?.nama_sekolah, info)

  return (
    <>
      <PageHeader
        title="Masa Aktif Langganan"
        subtitle="Pantau tanggal kadaluarsa lisensi tahunan, pengingat perpanjangan, dan riwayat aktivasi"
        actions={
          <Button size="sm" variant="secondary" icon={HiOutlineRefresh} loading={loading} onClick={muat}>
            Periksa Status
          </Button>
        }
      />

      {err && !info ? (
        <Card>
          <ErrorState error={err} onRetry={muat} />
        </Card>
      ) : !info ? (
        <div className="space-y-4">
          <Skeleton className="h-28 rounded-2xl" />
          <Skeleton className="h-56 rounded-2xl" />
        </div>
      ) : (
        <div className="space-y-6">
          {/* Status Banner */}
          <div className={`flex flex-wrap items-start justify-between gap-4 rounded-2xl border p-5 ${meta.box}`} role="status">
            <div className="flex items-start gap-3">
              <meta.Ikon className="mt-0.5 h-6 w-6 shrink-0" aria-hidden="true" />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-base font-bold">{meta.judul}</p>
                  <Badge color={meta.color}>{meta.label}</Badge>
                </div>
                <p className="mt-1 text-sm opacity-90">
                  {info.status_efektif === "terkunci"
                    ? "Silakan hubungi pengelola (Host/Developer) untuk memperpanjang langganan agar akses penuh terbuka kembali."
                    : info.status_efektif === "masa_tenggang"
                      ? `Tanggal berakhir (${tanggal(info.tanggal_berakhir)}) sudah lewat ${info.lewat_hari} hari. Tersisa ${info.sisa_tenggang_hari} hari masa tenggang sebelum akses dikunci.`
                      : info.sisa_hari === 0
                        ? `Masa aktif berakhir hari ini (${tanggal(info.tanggal_berakhir)}).`
                        : `Tersisa ${info.sisa_hari} hari masa aktif hingga ${tanggal(info.tanggal_berakhir)}.`}
                </p>
              </div>
            </div>
            {linkWa && (
              <a
                href={linkWa}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-primary btn-sm shrink-0"
              >
                Hubungi Pengelola (WA)
              </a>
            )}
          </div>

          <div className="grid gap-5 lg:grid-cols-3">
            {/* Ringkasan Lisensi */}
            <Card className="p-5 lg:col-span-2">
              <div className="mb-4 flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 font-bold text-slate-900">
                  <HiOutlineShieldCheck className="h-5 w-5 text-blue-600" />
                  Detail Lisensi Sekolah
                </h2>
                <Badge color="blue">{info.paket || "Tahunan"}</Badge>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
                  <p className="text-xs font-medium text-slate-500">Kode Lisensi</p>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <code className="text-sm font-bold text-slate-900">{info.kode_lisensi}</code>
                    <button
                      type="button"
                      onClick={copyKode}
                      className="rounded-lg p-1.5 text-slate-500 transition hover:bg-white hover:text-blue-600"
                      title="Salin kode lisensi"
                    >
                      <HiOutlineClipboardCopy className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
                  <p className="text-xs font-medium text-slate-500">Tanggal Kadaluarsa</p>
                  <p className="mt-1 flex items-center gap-1.5 text-sm font-bold text-slate-900">
                    <HiOutlineCalendar className="h-4 w-4 text-blue-600" />
                    {tanggal(info.tanggal_berakhir)}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
                  <p className="text-xs font-medium text-slate-500">Tanggal Mulai Periode</p>
                  <p className="mt-1 text-sm font-semibold text-slate-800">{tanggal(info.tanggal_mulai)}</p>
                </div>

                <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
                  <p className="text-xs font-medium text-slate-500">Masa Tenggang</p>
                  <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-slate-800">
                    <HiOutlineClock className="h-4 w-4 text-slate-500" />
                    {info.masa_tenggang_hari} hari setelah kadaluarsa
                  </p>
                </div>
              </div>

              {/* Progress Bar */}
              <div className="mt-5">
                <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-slate-600">
                  <span>Sisa Masa Aktif</span>
                  <span>{info.sisa_hari > 0 ? `${info.sisa_hari} hari lagi (${persentaseSisa}%)` : "0 hari"}</span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full transition-all ${
                      info.status_efektif === "terkunci" || info.status_efektif === "masa_tenggang"
                        ? "bg-red-500"
                        : info.status_efektif === "segera_berakhir"
                          ? "bg-amber-500"
                          : "bg-emerald-500"
                    }`}
                    style={{ width: `${persentaseSisa}%` }}
                  />
                </div>
              </div>

              {info.catatan && (
                <p className="mt-4 rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
                  <span className="font-semibold text-slate-700">Catatan Pengelola:</span> {info.catatan}
                </p>
              )}
            </Card>

            {/* Pengaturan Pengingat */}
            <Card className="p-5">
              <h2 className="mb-2 flex items-center gap-2 font-bold text-slate-900">
                <HiOutlineBell className="h-5 w-5 text-blue-600" />
                Pengingat Perpanjangan
              </h2>
              <p className="mb-4 text-xs leading-relaxed text-slate-500">
                Atur berapa hari sebelum tanggal kadaluarsa sistem menampilkan pengingat di semua halaman panel admin.
              </p>

              <form onSubmit={simpanPengingat} className="space-y-3">
                <div>
                  <label htmlFor="pengingat_hari" className="mb-1 block text-xs font-semibold text-slate-700">
                    Mulai Ingatkan Sebelum Kadaluarsa
                  </label>
                  <select
                    id="pengingat_hari"
                    value={hariPengingat}
                    onChange={(e) => setHariPengingat(Number(e.target.value))}
                    className="input"
                  >
                    <option value={7}>7 hari sebelum berakhir</option>
                    <option value={14}>14 hari sebelum berakhir</option>
                    <option value={30}>30 hari sebelum berakhir (Rekomendasi)</option>
                    <option value={60}>60 hari sebelum berakhir</option>
                    <option value={90}>90 hari sebelum berakhir</option>
                  </select>
                </div>

                <Button type="submit" size="sm" loading={saving} className="w-full">
                  Simpan Pengingat
                </Button>
              </form>

              <div className="mt-5 border-t border-slate-100 pt-4 text-xs text-slate-500">
                <p className="flex items-center gap-1.5 font-semibold text-slate-700">
                  <HiOutlineKey className="h-4 w-4 text-slate-400" />
                  Kontrol Host / Developer
                </p>
                <p className="mt-1">
                  Perpanjangan masa aktif dan pembukaan kunci lisensi dikelola langsung oleh Host/Developer setelah konfirmasi pembayaran tahunan.
                </p>
                {info.kontak_host && (
                  <p className="mt-2 font-semibold text-slate-700">Kontak Pengelola: {info.kontak_host}</p>
                )}
              </div>
            </Card>
          </div>

          {/* Riwayat Perpanjangan */}
          <Card className="overflow-hidden">
            <div className="border-b border-slate-100 px-5 py-3.5">
              <h2 className="font-bold text-slate-900">Riwayat Aktivasi &amp; Perpanjangan</h2>
            </div>
            {riwayat.length === 0 ? (
              <EmptyState title="Belum ada riwayat perubahan langganan" />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Waktu</th>
                      <th className="px-4 py-3">Aksi</th>
                      <th className="px-4 py-3">Paket</th>
                      <th className="px-4 py-3">Perubahan Berakhir</th>
                      <th className="px-4 py-3">Catatan</th>
                      <th className="px-4 py-3">Oleh</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {riwayat.map((r) => (
                      <tr key={r.id}>
                        <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">
                          {tanggal(r.waktu, { day: "numeric", month: "short", year: "numeric" })}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <Badge color={r.aksi === "kunci_akses" ? "red" : r.aksi === "perpanjang" ? "green" : "blue"}>
                            {AKSI_LABEL[r.aksi] || r.aksi}
                          </Badge>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-800">{r.paket || "-"}</td>
                        <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-600">
                          {r.berakhir_sebelum ? `${tanggal(r.berakhir_sebelum)} → ` : ""}
                          <b>{r.berakhir_sesudah ? tanggal(r.berakhir_sesudah) : "-"}</b>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">{r.catatan || "-"}</td>
                        <td className="whitespace-nowrap px-4 py-3 text-xs font-medium text-slate-700">{r.oleh || "-"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}
    </>
  )
}
