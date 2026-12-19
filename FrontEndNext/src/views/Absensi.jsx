"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import clsx from "clsx"
import {
  HiOutlineChatAlt2,
  HiOutlineCheck,
  HiOutlineClipboardCheck,
  HiOutlineDocumentText,
  HiOutlinePaperClip,
  HiOutlineX,
} from "react-icons/hi"
import {
  ambilLampiranIzin,
  getAbsensi,
  getIzinList,
  getKelasSaya,
  getRekapAbsensi,
  simpanAbsensi,
  verifikasiIzin,
} from "../lib/api"
import { useAuth } from "../lib/auth"
import { useQuery } from "../lib/hooks"
import { tanggal as fmtTanggal, waLink } from "../lib/format"
import { Badge, Button, Card, EmptyState, ErrorState, Input, Modal, PageHeader, ResponsiveTable, Select, Skeleton, useToast } from "../components/ui"

const STATUS = [
  { key: "hadir", label: "Hadir", on: "bg-emerald-600 text-white", off: "text-emerald-700 hover:bg-emerald-50" },
  { key: "izin", label: "Izin", on: "bg-blue-600 text-white", off: "text-blue-700 hover:bg-blue-50" },
  { key: "sakit", label: "Sakit", on: "bg-amber-500 text-white", off: "text-amber-700 hover:bg-amber-50" },
  { key: "alfa", label: "Alfa", on: "bg-red-600 text-white", off: "text-red-700 hover:bg-red-50" },
]

const today = () => new Date().toLocaleDateString("en-CA") // YYYY-MM-DD (waktu lokal perangkat)
const thisMonth = () => today().slice(0, 7)

function waPesan(phone, text) {
  const base = waLink(phone)
  return base ? `${base}?text=${encodeURIComponent(text)}` : ""
}

export default function Absensi() {
  const { role } = useAuth()
  const isAdmin = role === "admin"
  const toast = useToast()
  const kelas = useQuery("/kelas-saya", getKelasSaya)

  const [kelasId, setKelasId] = useState("")
  const [izinKelasId, setIzinKelasId] = useState("") // "" = semua kelas
  const [izinStatusFilter, setIzinStatusFilter] = useState("") // "" = semua status
  const [tab, setTab] = useState("harian")
  const [tanggal, setTanggal] = useState(today())
  const [bulan, setBulan] = useState(thisMonth())
  const [periode, setPeriode] = useState("bulan") // rekap: per bulan atau per semester

  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [sudahDiisi, setSudahDiisi] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [rekap, setRekap] = useState(null)

  const [izinList, setIzinList] = useState([])
  const [izinLoading, setIzinLoading] = useState(false)
  const [izinError, setIzinError] = useState(null)
  const [izinCatatan, setIzinCatatan] = useState({})
  const [izinBusy, setIzinBusy] = useState(0)
  const [izinReload, setIzinReload] = useState(0)
  const [lampiranPreview, setLampiranPreview] = useState(null)
  const [lampiranBusy, setLampiranBusy] = useState(0)

  // Dukung ?tab=izin dari sidebar Admin / Dashboard Guru tanpa membutuhkan Suspense
  useEffect(() => {
    const syncTab = () => {
      const t = new URLSearchParams(window.location.search).get("tab")
      if (t === "izin" || t === "rekap" || t === "harian") setTab(t)
    }
    syncTab()
    window.addEventListener("popstate", syncTab)
    window.addEventListener("absensi:tab", syncTab)
    return () => {
      window.removeEventListener("popstate", syncTab)
      window.removeEventListener("absensi:tab", syncTab)
    }
  }, [])

  useEffect(() => {
    return () => {
      if (lampiranPreview?.url) URL.revokeObjectURL(lampiranPreview.url)
    }
  }, [lampiranPreview])

  const kelasList = kelas.data || []
  const selected = kelasId || String(kelasList[0]?.id_kelas || "")

  const muat = useCallback(async () => {
    if (!selected || tab === "izin") return
    setLoading(true)
    setError(null)
    try {
      if (tab === "harian") {
        const res = await getAbsensi(selected, tanggal)
        setRows((res.data || []).map((r) => ({ ...r, status: r.status || "hadir" })))
        setSudahDiisi(!!res.sudah_diisi)
        setDirty(!res.sudah_diisi)
      } else {
        setRekap(await getRekapAbsensi(selected, bulan, periode === "semester" ? "semester" : undefined))
      }
    } catch (err) {
      setError(err)
    } finally {
      setLoading(false)
    }
  }, [selected, tanggal, bulan, tab, periode])

  useEffect(() => { muat() }, [muat])

  // Muat seluruh pengajuan izin yang berhak dilihat admin/guru agar lencana menunggu akurat lintas semua kelas
  useEffect(() => {
    let alive = true
    setIzinLoading(true)
    setIzinError(null)
    getIzinList()
      .then((res) => alive && setIzinList(Array.isArray(res) ? res : []))
      .catch((err) => alive && setIzinError(err))
      .finally(() => alive && setIzinLoading(false))
    return () => { alive = false }
  }, [izinReload])

  const izinMenungguTotal = useMemo(
    () => izinList.filter((i) => i.status === "menunggu").length,
    [izinList]
  )

  const izinShown = useMemo(
    () => izinList.filter((i) => {
      if (izinKelasId && String(i.id_kelas) !== String(izinKelasId)) return false
      if (izinStatusFilter && i.status !== izinStatusFilter) return false
      return true
    }),
    [izinList, izinKelasId, izinStatusFilter]
  )

  const handleTab = (next) => {
    setTab(next)
    if (typeof window !== "undefined") {
      const url = next === "harian" ? "/absensi" : `/absensi?tab=${next}`
      window.history.replaceState(null, "", url)
    }
  }

  const handleVerifikasi = async (id, status) => {
    setIzinBusy(id)
    try {
      const res = await verifikasiIzin(id, { status, catatan: izinCatatan[id] || "" })
      toast.success(res?.message || (status === "disetujui" ? "Pengajuan disetujui" : "Pengajuan ditolak"))
      setIzinReload((n) => n + 1)
      if (typeof window !== "undefined") window.dispatchEvent(new Event("izin:refresh"))
    } catch (err) {
      toast.error(err.message || "Gagal memverifikasi pengajuan")
    } finally {
      setIzinBusy(0)
    }
  }

  const bukaLampiran = async (item) => {
    setLampiranBusy(item.id)
    try {
      const { blob, type, nama } = await ambilLampiranIzin(item.id)
      const url = URL.createObjectURL(blob)
      const labelNama = nama || item.lampiran_nama || `lampiran-${item.id}`
      if (type.startsWith("image/")) {
        setLampiranPreview((prev) => {
          if (prev?.url) URL.revokeObjectURL(prev.url)
          return { url, type, nama: labelNama }
        })
      } else {
        const a = document.createElement("a")
        a.href = url
        a.download = labelNama
        document.body.appendChild(a)
        a.click()
        a.remove()
        setTimeout(() => URL.revokeObjectURL(url), 1000)
      }
    } catch (err) {
      toast.error(err.message || "Gagal membuka lampiran")
    } finally {
      setLampiranBusy(0)
    }
  }

  const tutupLampiran = () => {
    if (lampiranPreview?.url) URL.revokeObjectURL(lampiranPreview.url)
    setLampiranPreview(null)
  }

  const ubah = (id, patch) => { setRows((r) => r.map((x) => (x.id_siswa === id ? { ...x, ...patch } : x))); setDirty(true) }
  const semuaHadir = () => { setRows((r) => r.map((x) => ({ ...x, status: "hadir", keterangan: "" }))); setDirty(true) }

  const ringkas = useMemo(() => {
    const c = { hadir: 0, izin: 0, sakit: 0, alfa: 0 }
    rows.forEach((r) => { c[r.status] = (c[r.status] || 0) + 1 })
    return c
  }, [rows])

  const simpan = async () => {
    setSaving(true)
    try {
      const res = await simpanAbsensi({
        kelas_id: Number(selected), tanggal,
        items: rows.map((r) => ({ id_siswa: r.id_siswa, status: r.status, keterangan: r.status === "hadir" ? "" : r.keterangan || "" })),
      })
      toast.success(res?.wa_dijadwalkan > 0
        ? `Absensi tersimpan. ${res.wa_dijadwalkan} orang tua siswa alfa akan dikabari lewat WhatsApp sekitar 3 menit lagi.`
        : "Absensi tersimpan")
      setSudahDiisi(true)
      setDirty(false)
    } catch (err) {
      toast.error(err.message)
    } finally {
      setSaving(false)
    }
  }

  const kolomRekap = [
    { key: "nama", header: "Siswa", primary: true, render: (r) => <span className="font-semibold text-slate-900">{r.nama_siswa}</span> },
    { key: "hadir", header: "Hadir", align: "center" },
    { key: "izin", header: "Izin", align: "center" },
    { key: "sakit", header: "Sakit", align: "center" },
    { key: "alfa", header: "Alfa", align: "center", render: (r) => <span className={r.alfa > 0 ? "font-bold text-red-600" : ""}>{r.alfa}</span> },
    { key: "persen", header: "Kehadiran", align: "center", render: (r) => <Badge color={r.persen >= 90 ? "green" : r.persen >= 75 ? "amber" : "red"}>{r.persen}%</Badge> },
  ]

  const modeTabs = [
    ["harian", "Input harian"],
    ["rekap", "Rekap"],
    ["izin", "Pengajuan Izin"],
  ]

  return (
    <>
      <PageHeader
        title={tab === "izin" ? "Verifikasi Pengajuan Izin" : "Absensi Siswa"}
        subtitle={
          tab === "izin"
            ? (isAdmin ? "Tinjau dan setujui pengajuan izin atau sakit dari orang tua di semua kelas" : "Tinjau pengajuan izin atau sakit siswa di kelas yang Anda ampu")
            : "Catat kehadiran harian dan lihat rekap per bulan atau per semester"
        }
      />

      {kelas.error && !kelas.data && tab !== "izin" ? <Card><ErrorState error={kelas.error} onRetry={kelas.refetch} /></Card> : kelas.loading && !kelas.data && tab !== "izin" ? (
        <Skeleton className="h-40 rounded-2xl" />
      ) : kelasList.length === 0 && tab !== "izin" ? (
        <Card><EmptyState icon={HiOutlineClipboardCheck} title="Belum ada kelas"
          text="Absensi muncul bila Anda wali kelas atau punya jadwal mengajar di suatu kelas." /></Card>
      ) : (
        <>
          <Card className="mb-4 flex flex-col gap-3 p-4 lg:flex-row lg:items-end">
            <div className="grid flex-1 gap-3 sm:grid-cols-2">
              {tab === "izin" ? (
                <>
                  <Select label="Filter Kelas" value={izinKelasId} onChange={(e) => setIzinKelasId(e.target.value)}>
                    <option value="">Semua kelas</option>
                    {kelasList.map((k) => <option key={k.id_kelas} value={k.id_kelas}>{k.nama_kelas}</option>)}
                  </Select>
                  <Select label="Status" value={izinStatusFilter} onChange={(e) => setIzinStatusFilter(e.target.value)}>
                    <option value="">Semua status</option>
                    <option value="menunggu">Menunggu</option>
                    <option value="disetujui">Disetujui</option>
                    <option value="ditolak">Ditolak</option>
                  </Select>
                </>
              ) : (
                <>
                  <Select label="Kelas" value={selected} onChange={(e) => setKelasId(e.target.value)}>
                    {kelasList.map((k) => <option key={k.id_kelas} value={k.id_kelas}>{k.nama_kelas}</option>)}
                  </Select>
                  {tab === "harian"
                    ? <Input label="Tanggal" type="date" max={today()} value={tanggal} onChange={(e) => e.target.value && setTanggal(e.target.value)} />
                    : <Select label="Periode rekap" value={periode} onChange={(e) => setPeriode(e.target.value)}>
                      <option value="bulan">Per bulan</option>
                      <option value="semester">Per semester</option>
                    </Select>}
                </>
              )}
              {tab === "rekap" && periode === "bulan" && (
                <Input label="Bulan" type="month" max={thisMonth()} value={bulan} onChange={(e) => e.target.value && setBulan(e.target.value)} />
              )}
            </div>
            <div className="flex flex-wrap gap-2 lg:shrink-0" role="tablist" aria-label="Mode absensi">
              {modeTabs.map(([k, l]) => (
                <button
                  key={k}
                  type="button"
                  role="tab"
                  aria-selected={tab === k}
                  onClick={() => handleTab(k)}
                  className={clsx(
                    "inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition",
                    tab === k ? "bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-sm" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  )}
                >
                  {l}
                  {k === "izin" && izinMenungguTotal > 0 && (
                    <span className={clsx("inline-flex h-5 min-w-[1.25rem] items-center justify-center rounded-full px-1.5 text-[11px] font-bold",
                      tab === k ? "bg-white/25 text-white" : "bg-amber-500 text-white")}>
                      {izinMenungguTotal}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </Card>

          {tab === "izin" ? (
            izinError ? (
              <Card><ErrorState error={izinError} onRetry={() => setIzinReload((n) => n + 1)} /></Card>
            ) : izinLoading && izinList.length === 0 ? (
              <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-24 rounded-2xl" />)}</div>
            ) : izinShown.length === 0 ? (
              <Card>
                <EmptyState
                  icon={HiOutlineDocumentText}
                  title="Belum ada pengajuan izin"
                  text={izinKelasId || izinStatusFilter
                    ? "Coba ubah filter kelas atau status untuk melihat pengajuan lainnya."
                    : "Pengajuan izin atau sakit dari orang tua akan tampil di sini."}
                />
              </Card>
            ) : (
              <div className="space-y-3">
                {izinShown.map((item) => {
                  const rentang = item.tanggal_selesai && item.tanggal_selesai !== item.tanggal_mulai
                    ? `${fmtTanggal(item.tanggal_mulai)} – ${fmtTanggal(item.tanggal_selesai)}`
                    : fmtTanggal(item.tanggal_mulai)
                  const pending = item.status === "menunggu"
                  const waHref = waPesan(item.nohp_ortu, `Yth. Orang tua/wali dari ${item.nama_siswa}, kami mengonfirmasi pengajuan ${item.jenis} tanggal ${rentang}.`)
                  return (
                    <Card key={item.id} className="p-4 sm:p-5">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="text-base font-bold text-slate-900">{item.nama_siswa}</p>
                          <p className="text-xs text-slate-500">
                            {item.nisn ? `NISN ${item.nisn} · ` : ""}Kelas {item.nama_kelas || "-"} · {rentang}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge color={item.jenis === "sakit" ? "amber" : "blue"}>
                            {item.jenis === "sakit" ? "Sakit" : "Izin"}
                          </Badge>
                          <Badge color={item.status === "disetujui" ? "green" : item.status === "ditolak" ? "red" : "amber"}>
                            {item.status === "disetujui" ? "Disetujui" : item.status === "ditolak" ? "Ditolak" : "Menunggu"}
                          </Badge>
                        </div>
                      </div>

                      <p className="mt-2.5 text-sm leading-relaxed text-slate-700">{item.alasan}</p>

                      <div className="mt-2.5 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                        {item.ada_lampiran && (
                          <button
                            type="button"
                            disabled={lampiranBusy === item.id}
                            onClick={() => bukaLampiran(item)}
                            className="inline-flex items-center gap-1 font-semibold text-blue-600 hover:underline disabled:opacity-60"
                          >
                            <HiOutlinePaperClip className="h-3.5 w-3.5" aria-hidden="true" />
                            {lampiranBusy === item.id ? "Membuka..." : (item.lampiran_nama || "Lihat lampiran")}
                          </button>
                        )}
                        {waHref && (
                          <a
                            href={waHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100"
                          >
                            <HiOutlineChatAlt2 className="h-3.5 w-3.5" aria-hidden="true" /> Hubungi ortu
                          </a>
                        )}
                        {item.dibuat && <span className="text-slate-400">Dikirim {item.dibuat}</span>}
                      </div>

                      {pending ? (
                        <div className="mt-4 flex flex-col gap-2 border-t border-slate-100 pt-3 sm:flex-row sm:items-center">
                          <input
                            type="text"
                            maxLength={400}
                            value={izinCatatan[item.id] || ""}
                            onChange={(e) => setIzinCatatan((m) => ({ ...m, [item.id]: e.target.value }))}
                            placeholder="Catatan verifikasi untuk orang tua (opsional)"
                            aria-label={`Catatan verifikasi ${item.nama_siswa}`}
                            className="input min-w-0 flex-1 py-1.5 text-sm"
                          />
                          <div className="flex shrink-0 gap-2">
                            <Button
                              size="sm"
                              variant="danger"
                              icon={HiOutlineX}
                              loading={izinBusy === item.id}
                              onClick={() => handleVerifikasi(item.id, "ditolak")}
                            >
                              Tolak
                            </Button>
                            <Button
                              size="sm"
                              variant="success"
                              icon={HiOutlineCheck}
                              loading={izinBusy === item.id}
                              onClick={() => handleVerifikasi(item.id, "disetujui")}
                            >
                              Setujui
                            </Button>
                          </div>
                        </div>
                      ) : item.catatan_verifikasi ? (
                        <p className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
                          <span className="font-semibold text-slate-700">Catatan{item.diverifikasi_oleh ? ` (${item.diverifikasi_oleh})` : ""}:</span>{" "}
                          {item.catatan_verifikasi}
                        </p>
                      ) : null}
                    </Card>
                  )
                })}
              </div>
            )
          ) : error ? <Card><ErrorState error={error} onRetry={muat} /></Card> : loading ? (
            <div className="space-y-3">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-16 rounded-2xl" />)}</div>
          ) : tab === "harian" ? (
            rows.length === 0 ? (
              <Card><EmptyState icon={HiOutlineClipboardCheck} title="Kelas ini belum punya siswa" /></Card>
            ) : (
              <>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap gap-2 text-xs font-semibold">
                    <Badge color="green">Hadir {ringkas.hadir}</Badge><Badge color="blue">Izin {ringkas.izin}</Badge>
                    <Badge color="amber">Sakit {ringkas.sakit}</Badge><Badge color="red">Alfa {ringkas.alfa}</Badge>
                    {!sudahDiisi && <Badge color="slate">Belum disimpan</Badge>}
                  </div>
                  <Button variant="secondary" size="sm" onClick={semuaHadir}>Semua hadir</Button>
                </div>

                <ul className="space-y-2">
                  {rows.map((r, i) => (
                    <li key={r.id_siswa} className="card p-3 sm:p-4">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <p className="min-w-0 font-semibold text-slate-900"><span className="mr-2 text-slate-400">{i + 1}.</span>{r.nama_siswa}</p>
                        <div className="grid grid-cols-4 gap-1 rounded-xl bg-slate-50 p-1 sm:w-80">
                          {STATUS.map((s) => (
                            <button key={s.key} type="button" onClick={() => ubah(r.id_siswa, { status: s.key })} aria-pressed={r.status === s.key}
                              className={clsx("rounded-lg py-2 text-xs font-bold transition", r.status === s.key ? s.on : s.off)}>{s.label}</button>
                          ))}
                        </div>
                      </div>
                      {r.status !== "hadir" && (
                        <input className="input mt-3" placeholder="Keterangan (opsional)" value={r.keterangan || ""} maxLength={300}
                          onChange={(e) => ubah(r.id_siswa, { keterangan: e.target.value })} aria-label={`Keterangan ${r.nama_siswa}`} />
                      )}
                    </li>
                  ))}
                </ul>

                <div className="sticky bottom-0 -mx-4 mt-4 border-t border-slate-200 bg-white/90 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-2xl sm:border">
                  <Button onClick={simpan} loading={saving} disabled={!dirty} className="w-full sm:w-auto">{sudahDiisi ? "Simpan Perubahan" : "Simpan Absensi"}</Button>
                </div>
              </>
            )
          ) : (
            <>
              <p className="mb-3 text-sm text-slate-500">
                {periode === "semester" && rekap?.dari ? `Semester ${fmtTanggal(rekap.dari)} – ${fmtTanggal(rekap.sampai)} · ` : ""}
                Hari yang sudah tercatat {periode === "semester" ? "dalam semester ini" : "bulan ini"}: <b>{rekap?.hari_tercatat ?? 0}</b>
              </p>
              <ResponsiveTable columns={kolomRekap} rows={rekap?.data || []} rowKey={(r) => r.id_siswa}
                empty={<EmptyState icon={HiOutlineClipboardCheck} title="Belum ada data absensi" />} />
            </>
          )}
        </>
      )}

      <Modal open={!!lampiranPreview} onClose={tutupLampiran} title={lampiranPreview?.nama || "Lampiran Izin"}>
        {lampiranPreview && (
          <div className="space-y-3">
            <img src={lampiranPreview.url} alt={lampiranPreview.nama || "Lampiran"} className="max-h-[70vh] w-full rounded-xl bg-slate-50 object-contain" />
            <div className="flex justify-end">
              <a href={lampiranPreview.url} download={lampiranPreview.nama || "lampiran"} className="btn btn-secondary btn-sm">
                Unduh File
              </a>
            </div>
          </div>
        )}
      </Modal>
    </>
  )
}
