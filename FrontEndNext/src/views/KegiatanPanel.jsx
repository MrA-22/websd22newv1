"use client"

import { useMemo, useState } from "react"
import { HiOutlineCalendar, HiOutlinePencil, HiOutlinePlus, HiOutlineTrash } from "react-icons/hi"
import { addKegiatan, deleteKegiatan, getKegiatanSemua, updateKegiatan } from "../lib/api"
import { useQuery } from "../lib/hooks"
import { fieldErrors, tanggal } from "../lib/format"
import { Badge, Button, ConfirmDialog, EmptyState, ErrorState, Input, Modal, PageHeader, ResponsiveTable, Select, Textarea, useToast } from "../components/ui"

const KOSONG = { judul: "", deskripsi: "", lokasi: "", kategori: "kegiatan", tanggal_mulai: "", tanggal_selesai: "" }
const KAT = { kegiatan: ["blue", "Kegiatan"], libur: ["red", "Libur"], ujian: ["amber", "Ujian"], rapat: ["indigo", "Rapat"] }

export default function KegiatanPanel() {
  const toast = useToast()
  const { data, loading, error, refetch, setData } = useQuery("/kegiatan?semua=1", getKegiatanSemua)
  const [form, setForm] = useState(null)
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const [hapus, setHapus] = useState(null)
  const [busy, setBusy] = useState(false)

  const rows = useMemo(() => [...(data || [])].sort((a, b) => (a.tanggal_mulai < b.tanggal_mulai ? 1 : -1)), [data])
  const buka = (k) => { setErrors({}); setForm(k ? { ...k, tanggal_selesai: k.tanggal_selesai || "", deskripsi: k.deskripsi || "", lokasi: k.lokasi || "" } : { ...KOSONG }) }
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))

  const simpan = async () => {
    setSaving(true)
    setErrors({})
    try {
      const body = { judul: form.judul, deskripsi: form.deskripsi, lokasi: form.lokasi, kategori: form.kategori, tanggal_mulai: form.tanggal_mulai, tanggal_selesai: form.tanggal_selesai }
      await (form.id ? updateKegiatan(form.id, body) : addKegiatan(body))
      toast.success(form.id ? "Kegiatan diperbarui" : "Kegiatan ditambahkan")
      setForm(null)
      refetch()
    } catch (err) {
      setErrors(fieldErrors(err))
      toast.error(err.message)
    } finally { setSaving(false) }
  }

  const hapusItem = async () => {
    setBusy(true)
    try {
      await deleteKegiatan(hapus.id)
      setData((d) => d.filter((x) => x.id !== hapus.id))
      toast.success("Kegiatan dihapus")
      setHapus(null)
    } catch (err) { toast.error(err.message) } finally { setBusy(false) }
  }

  const kolom = [
    { key: "judul", header: "Kegiatan", primary: true, render: (k) => <div><p className="font-semibold text-slate-900">{k.judul}</p>{k.lokasi && <p className="text-xs text-slate-500">{k.lokasi}</p>}</div> },
    { key: "kategori", header: "Kategori", render: (k) => <Badge color={KAT[k.kategori]?.[0]}>{KAT[k.kategori]?.[1] || k.kategori}</Badge> },
    { key: "tgl", header: "Tanggal", render: (k) => <span className="whitespace-nowrap">{tanggal(k.tanggal_mulai)}{k.tanggal_selesai ? ` – ${tanggal(k.tanggal_selesai)}` : ""}</span> },
    { key: "actions", header: "Aksi", align: "right", render: (k) => (
      <div className="flex w-full justify-end gap-2">
        <Button size="sm" variant="soft" icon={HiOutlinePencil} className="flex-1 md:flex-none" onClick={() => buka(k)}>Edit</Button>
        <Button size="sm" variant="danger" icon={HiOutlineTrash} className="flex-1 md:flex-none" onClick={() => setHapus(k)}>Hapus</Button>
      </div>
    ) },
  ]

  return (
    <>
      <PageHeader title="Kalender Kegiatan" subtitle="Agenda, ujian, rapat, dan libur — tampil di kalender publik dan beranda"
        actions={<Button size="sm" icon={HiOutlinePlus} onClick={() => buka(null)}>Tambah Kegiatan</Button>} />

      {error && !data ? <ErrorState error={error} onRetry={refetch} /> : (
        <ResponsiveTable columns={kolom} rows={rows} rowKey={(k) => k.id} loading={loading && !data}
          empty={<EmptyState icon={HiOutlineCalendar} title="Belum ada kegiatan" action={<Button size="sm" onClick={() => buka(null)}>Tambah kegiatan</Button>} />} />
      )}

      <Modal open={!!form} onClose={() => setForm(null)} title={form?.id ? "Ubah Kegiatan" : "Tambah Kegiatan"}
        footer={<><Button variant="secondary" onClick={() => setForm(null)}>Batal</Button><Button onClick={simpan} loading={saving}>Simpan</Button></>}>
        {form && (
          <div className="space-y-4">
            <Input label="Judul" required value={form.judul} onChange={set("judul")} error={errors.judul} />
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="Tanggal mulai" required type="date" value={form.tanggal_mulai} onChange={set("tanggal_mulai")} error={errors.tanggal_mulai} />
              <Input label="Tanggal selesai (opsional)" type="date" value={form.tanggal_selesai} onChange={set("tanggal_selesai")} error={errors.tanggal_selesai} />
              <Select label="Kategori" value={form.kategori} onChange={set("kategori")} error={errors.kategori}>
                {Object.entries(KAT).map(([k, v]) => <option key={k} value={k}>{v[1]}</option>)}
              </Select>
              <Input label="Lokasi (opsional)" value={form.lokasi} onChange={set("lokasi")} error={errors.lokasi} />
            </div>
            <Textarea label="Deskripsi (opsional)" rows={3} value={form.deskripsi} onChange={set("deskripsi")} error={errors.deskripsi} />
          </div>
        )}
      </Modal>

      <ConfirmDialog open={!!hapus} onClose={() => setHapus(null)} onConfirm={hapusItem} loading={busy}
        title="Hapus kegiatan?" message={<>Kegiatan <b>{hapus?.judul}</b> akan dihapus dari kalender.</>} />
    </>
  )
}
