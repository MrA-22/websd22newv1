"use client"

import { useMemo, useState } from "react"
import { HiOutlineCalendar, HiOutlineDocumentDownload, HiOutlinePlus, HiOutlineTrash } from "react-icons/hi"
import { addJadwal, addMapel, deleteJadwal, getGuru, getIdentitas, getJadwal, getKelas, getMapel, resetJadwal } from "../lib/api"
import { useQuery } from "../lib/hooks"
import { HARI, fieldErrors, hhmm } from "../lib/format"
import { generateSlots } from "../lib/jadwalSlots"
import { Badge, Button, Card, ConfirmDialog, EmptyState, ErrorState, Input, Modal, PageHeader, Select, Skeleton, useToast } from "../components/ui"
import clsx from "clsx"

const loadIstirahat = () => {
  const n = Number(localStorage.getItem("sd22_istirahat"))
  return Number.isInteger(n) && n >= 0 && n <= 5 ? n : 2
}

export default function JadwalPanel() {
  const toast = useToast()
  const jadwal = useQuery("/jadwal", getJadwal)
  const kelas = useQuery("/kelas", getKelas)
  const mapel = useQuery("/mapel", getMapel)
  const guru = useQuery("/guru", getGuru)

  const [kelasId, setKelasId] = useState("")
  const [hariAktif, setHariAktif] = useState(HARI[0]) // tampilan HP: satu hari per layar
  const [istirahat, setIstirahat] = useState(loadIstirahat)
  const [exportKelas, setExportKelas] = useState("all")
  const [exporting, setExporting] = useState("")

  const [form, setForm] = useState(null) // { hari, slot, mapel_id, guru_id }
  const [formError, setFormError] = useState("")
  const [saving, setSaving] = useState(false)
  const [mapelOpen, setMapelOpen] = useState(false)
  const [mapelBaru, setMapelBaru] = useState("")
  const [mapelError, setMapelError] = useState("")
  const [hapus, setHapus] = useState(null)
  const [reset, setReset] = useState(false)
  const [busy, setBusy] = useState(false)

  const kelasList = kelas.data || []
  const selected = kelasId || String(kelasList[0]?.id_kelas || "")
  const slots = useMemo(() => generateSlots(istirahat), [istirahat])

  const jadwalKelas = useMemo(
    () => (jadwal.data || []).filter((j) => String(j.kelas_id) === selected),
    [jadwal.data, selected]
  )
  const toMin = (t) => { const [h, m] = String(t).split(":"); return Number(h) * 60 + Number(m) }
  const overlap = (j, slot) => toMin(j.jam_mulai) < toMin(slot.jamSelesai) && toMin(j.jam_selesai) > toMin(slot.jamMulai)
  const find = (hari, slot) => jadwalKelas.find((j) => j.hari === hari && overlap(j, slot))

  // Guru yang sudah punya jadwal di kelas LAIN pada hari & jam yang sama → tidak boleh dipilih lagi
  const namaKelas = (id) => kelasList.find((k) => String(k.id_kelas) === String(id))?.nama_kelas || "-"
  const guruSibuk = (guruId, hari, slot) =>
    (jadwal.data || []).find((j) => String(j.guru_id) === String(guruId) && j.hari === hari && overlap(j, slot))

  const norm = (v) => String(v || "").trim().toLowerCase()
  const mapelDipilih = (mapel.data || []).find((m) => String(m.id_mapel) === String(form?.mapel_id))
  const guruCocok = mapelDipilih ? (guru.data || []).filter((g) => norm(g.mengajar) === norm(mapelDipilih.mapel)) : []
  const daftarGuru = mapelDipilih ? (guruCocok.length ? guruCocok : guru.data || []) : []
  const guruTersedia = form ? daftarGuru.filter((g) => !guruSibuk(g.id_guru, form.hari, form.slot)) : []

  const pilihMapel = (mapelId) => {
    const m = (mapel.data || []).find((x) => String(x.id_mapel) === String(mapelId))
    const cocok = m ? (guru.data || []).filter((g) => norm(g.mengajar) === norm(m.mapel)) : []
    const bebas = cocok.filter((g) => !guruSibuk(g.id_guru, form.hari, form.slot))
    // Bila hanya satu guru yang cocok & tersedia, langsung dipilihkan
    setForm({ ...form, mapel_id: mapelId, guru_id: bebas.length === 1 ? String(bebas[0].id_guru) : "" })
  }

  const changeIstirahat = (n) => {
    setIstirahat(n)
    localStorage.setItem("sd22_istirahat", String(n))
  }

  const openAdd = (hari, slot) => { setFormError(""); setForm({ hari, slot, mapel_id: "", guru_id: "" }) }

  const save = async () => {
    if (!form.mapel_id || !form.guru_id) return setFormError("Mata pelajaran dan guru wajib dipilih")
    setSaving(true)
    setFormError("")
    try {
      await addJadwal({
        kelas_id: Number(selected), hari: form.hari, mapel_id: Number(form.mapel_id), guru_id: Number(form.guru_id),
        jam_mulai: form.slot.jamMulai + ":00", jam_selesai: form.slot.jamSelesai + ":00",
      })
      toast.success("Jadwal ditambahkan")
      setForm(null)
      jadwal.refetch()
    } catch (err) {
      setFormError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const removeOne = async () => {
    setBusy(true)
    try {
      await deleteJadwal(hapus.id)
      jadwal.setData((d) => d.filter((j) => j.id !== hapus.id))
      toast.success("Jadwal dihapus")
      setHapus(null)
    } catch (err) { toast.error(err.message) } finally { setBusy(false) }
  }

  const doReset = async () => {
    setBusy(true)
    try {
      await resetJadwal(Number(selected))
      jadwal.setData((d) => d.filter((j) => String(j.kelas_id) !== selected))
      toast.success("Jadwal kelas direset")
      setReset(false)
    } catch (err) { toast.error(err.message) } finally { setBusy(false) }
  }

  const saveMapel = async () => {
    try {
      await addMapel({ mapel: mapelBaru })
      toast.success("Mata pelajaran ditambahkan")
      setMapelOpen(false)
      setMapelBaru("")
      mapel.refetch()
    } catch (err) {
      setMapelError(fieldErrors(err).mapel || err.message)
    }
  }

  const doExport = async (type) => {
    setExporting(type)
    try {
      const [mod, identitas] = await Promise.all([import("../lib/exportJadwal"), getIdentitas().catch(() => null)])
      const list = exportKelas === "all" ? kelasList : kelasList.filter((k) => String(k.id_kelas) === exportKelas)
      const args = { kelasList: list, jadwal: jadwal.data || [], slots, hariList: HARI, identitas }
      await (type === "pdf" ? mod.exportJadwalPDF(args) : mod.exportJadwalWord(args))
    } catch (err) {
      toast.error("Gagal membuat file: " + err.message)
    } finally {
      setExporting("")
    }
  }

  const renderCell = (hari, slot) => {
    const j = find(hari, slot)
    if (slot.type === "istirahat") return <span className="badge bg-emerald-50 text-emerald-700">Istirahat</span>
    if (!j) {
      return (
        <button onClick={() => openAdd(hari, slot)} className="flex min-h-[2.75rem] w-full items-center justify-center gap-1 rounded-lg border border-dashed border-slate-300 text-xs font-medium text-slate-400 transition hover:border-blue-400 hover:bg-blue-50 hover:text-blue-600">
          <HiOutlinePlus className="h-4 w-4" /> <span className="md:hidden">Tambah</span>
        </button>
      )
    }
    return (
      <div className="group relative rounded-lg bg-blue-50 px-2.5 py-2 text-left">
        <p className="truncate text-sm font-semibold text-blue-900">{j.mapel?.mapel || "-"}</p>
        <p className="truncate text-xs text-blue-700/80">{j.guru?.nama_guru || "-"}</p>
        <button onClick={() => setHapus(j)} aria-label="Hapus jadwal"
          className="absolute right-1 top-1 rounded-md p-1 text-blue-400 hover:bg-white hover:text-red-600 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100">
          <HiOutlineTrash className="h-4 w-4" />
        </button>
      </div>
    )
  }

  const loading = (kelas.loading && !kelas.data) || (jadwal.loading && !jadwal.data)
  const err = kelas.error || jadwal.error

  return (
    <>
      <PageHeader title="Jadwal Pelajaran" subtitle="Klik kotak kosong untuk menambah pelajaran"
        actions={<Button variant="secondary" size="sm" icon={HiOutlinePlus} onClick={() => { setMapelError(""); setMapelOpen(true) }}>Mata Pelajaran</Button>} />

      {err && !kelas.data ? <Card><ErrorState error={err} onRetry={() => { kelas.refetch(); jadwal.refetch() }} /></Card> : loading ? (
        <Skeleton className="h-96 rounded-2xl" />
      ) : kelasList.length === 0 ? (
        <Card><EmptyState icon={HiOutlineCalendar} title="Belum ada kelas" text="Tambahkan kelas di menu Data Siswa terlebih dahulu." /></Card>
      ) : (
        <>
          <Card className="mb-4 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
            <Select label="Kelas" value={selected} onChange={(e) => setKelasId(e.target.value)}>
              {kelasList.map((k) => <option key={k.id_kelas} value={k.id_kelas}>{k.nama_kelas}</option>)}
            </Select>
            <Select label="Istirahat per hari" value={istirahat} onChange={(e) => changeIstirahat(Number(e.target.value))}>
              {[0, 1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}x</option>)}
            </Select>
            <Select label="Export kelas" value={exportKelas} onChange={(e) => setExportKelas(e.target.value)}>
              <option value="all">Semua kelas</option>
              {kelasList.map((k) => <option key={k.id_kelas} value={k.id_kelas}>{k.nama_kelas}</option>)}
            </Select>
            <div className="flex items-end gap-2">
              <Button variant="secondary" size="sm" className="flex-1" icon={HiOutlineDocumentDownload} loading={exporting === "pdf"} onClick={() => doExport("pdf")}>PDF</Button>
              <Button variant="secondary" size="sm" className="flex-1" icon={HiOutlineDocumentDownload} loading={exporting === "docx"} onClick={() => doExport("docx")}>Word</Button>
            </div>
          </Card>

          <div className="mb-3 flex items-center justify-between">
            <Badge color="blue">{jadwalKelas.length} pelajaran terjadwal</Badge>
            <Button variant="ghost" size="sm" icon={HiOutlineTrash} className="text-red-600 hover:bg-red-50" disabled={!jadwalKelas.length} onClick={() => setReset(true)}>Reset jadwal kelas</Button>
          </div>

          {/* HP & tablet kecil: tab hari + daftar slot */}
          <div className="md:hidden">
            <div className="-mx-4 mb-3 flex gap-2 overflow-x-auto px-4 pb-1">
              {HARI.map((h) => (
                <button key={h} onClick={() => setHariAktif(h)}
                  className={clsx("shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition", hariAktif === h ? "bg-blue-600 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200")}>{h}</button>
              ))}
            </div>
            <ul className="space-y-2">
              {slots.map((s, i) => (
                <li key={i} className="card flex items-center gap-3 p-3">
                  <span className="w-24 shrink-0 text-xs font-bold text-slate-500">{s.jamMulai}–{s.jamSelesai}</span>
                  <div className="min-w-0 flex-1">{renderCell(hariAktif, s)}</div>
                </li>
              ))}
            </ul>
          </div>

          {/* Laptop: grid mingguan */}
          <div className="table-wrap hidden md:block">
            <table className="table-base min-w-[760px]">
              <thead>
                <tr><th className="w-12">Jam</th><th className="w-28">Waktu</th>{HARI.map((h) => <th key={h}>{h}</th>)}</tr>
              </thead>
              <tbody>
                {slots.map((s, i) => (
                  <tr key={i} className={s.type === "istirahat" ? "bg-emerald-50/50" : ""}>
                    <td className="font-semibold">{s.type === "mapel" ? slots.slice(0, i + 1).filter((x) => x.type === "mapel").length : ""}</td>
                    <td className="whitespace-nowrap text-xs font-medium text-slate-500">{s.jamMulai}–{s.jamSelesai}</td>
                    {s.type === "istirahat"
                      ? <td colSpan={HARI.length} className="text-center text-xs font-semibold tracking-widest text-emerald-700">ISTIRAHAT</td>
                      : HARI.map((h) => <td key={h} className="min-w-[8.5rem] p-1.5">{renderCell(h, s)}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* Tambah jadwal */}
      <Modal open={!!form} onClose={() => setForm(null)} title="Tambah Pelajaran" size="sm"
        footer={<><Button variant="secondary" onClick={() => setForm(null)}>Batal</Button><Button onClick={save} loading={saving}>Simpan</Button></>}>
        {form && (
          <div className="space-y-4">
            <p className="rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-600">
              Kelas <b>{kelasList.find((k) => String(k.id_kelas) === selected)?.nama_kelas}</b> · {form.hari} · {form.slot.jamMulai}–{form.slot.jamSelesai}
            </p>
            <Select label="Mata pelajaran" value={form.mapel_id} onChange={(e) => pilihMapel(e.target.value)}>
              <option value="">Pilih mata pelajaran</option>
              {(mapel.data || []).map((m) => <option key={m.id_mapel} value={m.id_mapel}>{m.mapel}</option>)}
            </Select>
            <Select label="Guru pengajar" value={form.guru_id} disabled={!mapelDipilih}
              onChange={(e) => setForm({ ...form, guru_id: e.target.value })}
              hint={!mapelDipilih ? "Pilih mata pelajaran dulu — daftar guru menyesuaikan." :
                guruCocok.length === 0 ? "Belum ada guru dengan mata pelajaran ini, menampilkan semua guru." :
                guruTersedia.length === 0 ? "Semua guru mapel ini sudah mengajar di kelas lain pada jam tersebut." :
                `${guruCocok.length} guru mengajar ${mapelDipilih.mapel}${guruCocok.length > 1 ? " — pilih salah satu" : ""}.`}>
              <option value="">{mapelDipilih ? "Pilih guru" : "— pilih mata pelajaran dulu —"}</option>
              {daftarGuru.map((g) => {
                const sibuk = guruSibuk(g.id_guru, form.hari, form.slot)
                return (
                  <option key={g.id_guru} value={g.id_guru} disabled={!!sibuk}>
                    {g.nama_guru}{sibuk ? ` — sudah mengajar di kelas ${namaKelas(sibuk.kelas_id)} (${hhmm(sibuk.jam_mulai)}–${hhmm(sibuk.jam_selesai)})` : ""}
                  </option>
                )
              })}
            </Select>
            {formError && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{formError}</p>}
          </div>
        )}
      </Modal>

      <Modal open={mapelOpen} onClose={() => setMapelOpen(false)} title="Tambah Mata Pelajaran" size="sm"
        footer={<><Button variant="secondary" onClick={() => setMapelOpen(false)}>Batal</Button><Button onClick={saveMapel}>Simpan</Button></>}>
        <Input label="Nama mata pelajaran" value={mapelBaru} error={mapelError} autoFocus onChange={(e) => setMapelBaru(e.target.value)} />
      </Modal>

      <ConfirmDialog open={!!hapus} onClose={() => setHapus(null)} onConfirm={removeOne} loading={busy}
        title="Hapus jadwal?" message={<>{hapus?.mapel?.mapel} ({hapus?.hari}, {hhmm(hapus?.jam_mulai)}) akan dihapus dari jadwal.</>} />
      <ConfirmDialog open={reset} onClose={() => setReset(false)} onConfirm={doReset} loading={busy}
        title="Reset jadwal kelas?" confirmText="Ya, reset" message="Seluruh jadwal pelajaran pada kelas ini akan dihapus." />
    </>
  )
}
