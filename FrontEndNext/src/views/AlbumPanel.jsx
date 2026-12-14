"use client"

import { useRef, useState } from "react"
import { HiOutlinePencil, HiOutlinePhotograph, HiOutlinePlus, HiOutlineStar, HiOutlineTrash, HiOutlineUpload } from "react-icons/hi"
import { addAlbum, deleteAlbum, deleteFotoAlbum, getAlbum, getAlbumById, setSampulAlbum, updateAlbum, uploadFotoAlbum } from "../lib/api"
import { useQuery } from "../lib/hooks"
import { fieldErrors, tanggal } from "../lib/format"
import { Badge, Button, Card, ConfirmDialog, EmptyState, ErrorState, Input, Modal, PageHeader, Skeleton, Textarea, useToast } from "../components/ui"

export default function AlbumPanel() {
  const toast = useToast()
  const album = useQuery("/album", getAlbum)
  const [form, setForm] = useState(null)
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const [hapus, setHapus] = useState(null)
  const [busy, setBusy] = useState(false)
  const [kelola, setKelola] = useState(null) // detail album (dengan foto)
  const [memuat, setMemuat] = useState(false)
  const [unggah, setUnggah] = useState(false)
  const fileRef = useRef(null)

  const buka = (a) => { setErrors({}); setForm(a ? { id: a.id, judul: a.judul, deskripsi: a.deskripsi || "", tanggal: a.tanggal ? String(a.tanggal).slice(0, 10) : "" } : { judul: "", deskripsi: "", tanggal: new Date().toLocaleDateString("en-CA") }) }
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  const simpan = async () => {
    setSaving(true)
    setErrors({})
    try {
      const body = { judul: form.judul, deskripsi: form.deskripsi, tanggal: form.tanggal }
      if (form.id) await updateAlbum(form.id, body)
      else { const res = await addAlbum(body); toast.success("Album dibuat — sekarang unggah fotonya"); setForm(null); album.refetch(); return bukaKelola(res.data.id) }
      toast.success("Album diperbarui")
      setForm(null)
      album.refetch()
    } catch (err) {
      setErrors(fieldErrors(err))
      toast.error(err.message)
    } finally { setSaving(false) }
  }

  const bukaKelola = async (id) => {
    setMemuat(true)
    setKelola({ id, judul: "", foto: [] })
    try { setKelola(await getAlbumById(id)) } catch (err) { toast.error(err.message); setKelola(null) } finally { setMemuat(false) }
  }

  const muatUlang = async () => { if (kelola) setKelola(await getAlbumById(kelola.id)); album.refetch() }

  const unggahFoto = async (e) => {
    const files = [...(e.target.files || [])]
    e.target.value = ""
    if (!files.length) return
    if (files.length > 12) return toast.error("Maksimal 12 foto per unggahan.")
    const fd = new FormData()
    files.forEach((f) => fd.append("foto", f))
    setUnggah(true)
    try {
      const res = await uploadFotoAlbum(kelola.id, fd)
      toast.success(`${res.diunggah} foto diunggah${res.gagal?.length ? `, ${res.gagal.length} gagal` : ""}`)
      await muatUlang()
    } catch (err) { toast.error(err.message) } finally { setUnggah(false) }
  }

  const hapusFoto = async (f) => {
    try { await deleteFotoAlbum(f.id); await muatUlang() } catch (err) { toast.error(err.message) }
  }
  const jadikanSampul = async (f) => {
    try { await setSampulAlbum(kelola.id, f.id); toast.success("Sampul diperbarui"); await muatUlang() } catch (err) { toast.error(err.message) }
  }

  const hapusAlbum = async () => {
    setBusy(true)
    try {
      await deleteAlbum(hapus.id)
      album.setData((d) => d.filter((x) => x.id !== hapus.id))
      toast.success("Album dihapus")
      setHapus(null)
    } catch (err) { toast.error(err.message) } finally { setBusy(false) }
  }

  return (
    <>
      <PageHeader title="Album Galeri" subtitle="Kelompokkan foto kegiatan ke dalam album — tampil di halaman Galeri"
        actions={<Button size="sm" icon={HiOutlinePlus} onClick={() => buka(null)}>Buat Album</Button>} />

      {album.error && !album.data ? <ErrorState error={album.error} onRetry={album.refetch} /> : album.loading && !album.data ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-60 rounded-2xl" />)}</div>
      ) : !album.data?.length ? (
        <Card><EmptyState icon={HiOutlinePhotograph} title="Belum ada album" action={<Button size="sm" onClick={() => buka(null)}>Buat album</Button>} /></Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {album.data.map((a) => (
            <Card key={a.id} className="overflow-hidden">
              <div className="aspect-[16/10] bg-slate-100">
                {a.sampul_url ? <img src={a.sampul_url} alt="" loading="lazy" className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center text-slate-300"><HiOutlinePhotograph className="h-10 w-10" /></div>}
              </div>
              <div className="space-y-3 p-4">
                <div>
                  <h2 className="line-clamp-1 font-bold text-slate-900">{a.judul}</h2>
                  <p className="text-xs text-slate-500">{a.jumlah_foto} foto{a.tanggal ? ` · ${tanggal(a.tanggal)}` : ""}</p>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" className="flex-1" icon={HiOutlineUpload} onClick={() => bukaKelola(a.id)}>Foto</Button>
                  <Button size="sm" variant="soft" icon={HiOutlinePencil} aria-label="Ubah album" onClick={() => buka(a)} />
                  <Button size="sm" variant="danger" icon={HiOutlineTrash} aria-label="Hapus album" onClick={() => setHapus(a)} />
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal open={!!form} onClose={() => setForm(null)} title={form?.id ? "Ubah Album" : "Buat Album"} size="sm"
        footer={<><Button variant="secondary" onClick={() => setForm(null)}>Batal</Button><Button onClick={simpan} loading={saving}>{form?.id ? "Simpan" : "Buat & unggah foto"}</Button></>}>
        {form && (
          <div className="space-y-4">
            <Input label="Judul album" required value={form.judul} onChange={set("judul")} error={errors.judul} />
            <Input label="Tanggal" type="date" value={form.tanggal} onChange={set("tanggal")} error={errors.tanggal} />
            <Textarea label="Deskripsi (opsional)" rows={3} value={form.deskripsi} onChange={set("deskripsi")} error={errors.deskripsi} />
          </div>
        )}
      </Modal>

      <Modal open={!!kelola} onClose={() => setKelola(null)} title={kelola?.judul ? `Foto — ${kelola.judul}` : "Foto album"} size="lg"
        footer={<>
          <Button variant="secondary" onClick={() => setKelola(null)}>Tutup</Button>
          <Button icon={HiOutlineUpload} loading={unggah} onClick={() => fileRef.current?.click()}>Unggah foto</Button>
        </>}>
        <input ref={fileRef} type="file" accept="image/*" multiple className="hidden" onChange={unggahFoto} />
        {memuat && !kelola?.foto?.length ? <Skeleton className="h-40" /> : !kelola?.foto?.length ? (
          <EmptyState icon={HiOutlinePhotograph} title="Album masih kosong" text="Tekan “Unggah foto” — bisa memilih hingga 12 foto sekaligus." />
        ) : (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {kelola.foto.map((f) => (
              <li key={f.id} className="relative overflow-hidden rounded-xl bg-slate-100">
                <img src={f.url} alt="" loading="lazy" className="aspect-square w-full object-cover" />
                {f.sampul && <Badge color="amber" className="absolute left-2 top-2">Sampul</Badge>}
                <div className="absolute inset-x-0 bottom-0 flex justify-end gap-1 bg-gradient-to-t from-slate-900/70 to-transparent p-2">
                  {!f.sampul && <button onClick={() => jadikanSampul(f)} aria-label="Jadikan sampul" className="rounded-lg bg-white/90 p-1.5 text-amber-600 hover:bg-white"><HiOutlineStar className="h-4 w-4" /></button>}
                  <button onClick={() => hapusFoto(f)} aria-label="Hapus foto" className="rounded-lg bg-white/90 p-1.5 text-red-600 hover:bg-white"><HiOutlineTrash className="h-4 w-4" /></button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Modal>

      <ConfirmDialog open={!!hapus} onClose={() => setHapus(null)} onConfirm={hapusAlbum} loading={busy}
        title="Hapus album?" message={<>Album <b>{hapus?.judul}</b> beserta {hapus?.jumlah_foto} fotonya akan dihapus permanen.</>} />
    </>
  )
}
