"use client"

import { useState } from "react"
import { HiOutlinePencil, HiOutlinePlus, HiOutlineSpeakerphone, HiOutlineTrash } from "react-icons/hi"
import { addPengumuman, deletePengumuman, getPengumumanSemua, getWaStatus, updatePengumuman } from "../lib/api"
import { useQuery } from "../lib/hooks"
import { fieldErrors, tanggal } from "../lib/format"
import { Badge, Button, Card, ConfirmDialog, EmptyState, ErrorState, Input, Modal, PageHeader, Select, Skeleton, Textarea, useToast } from "../components/ui"

const KOSONG = { judul: "", isi: "", target: "semua", penting: false, berlaku_sampai: "", kirim_wa: false }
const TARGET = { semua: ["blue", "Semua"], guru: ["indigo", "Guru"], orangtua: ["green", "Orang tua"] }

export default function PengumumanPanel() {
  const toast = useToast()
  const { data, loading, error, refetch, setData } = useQuery("/pengumuman/semua", getPengumumanSemua)
  const wa = useQuery("/wa/status", getWaStatus)
  const waOtomatis = !!(wa.data?.tersedia && wa.data?.otomatis)
  const [form, setForm] = useState(null) // { id?, ...field }
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const [hapus, setHapus] = useState(null)
  const [busy, setBusy] = useState(false)

  const buka = (p) => {
    setErrors({})
    setForm(p ? { id: p.id, judul: p.judul, isi: p.isi, target: p.target, penting: p.penting, berlaku_sampai: p.berlaku_sampai ? String(p.berlaku_sampai).slice(0, 10) : "" } : { ...KOSONG })
  }
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }))

  const simpan = async () => {
    setSaving(true)
    setErrors({})
    try {
      const kirimWa = !form.id && waOtomatis && form.kirim_wa && form.target !== "guru"
      const body = { judul: form.judul, isi: form.isi, target: form.target, penting: form.penting, berlaku_sampai: form.berlaku_sampai, kirim_wa: kirimWa }
      const res = await (form.id ? updatePengumuman(form.id, body) : addPengumuman(body))
      if (!form.id && res?.wa) {
        if (res.wa.antrean > 0) toast.success(`Pengumuman diterbitkan. Sedang dikirim bertahap ke ${res.wa.antrean} nomor orang tua lewat WhatsApp.`)
        else toast.info(`Pengumuman diterbitkan, tetapi WhatsApp tidak dikirim: ${res.wa.keterangan || "alasan tidak diketahui"}`)
      } else {
        toast.success(form.id ? "Pengumuman diperbarui" : "Pengumuman diterbitkan")
      }
      setForm(null)
      refetch()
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
      await deletePengumuman(hapus.id)
      setData((d) => d.filter((x) => x.id !== hapus.id))
      toast.success("Pengumuman dihapus")
      setHapus(null)
    } catch (err) { toast.error(err.message) } finally { setBusy(false) }
  }

  const kedaluwarsa = (p) => p.berlaku_sampai && String(p.berlaku_sampai).slice(0, 10) < new Date().toLocaleDateString("en-CA")

  return (
    <>
      <PageHeader title="Pengumuman" subtitle="Tampil di beranda, dashboard guru, dan portal orang tua sesuai target"
        actions={<Button size="sm" icon={HiOutlinePlus} onClick={() => buka(null)}>Buat Pengumuman</Button>} />

      {error && !data ? <Card><ErrorState error={error} onRetry={refetch} /></Card> : loading && !data ? (
        <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-24 rounded-2xl" />)}</div>
      ) : !data?.length ? (
        <Card><EmptyState icon={HiOutlineSpeakerphone} title="Belum ada pengumuman" action={<Button size="sm" onClick={() => buka(null)}>Buat pengumuman</Button>} /></Card>
      ) : (
        <ul className="space-y-3">
          {data.map((p) => (
            <li key={p.id}>
              <Card className={`p-4 ${kedaluwarsa(p) ? "opacity-60" : ""}`}>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-semibold text-slate-900">{p.judul}</h2>
                      <Badge color={TARGET[p.target]?.[0]}>{TARGET[p.target]?.[1] || p.target}</Badge>
                      {p.penting && <Badge color="amber">Penting</Badge>}
                      {kedaluwarsa(p) && <Badge color="slate">Kedaluwarsa</Badge>}
                    </div>
                    <p className="mt-1 line-clamp-3 whitespace-pre-line text-sm text-slate-600">{p.isi}</p>
                    <p className="mt-2 text-xs text-slate-400">{tanggal(p.dibuat)} · {p.dibuat_oleh || "-"}{p.berlaku_sampai ? ` · s.d. ${tanggal(p.berlaku_sampai)}` : ""}</p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <Button size="sm" variant="soft" icon={HiOutlinePencil} onClick={() => buka(p)}>Edit</Button>
                    <Button size="sm" variant="danger" icon={HiOutlineTrash} onClick={() => setHapus(p)}>Hapus</Button>
                  </div>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}

      <Modal open={!!form} onClose={() => setForm(null)} title={form?.id ? "Ubah Pengumuman" : "Buat Pengumuman"}
        footer={<><Button variant="secondary" onClick={() => setForm(null)}>Batal</Button><Button onClick={simpan} loading={saving}>{form?.id ? "Simpan" : "Terbitkan"}</Button></>}>
        {form && (
          <div className="space-y-4">
            <Input label="Judul" required value={form.judul} onChange={set("judul")} error={errors.judul} maxLength={200} />
            <Textarea label="Isi pengumuman" required rows={6} value={form.isi} onChange={set("isi")} error={errors.isi} />
            <div className="grid gap-4 sm:grid-cols-2">
              <Select label="Ditujukan untuk" value={form.target} onChange={set("target")} error={errors.target}>
                <option value="semua">Semua (termasuk pengunjung beranda)</option>
                <option value="guru">Guru saja</option>
                <option value="orangtua">Orang tua saja</option>
              </Select>
              <Input label="Berlaku sampai (opsional)" type="date" value={form.berlaku_sampai} onChange={set("berlaku_sampai")} error={errors.berlaku_sampai} />
            </div>
            <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
              <input type="checkbox" checked={form.penting} onChange={set("penting")} className="h-4 w-4 rounded border-slate-300 text-blue-600" />
              Tandai sebagai penting (ditampilkan paling atas)
            </label>
            {!form.id && waOtomatis && form.target !== "guru" && (
              <label className="flex items-start gap-2 rounded-xl bg-emerald-50 p-3 text-sm text-slate-700">
                <input type="checkbox" checked={form.kirim_wa} onChange={set("kirim_wa")} className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600" />
                <span>
                  Kirim juga lewat WhatsApp ke orang tua
                  <span className="block text-xs text-slate-500">Dikirim bertahap ke semua nomor orang tua yang valid dan tidak dapat dibatalkan. Hanya berlaku saat pengumuman dibuat, bukan saat diubah.</span>
                </span>
              </label>
            )}
          </div>
        )}
      </Modal>

      <ConfirmDialog open={!!hapus} onClose={() => setHapus(null)} onConfirm={hapusItem} loading={busy}
        title="Hapus pengumuman?" message={<>Pengumuman <b>{hapus?.judul}</b> akan dihapus permanen.</>} />
    </>
  )
}
