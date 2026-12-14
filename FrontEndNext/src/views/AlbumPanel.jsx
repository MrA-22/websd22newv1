"use client"

import { useEffect, useMemo, useState } from "react"
import { HiOutlinePencil, HiOutlinePhotograph, HiOutlinePlus, HiOutlineTrash, HiOutlineX } from "react-icons/hi"
import { addFotoAlbum, deleteAlbum, deleteAlbumFoto, getAlbum, getAlbumList, saveAlbum } from "../lib/api"
import { useQuery } from "../lib/hooks"
import { fieldErrors, tanggal } from "../lib/format"
import { hariIniStr } from "../lib/kegiatan"
import { Button, Card, ConfirmDialog, EmptyState, ErrorState, Input, Modal, PageHeader, Skeleton, Textarea, useToast } from "../components/ui"

const MAKS_MB = 10
const PER_BATCH = 3

function Thumb({ file, onRemove }) {
  const url = useMemo(() => URL.createObjectURL(file), [file])
  useEffect(() => () => URL.revokeObjectURL(url), [url])
  return (
    <div className="relative aspect-square overflow-hidden rounded-xl bg-slate-100">
      <img src={url} alt={file.name} className="h-full w-full object-cover" />
      <button type="button" onClick={onRemove} aria-label={`Batalkan ${file.name}`}
        className="absolute right-1 top-1 rounded-full bg-slate-900/70 p-1 text-white hover:bg-slate-900"><HiOutlineX className="h-4 w-4" /></button>
    </div>
  )
}

export default function AlbumPanel() {
  const toast = useToast()
  const { data, loading, error, refetch } = useQuery("/album", getAlbumList)
  const [form, setForm] = useState(null) // { id?, judul, deskripsi, tanggal, fotos: [] }
  const [files, setFiles] = useState([])
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const [progress, setProgress] = useState("")
  const [hapus, setHapus] = useState(null)
  const [hapusFoto, setHapusFoto] = useState(null)
  const [busy, setBusy] = useState(false)

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  const buka = async (a) => {
    setErrors({})
    setFiles([])
    if (!a) {
      setForm({ judul: "", deskripsi: "", tanggal: hariIniStr(), fotos: [] })
      return
    }
    setForm({ id: a.id, judul: a.judul, deskripsi: a.deskripsi || "", tanggal: a.tanggal, fotos: [], memuat: true })
    try {
      const d = await getAlbum(a.id)
      setForm((f) => (f && f.id === a.id ? { ...f, fotos: d.foto || [], memuat: false } : f))
    } catch (err) {
      toast.error(err.message)
      setForm((f) => (f ? { ...f, memuat: false } : f))
    }
  }

  const pilihFile = (e) => {
    const baru = []
    for (const f of Array.from(e.target.files || [])) {
      if (!f.type.startsWith("image/")) { toast.error(`${f.name}: bukan gambar`); continue }
      if (f.size > MAKS_MB * 1024 * 1024) { toast.error(`${f.name}: maksimal ${MAKS_MB} MB`); continue }
      baru.push(f)
    }
    setFiles((fs) => [...fs, ...baru].slice(0, 60))
    e.target.value = ""
  }

  const simpan = async () => {
    setSaving(true)
    setErrors({})
    let id = form.id
    try {
      const meta = new FormData()
      meta.append("judul", form.judul)
      meta.append("deskripsi", form.deskripsi)
      meta.append("tanggal", form.tanggal)
      if (id) {
        await saveAlbum(id, meta)
      } else {
        const res = await saveAlbum(null, meta)
        id = res.data.id
        setForm((f) => ({ ...f, id })) // bila unggah foto gagal di tengah, simpan ulang akan melanjutkan album yang sama
      }

      const total = files.length
      let selesai = 0
      for (let i = 0; i < files.length; i += PER_BATCH) {
        const batch = files.slice(i, i + PER_BATCH)
        setProgress(`Mengunggah foto ${selesai + 1}–${selesai + batch.length} dari ${total}...`)
        const fd = new FormData()
        batch.forEach((f) => fd.append("foto", f))
        await addFotoAlbum(id, fd)
        selesai += batch.length
        setFiles((fs) => fs.slice(batch.length))
      }
      toast.success(form.id ? "Album diperbarui" : "Album dibuat")
      setForm(null)
      setFiles([])
      refetch()
    } catch (err) {
      setErrors(fieldErrors(err))
      toast.error(err.message)
      if (id) refetch()
    } finally {
      setSaving(false)
      setProgress("")
    }
  }

  const hapusAlbum = async () => {
    setBusy(true)
    try {
      await deleteAlbum(hapus.id)
      toast.success("Album dihapus")
      setHapus(null)
      refetch()
    } catch (err) { toast.error(err.message) } finally { setBusy(false) }
  }

  const hapusSatuFoto = async () => {
    setBusy(true)
    try {
      await deleteAlbumFoto(hapusFoto.id)
      setForm((f) => ({ ...f, fotos: f.fotos.filter((x) => x.id !== hapusFoto.id) }))
      toast.success("Foto dihapus")
      setHapusFoto(null)
      refetch()
    } catch (err) { toast.error(err.message) } finally { setBusy(false) }
  }

  return (
    <>
      <PageHeader title="Album Galeri" subtitle="Kelompokkan foto per kegiatan; tampil di halaman Galeri"
        actions={<Button size="sm" icon={HiOutlinePlus} onClick={() => buka(null)}>Buat Album</Button>} />

      {error && !data ? <Card><ErrorState error={error} onRetry={refetch} /></Card> : loading && !data ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-56 rounded-2xl" />)}</div>
      ) : !data?.length ? (
        <Card><EmptyState icon={HiOutlinePhotograph} title="Belum ada album" action={<Button size="sm" onClick={() => buka(null)}>Buat album</Button>} /></Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {data.map((a) => (
            <Card key={a.id} className="overflow-hidden">
              <div className="aspect-video bg-slate-100">
                {a.cover_url ? <img src={a.cover_url} alt="" loading="lazy" className="h-full w-full object-cover" /> : (
                  <div className="flex h-full items-center justify-center text-slate-300"><HiOutlinePhotograph className="h-10 w-10" /></div>
                )}
              </div>
              <div className="p-4">
                <h2 className="truncate font-semibold text-slate-900">{a.judul}</h2>
                <p className="text-xs text-slate-500">{tanggal(a.tanggal)} · {a.jumlah_foto} foto</p>
                <div className="mt-3 flex gap-2">
                  <Button size="sm" variant="soft" icon={HiOutlinePencil} onClick={() => buka(a)}>Kelola</Button>
                  <Button size="sm" variant="danger" icon={HiOutlineTrash} onClick={() => setHapus(a)}>Hapus</Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal open={!!form} onClose={() => !saving && setForm(null)} title={form?.id ? "Kelola Album" : "Buat Album"} size="lg"
        footer={<><Button variant="secondary" onClick={() => setForm(null)} disabled={saving}>Batal</Button><Button onClick={simpan} loading={saving}>{progress || "Simpan"}</Button></>}>
        {form && (
          <div className="space-y-4">
            <Input label="Judul album" required value={form.judul} onChange={set("judul")} error={errors.judul} maxLength={150} />
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="Tanggal kegiatan" type="date" value={form.tanggal} onChange={set("tanggal")} error={errors.tanggal} />
            </div>
            <Textarea label="Deskripsi (opsional)" rows={3} value={form.deskripsi} onChange={set("deskripsi")} error={errors.deskripsi} maxLength={1000} />

            {form.id && (
              <div>
                <p className="mb-2 text-sm font-medium text-slate-700">Foto di album ({form.fotos.length})</p>
                {form.memuat ? <Skeleton className="h-24 rounded-xl" /> : form.fotos.length === 0 ? (
                  <p className="text-sm text-slate-400">Belum ada foto.</p>
                ) : (
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                    {form.fotos.map((f) => (
                      <div key={f.id} className="relative aspect-square overflow-hidden rounded-xl bg-slate-100">
                        <img src={f.url} alt="" loading="lazy" className="h-full w-full object-cover" />
                        <button type="button" onClick={() => setHapusFoto(f)} aria-label="Hapus foto"
                          className="absolute right-1 top-1 rounded-full bg-red-600 p-1 text-white hover:bg-red-700"><HiOutlineTrash className="h-4 w-4" /></button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700" htmlFor="foto-album">Tambah foto</label>
              <input id="foto-album" type="file" accept="image/*" multiple onChange={pilihFile} disabled={saving}
                className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-blue-50 file:px-4 file:py-2 file:font-semibold file:text-blue-700 hover:file:bg-blue-100" />
              <p className="mt-1 text-xs text-slate-400">Bisa pilih banyak sekaligus. Maks. {MAKS_MB} MB per foto; dikompres otomatis dan diunggah bertahap.</p>
              {errors.foto && <p role="alert" className="mt-1 text-xs text-red-600">{errors.foto}</p>}
              {files.length > 0 && (
                <div className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-6">
                  {files.map((f, i) => <Thumb key={`${f.name}-${f.size}-${i}`} file={f} onRemove={() => !saving && setFiles((fs) => fs.filter((_, j) => j !== i))} />)}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog open={!!hapus} onClose={() => setHapus(null)} onConfirm={hapusAlbum} loading={busy}
        title="Hapus album?" message={<>Album <b>{hapus?.judul}</b> beserta {hapus?.jumlah_foto} fotonya akan dihapus permanen.</>} />
      <ConfirmDialog open={!!hapusFoto} onClose={() => setHapusFoto(null)} onConfirm={hapusSatuFoto} loading={busy}
        title="Hapus foto ini?" message="Foto akan dihapus permanen dari album." />
    </>
  )
}
