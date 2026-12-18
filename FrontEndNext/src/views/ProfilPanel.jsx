"use client"

import { useEffect, useState } from "react"
import clsx from "clsx"
import { HiOutlinePencil, HiOutlinePlus, HiOutlineTrash } from "react-icons/hi"
import { addFasilitas, addPrestasi, deleteFasilitas, deletePrestasi, getProfil, simpanProfilTeks, updateFasilitas, updatePrestasi } from "../lib/api"
import { useQuery } from "../lib/hooks"
import { fieldErrors } from "../lib/format"
import { Badge, Button, Card, ConfirmDialog, EmptyState, ErrorState, FileDrop, Input, Modal, PageHeader, Select, Skeleton, Textarea, useToast } from "../components/ui"

const TINGKAT = ["Sekolah", "Kecamatan", "Kabupaten/Kota", "Provinsi", "Nasional", "Internasional"]
const TABS = [["teks", "Sambutan, Visi & Misi"], ["prestasi", "Prestasi"], ["fasilitas", "Fasilitas"]]

function TabTeks({ data, refetch }) {
  const toast = useToast()
  const [f, setF] = useState({ sambutan: "", visi: "", misi: "", sejarah: "" })
  const [terisi, setTerisi] = useState(false)
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (data && !terisi) {
      setF({
        sambutan: data.sambutan || "",
        visi: data.visi || "",
        misi: data.misi || "",
        sejarah: data.sejarah || "",
      })
      setTerisi(true)
    }
  }, [data, terisi])

  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))
  const simpan = async () => {
    setSaving(true)
    setErrors({})
    try {
      await simpanProfilTeks(f)
      toast.success("Profil disimpan")
      refetch()
    } catch (err) {
      setErrors(fieldErrors(err))
      toast.error(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card className="space-y-4 p-5">
      <Textarea label="Sambutan Kepala Sekolah" rows={5} value={f.sambutan} onChange={set("sambutan")} error={errors.sambutan} maxLength={5000}
        hint="Tampil di halaman Beranda bersama foto Kepala Sekolah." placeholder="Assalamu'alaikum warahmatullahi wabarakatuh..." />
      <Textarea label="Visi" rows={3} value={f.visi} onChange={set("visi")} error={errors.visi} maxLength={1000} />
      <Textarea label="Misi" rows={6} value={f.misi} onChange={set("misi")} error={errors.misi} maxLength={3000}
        hint="Satu poin per baris. Penomoran dibuat otomatis di halaman profil." />
      <Textarea label="Sejarah singkat" rows={6} value={f.sejarah} onChange={set("sejarah")} error={errors.sejarah} maxLength={5000} />
      <Button onClick={simpan} loading={saving}>Simpan</Button>
    </Card>
  )
}

function TabPrestasi({ data, refetch }) {
  const toast = useToast()
  const [form, setForm] = useState(null)
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const [hapus, setHapus] = useState(null)
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  const buka = (p) => {
    setErrors({})
    setForm(p
      ? { id: p.id, judul: p.judul, tingkat: p.tingkat, tahun: String(p.tahun), peraih: p.peraih || "", deskripsi: p.deskripsi || "" }
      : { judul: "", tingkat: "Sekolah", tahun: String(new Date().getFullYear()), peraih: "", deskripsi: "" })
  }
  const simpan = async () => {
    setSaving(true)
    setErrors({})
    try {
      const body = { judul: form.judul, tingkat: form.tingkat, tahun: Number(form.tahun), peraih: form.peraih, deskripsi: form.deskripsi }
      await (form.id ? updatePrestasi(form.id, body) : addPrestasi(body))
      toast.success("Prestasi disimpan")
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
      await deletePrestasi(hapus.id)
      toast.success("Prestasi dihapus")
      setHapus(null)
      refetch()
    } catch (err) { toast.error(err.message) } finally { setBusy(false) }
  }

  const list = data?.prestasi || []
  return (
    <>
      <div className="mb-3 flex justify-end"><Button size="sm" icon={HiOutlinePlus} onClick={() => buka(null)}>Tambah Prestasi</Button></div>
      {list.length === 0 ? <Card><EmptyState title="Belum ada prestasi" /></Card> : (
        <ul className="space-y-3">
          {list.map((p) => (
            <li key={p.id}>
              <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-slate-900">{p.judul}</span>
                    <Badge color="blue">{p.tingkat}</Badge>
                    <span className="text-xs text-slate-400">{p.tahun}</span>
                  </div>
                  {p.peraih && <p className="text-sm text-slate-600">{p.peraih}</p>}
                </div>
                <div className="flex shrink-0 gap-2">
                  <Button size="sm" variant="soft" icon={HiOutlinePencil} onClick={() => buka(p)}>Edit</Button>
                  <Button size="sm" variant="danger" icon={HiOutlineTrash} onClick={() => setHapus(p)}>Hapus</Button>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}

      <Modal open={!!form} onClose={() => !saving && setForm(null)} title={form?.id ? "Ubah Prestasi" : "Tambah Prestasi"}
        footer={<><Button variant="secondary" onClick={() => setForm(null)} disabled={saving}>Batal</Button><Button onClick={simpan} loading={saving}>Simpan</Button></>}>
        {form && (
          <div className="space-y-4">
            <Input label="Nama prestasi" required value={form.judul} onChange={set("judul")} error={errors.judul} maxLength={200} placeholder="Juara 1 Lomba Cerdas Cermat" />
            <div className="grid gap-4 sm:grid-cols-2">
              <Select label="Tingkat" value={form.tingkat} onChange={set("tingkat")} error={errors.tingkat}>
                {TINGKAT.map((t) => <option key={t} value={t}>{t}</option>)}
              </Select>
              <Input label="Tahun" type="number" required value={form.tahun} onChange={set("tahun")} error={errors.tahun} min={1980} />
            </div>
            <Input label="Peraih (opsional)" value={form.peraih} onChange={set("peraih")} error={errors.peraih} maxLength={150} placeholder="Nama siswa / tim" />
            <Textarea label="Keterangan (opsional)" rows={3} value={form.deskripsi} onChange={set("deskripsi")} error={errors.deskripsi} maxLength={1000} />
          </div>
        )}
      </Modal>
      <ConfirmDialog open={!!hapus} onClose={() => setHapus(null)} onConfirm={hapusItem} loading={busy}
        title="Hapus prestasi?" message={<><b>{hapus?.judul}</b> akan dihapus permanen.</>} />
    </>
  )
}

function TabFasilitas({ data, refetch }) {
  const toast = useToast()
  const [form, setForm] = useState(null)
  const [foto, setFoto] = useState(null)
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const [hapus, setHapus] = useState(null)
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  const buka = (x) => {
    setErrors({})
    setFoto(null)
    setForm(x ? { id: x.id, nama: x.nama, deskripsi: x.deskripsi || "", fotoUrl: x.foto_url } : { nama: "", deskripsi: "", fotoUrl: "" })
  }
  const simpan = async () => {
    setSaving(true)
    setErrors({})
    try {
      const fd = new FormData()
      fd.append("nama", form.nama)
      fd.append("deskripsi", form.deskripsi)
      if (foto) fd.append("foto", foto)
      await (form.id ? updateFasilitas(form.id, fd) : addFasilitas(fd))
      toast.success("Fasilitas disimpan")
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
      await deleteFasilitas(hapus.id)
      toast.success("Fasilitas dihapus")
      setHapus(null)
      refetch()
    } catch (err) { toast.error(err.message) } finally { setBusy(false) }
  }

  const list = data?.fasilitas || []
  return (
    <>
      <div className="mb-3 flex justify-end"><Button size="sm" icon={HiOutlinePlus} onClick={() => buka(null)}>Tambah Fasilitas</Button></div>
      {list.length === 0 ? <Card><EmptyState title="Belum ada fasilitas" /></Card> : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((x) => (
            <Card key={x.id} className="overflow-hidden">
              {x.foto_url && <img src={x.foto_url} alt="" loading="lazy" className="aspect-video w-full object-cover" />}
              <div className="p-4">
                <p className="font-semibold text-slate-900">{x.nama}</p>
                {x.deskripsi && <p className="mt-0.5 line-clamp-2 text-sm text-slate-500">{x.deskripsi}</p>}
                <div className="mt-3 flex gap-2">
                  <Button size="sm" variant="soft" icon={HiOutlinePencil} onClick={() => buka(x)}>Edit</Button>
                  <Button size="sm" variant="danger" icon={HiOutlineTrash} onClick={() => setHapus(x)}>Hapus</Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal open={!!form} onClose={() => !saving && setForm(null)} title={form?.id ? "Ubah Fasilitas" : "Tambah Fasilitas"}
        footer={<><Button variant="secondary" onClick={() => setForm(null)} disabled={saving}>Batal</Button><Button onClick={simpan} loading={saving}>Simpan</Button></>}>
        {form && (
          <div className="space-y-4">
            <Input label="Nama fasilitas" required value={form.nama} onChange={set("nama")} error={errors.nama} maxLength={120} placeholder="Perpustakaan" />
            <Textarea label="Keterangan (opsional)" rows={3} value={form.deskripsi} onChange={set("deskripsi")} error={errors.deskripsi} maxLength={1000} />
            <FileDrop label="Foto (opsional)" file={foto} onChange={setFoto} currentUrl={form.fotoUrl} error={errors.foto} />
          </div>
        )}
      </Modal>
      <ConfirmDialog open={!!hapus} onClose={() => setHapus(null)} onConfirm={hapusItem} loading={busy}
        title="Hapus fasilitas?" message={<><b>{hapus?.nama}</b> akan dihapus permanen.</>} />
    </>
  )
}

export default function ProfilPanel() {
  const { data, loading, error, refetch } = useQuery("/profil", getProfil)
  const [tab, setTab] = useState("teks")

  return (
    <>
      <PageHeader title="Halaman Profil" subtitle="Isi sambutan kepala sekolah, visi, misi, sejarah, prestasi, dan fasilitas untuk pengunjung" />
      <div className="mb-4 flex flex-wrap gap-2" role="tablist" aria-label="Bagian profil">
        {TABS.map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            className={clsx("rounded-xl px-4 py-2 text-sm font-semibold transition", tab === k ? "bg-blue-600 text-white shadow-sm" : "bg-slate-100 text-slate-600 hover:bg-slate-200")}>
            {label}
          </button>
        ))}
      </div>

      {error && !data ? <Card><ErrorState error={error} onRetry={refetch} /></Card> : loading && !data ? (
        <Skeleton className="h-64 rounded-2xl" />
      ) : tab === "teks" ? <TabTeks data={data} refetch={refetch} />
        : tab === "prestasi" ? <TabPrestasi data={data} refetch={refetch} />
        : <TabFasilitas data={data} refetch={refetch} />}
    </>
  )
}
