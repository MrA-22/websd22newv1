"use client"

import { useState } from "react"
import { HiOutlineCalendar, HiOutlineChevronLeft, HiOutlineChevronRight, HiOutlinePencil, HiOutlinePlus, HiOutlineTrash } from "react-icons/hi"
import { addKegiatan, deleteKegiatan, updateKegiatan } from "../lib/api"
import { bulanSekarang, geserBulan, hariIniStr, JENIS, namaBulan, rentangTanggal, useKegiatanBulan } from "../lib/kegiatan"
import { fieldErrors } from "../lib/format"
import { Badge, Button, Card, ConfirmDialog, EmptyState, ErrorState, Input, Modal, PageHeader, Select, Skeleton, Textarea, useToast } from "../components/ui"

export default function KegiatanPanel() {
  const toast = useToast()
  const [bulan, setBulan] = useState(bulanSekarang())
  const [reload, setReload] = useState(0)
  const { data, loading, error } = useKegiatanBulan(bulan, reload)
  const [form, setForm] = useState(null)
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const [hapus, setHapus] = useState(null)
  const [busy, setBusy] = useState(false)

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const buka = (e) => {
    setErrors({})
    setForm(e
      ? { id: e.id, judul: e.judul, jenis: e.jenis, mulai: e.mulai, selesai: e.selesai || "", lokasi: e.lokasi || "", deskripsi: e.deskripsi || "" }
      : { judul: "", jenis: "kegiatan", mulai: bulan === bulanSekarang() ? hariIniStr() : `${bulan}-01`, selesai: "", lokasi: "", deskripsi: "" })
  }

  const simpan = async () => {
    setSaving(true)
    setErrors({})
    try {
      const body = { judul: form.judul, jenis: form.jenis, mulai: form.mulai, selesai: form.selesai, lokasi: form.lokasi, deskripsi: form.deskripsi }
      await (form.id ? updateKegiatan(form.id, body) : addKegiatan(body))
      toast.success(form.id ? "Kegiatan diperbarui" : "Kegiatan ditambahkan")
      setForm(null)
      setReload((n) => n + 1)
    } catch (err) {
      setErrors(fieldErrors(err))
      toast.error(err.message)
    } finally {
      setSaving(false)
    }
  }

  const hapusItem = async () => {
    setBusy(true)
    try {
      await deleteKegiatan(hapus.id)
      toast.success("Kegiatan dihapus")
      setHapus(null)
      setReload((n) => n + 1)
    } catch (err) { toast.error(err.message) } finally { setBusy(false) }
  }

  return (
    <>
      <PageHeader title="Kalender Kegiatan" subtitle="Tampil di halaman Kalender untuk pengunjung"
        actions={<Button size="sm" icon={HiOutlinePlus} onClick={() => buka(null)}>Tambah Kegiatan</Button>} />

      <div className="mb-4 flex items-center justify-between gap-2">
        <Button variant="secondary" size="sm" icon={HiOutlineChevronLeft} onClick={() => setBulan(geserBulan(bulan, -1))} aria-label="Bulan sebelumnya" />
        <h2 className="text-lg font-bold capitalize text-slate-900">{namaBulan(bulan)}</h2>
        <Button variant="secondary" size="sm" icon={HiOutlineChevronRight} onClick={() => setBulan(geserBulan(bulan, 1))} aria-label="Bulan berikutnya" />
      </div>

      {error ? <Card><ErrorState error={error} onRetry={() => setReload((n) => n + 1)} /></Card> : loading ? (
        <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-20 rounded-2xl" />)}</div>
      ) : !data?.length ? (
        <Card><EmptyState icon={HiOutlineCalendar} title="Belum ada kegiatan bulan ini" action={<Button size="sm" onClick={() => buka(null)}>Tambah kegiatan</Button>} /></Card>
      ) : (
        <ul className="space-y-3">
          {data.map((e) => (
            <li key={e.id}>
              <Card className="p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold text-slate-900">{e.judul}</h3>
                      <Badge color={JENIS[e.jenis]?.color}>{JENIS[e.jenis]?.label || e.jenis}</Badge>
                    </div>
                    <p className="mt-1 text-sm text-slate-600">{rentangTanggal(e)}{e.lokasi ? ` · ${e.lokasi}` : ""}</p>
                    {e.deskripsi && <p className="mt-1 line-clamp-2 text-sm text-slate-500">{e.deskripsi}</p>}
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <Button size="sm" variant="soft" icon={HiOutlinePencil} onClick={() => buka(e)}>Edit</Button>
                    <Button size="sm" variant="danger" icon={HiOutlineTrash} onClick={() => setHapus(e)}>Hapus</Button>
                  </div>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}

      <Modal open={!!form} onClose={() => !saving && setForm(null)} title={form?.id ? "Ubah Kegiatan" : "Tambah Kegiatan"}
        footer={<><Button variant="secondary" onClick={() => setForm(null)} disabled={saving}>Batal</Button><Button onClick={simpan} loading={saving}>Simpan</Button></>}>
        {form && (
          <div className="space-y-4">
            <Input label="Judul" required value={form.judul} onChange={set("judul")} error={errors.judul} maxLength={150} />
            <Select label="Jenis" value={form.jenis} onChange={set("jenis")} error={errors.jenis}>
              {Object.entries(JENIS).map(([k, j]) => <option key={k} value={k}>{j.label}</option>)}
            </Select>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="Tanggal mulai" type="date" required value={form.mulai} onChange={set("mulai")} error={errors.mulai} />
              <Input label="Tanggal selesai (opsional)" type="date" value={form.selesai} min={form.mulai} onChange={set("selesai")} error={errors.selesai} />
            </div>
            <Input label="Lokasi (opsional)" value={form.lokasi} onChange={set("lokasi")} error={errors.lokasi} maxLength={100} />
            <Textarea label="Keterangan (opsional)" rows={3} value={form.deskripsi} onChange={set("deskripsi")} error={errors.deskripsi} maxLength={1000} />
          </div>
        )}
      </Modal>

      <ConfirmDialog open={!!hapus} onClose={() => setHapus(null)} onConfirm={hapusItem} loading={busy}
        title="Hapus kegiatan?" message={<>Kegiatan <b>{hapus?.judul}</b> akan dihapus permanen.</>} />
    </>
  )
}
