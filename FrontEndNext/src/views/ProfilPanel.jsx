"use client"

import { useEffect, useState } from "react"
import clsx from "clsx"
import { HiOutlinePencil, HiOutlinePlus, HiOutlineTrash } from "react-icons/hi"
import { addFasilitas, addPrestasi, deleteFasilitas, deletePrestasi, getProfil, simpanProfilTeks, updateFasilitas, updatePrestasi } from "../lib/api"
import { useQuery } from "../lib/hooks"
import { fieldErrors } from "../lib/format"
import { Badge, Button, Card, ConfirmDialog, EmptyState, FileDrop, Input, Modal, PageHeader, Skeleton, Textarea, useToast } from "../components/ui"

export default function ProfilPanel() {
  const toast = useToast()
  const { data, loading, refetch } = useQuery("/profil", getProfil)
  const [tab, setTab] = useState("teks")

  // ---- teks
  const [teks, setTeks] = useState(null)
  const [savingTeks, setSavingTeks] = useState(false)
  useEffect(() => { if (data && !teks) setTeks({ visi: data.visi || "", misi: data.misi || "", sejarah: data.sejarah || "" }) }, [data]) // eslint-disable-line react-hooks/exhaustive-deps
  const simpanTeks = async () => {
    setSavingTeks(true)
    try { await simpanProfilTeks(teks); toast.success("Profil sekolah disimpan"); refetch() } catch (err) { toast.error(err.message) } finally { setSavingTeks(false) }
  }

  // ---- prestasi
  const [pf, setPf] = useState(null)
  const [pErr, setPErr] = useState({})
  // ---- fasilitas
  const [ff, setFf] = useState(null)
  const [fFoto, setFFoto] = useState(null)
  const [fErr, setFErr] = useState({})
  const [saving, setSaving] = useState(false)
  const [hapus, setHapus] = useState(null) // { jenis, item }
  const [busy, setBusy] = useState(false)

  const simpanPrestasi = async () => {
    setSaving(true); setPErr({})
    try {
      const body = { judul: pf.judul, tingkat: pf.tingkat, tahun: pf.tahun, peraih: pf.peraih, deskripsi: pf.deskripsi }
      await (pf.id ? updatePrestasi(pf.id, body) : addPrestasi(body))
      toast.success("Prestasi disimpan"); setPf(null); refetch()
    } catch (err) { setPErr(fieldErrors(err)); toast.error(err.message) } finally { setSaving(false) }
  }

  const simpanFasilitas = async () => {
    setSaving(true); setFErr({})
    try {
      const fd = new FormData()
      fd.append("nama", ff.nama)
      fd.append("deskripsi", ff.deskripsi || "")
      if (fFoto) fd.append("foto", fFoto)
      await (ff.id ? updateFasilitas(ff.id, fd) : addFasilitas(fd))
      toast.success("Fasilitas disimpan"); setFf(null); setFFoto(null); refetch()
    } catch (err) { setFErr(fieldErrors(err)); toast.error(err.message) } finally { setSaving(false) }
  }

  const hapusItem = async () => {
    setBusy(true)
    try {
      await (hapus.jenis === "prestasi" ? deletePrestasi(hapus.item.id) : deleteFasilitas(hapus.item.id))
      toast.success("Data dihapus"); setHapus(null); refetch()
    } catch (err) { toast.error(err.message) } finally { setBusy(false) }
  }

  return (
    <>
      <PageHeader title="Profil & Fasilitas" subtitle="Konten halaman Profil Sekolah di website publik" />

      <div className="mb-5 inline-flex rounded-xl bg-slate-100 p-1 text-sm font-semibold">
        {[["teks", "Visi, Misi & Sejarah"], ["prestasi", "Prestasi"], ["fasilitas", "Fasilitas"]].map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} className={clsx("rounded-lg px-4 py-2 transition", tab === k ? "bg-white text-blue-700 shadow-sm" : "text-slate-500")}>{l}</button>
        ))}
      </div>

      {loading && !data ? <Skeleton className="h-64 rounded-2xl" /> : tab === "teks" ? (
        <Card className="max-w-3xl space-y-4 p-5 sm:p-6">
          {teks && <>
            <Textarea label="Visi" rows={3} value={teks.visi} onChange={(e) => setTeks({ ...teks, visi: e.target.value })} />
            <Textarea label="Misi" rows={6} value={teks.misi} onChange={(e) => setTeks({ ...teks, misi: e.target.value })} hint="Satu poin per baris — otomatis ditampilkan sebagai daftar bernomor." />
            <Textarea label="Sejarah singkat" rows={8} value={teks.sejarah} onChange={(e) => setTeks({ ...teks, sejarah: e.target.value })} />
            <div className="flex justify-end"><Button onClick={simpanTeks} loading={savingTeks}>Simpan</Button></div>
          </>}
        </Card>
      ) : tab === "prestasi" ? (
        <>
          <div className="mb-3 flex justify-end"><Button size="sm" icon={HiOutlinePlus} onClick={() => { setPErr({}); setPf({ judul: "", tingkat: "", tahun: String(new Date().getFullYear()), peraih: "", deskripsi: "" }) }}>Tambah Prestasi</Button></div>
          {!data?.prestasi?.length ? <Card><EmptyState title="Belum ada prestasi" /></Card> : (
            <ul className="space-y-3">
              {data.prestasi.map((p) => (
                <li key={p.id}><Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2"><p className="font-semibold text-slate-900">{p.judul}</p>{p.tahun && <Badge color="blue">{p.tahun}</Badge>}{p.tingkat && <Badge color="amber">{p.tingkat}</Badge>}</div>
                    {p.peraih && <p className="text-sm text-slate-500">{p.peraih}</p>}
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <Button size="sm" variant="soft" icon={HiOutlinePencil} onClick={() => { setPErr({}); setPf({ ...p }) }}>Edit</Button>
                    <Button size="sm" variant="danger" icon={HiOutlineTrash} onClick={() => setHapus({ jenis: "prestasi", item: p })}>Hapus</Button>
                  </div>
                </Card></li>
              ))}
            </ul>
          )}
        </>
      ) : (
        <>
          <div className="mb-3 flex justify-end"><Button size="sm" icon={HiOutlinePlus} onClick={() => { setFErr({}); setFFoto(null); setFf({ nama: "", deskripsi: "" }) }}>Tambah Fasilitas</Button></div>
          {!data?.fasilitas?.length ? <Card><EmptyState title="Belum ada fasilitas" /></Card> : (
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {data.fasilitas.map((f) => (
                <li key={f.id}><Card className="overflow-hidden">
                  {f.foto_url ? <img src={f.foto_url} alt="" loading="lazy" className="aspect-[16/10] w-full object-cover" /> : <div className="aspect-[16/10] bg-slate-100" />}
                  <div className="space-y-2 p-4">
                    <p className="font-semibold text-slate-900">{f.nama}</p>
                    <div className="flex gap-2">
                      <Button size="sm" variant="soft" icon={HiOutlinePencil} className="flex-1" onClick={() => { setFErr({}); setFFoto(null); setFf({ ...f }) }}>Edit</Button>
                      <Button size="sm" variant="danger" icon={HiOutlineTrash} onClick={() => setHapus({ jenis: "fasilitas", item: f })} aria-label="Hapus" />
                    </div>
                  </div>
                </Card></li>
              ))}
            </ul>
          )}
        </>
      )}

      <Modal open={!!pf} onClose={() => setPf(null)} title={pf?.id ? "Ubah Prestasi" : "Tambah Prestasi"}
        footer={<><Button variant="secondary" onClick={() => setPf(null)}>Batal</Button><Button onClick={simpanPrestasi} loading={saving}>Simpan</Button></>}>
        {pf && <div className="space-y-4">
          <Input label="Judul prestasi" required value={pf.judul} onChange={(e) => setPf({ ...pf, judul: e.target.value })} error={pErr.judul} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Tahun" value={pf.tahun} onChange={(e) => setPf({ ...pf, tahun: e.target.value })} error={pErr.tahun} />
            <Input label="Tingkat" placeholder="Kota / Provinsi / Nasional" value={pf.tingkat} onChange={(e) => setPf({ ...pf, tingkat: e.target.value })} error={pErr.tingkat} />
          </div>
          <Input label="Peraih / tim" value={pf.peraih} onChange={(e) => setPf({ ...pf, peraih: e.target.value })} error={pErr.peraih} />
          <Textarea label="Keterangan" rows={3} value={pf.deskripsi} onChange={(e) => setPf({ ...pf, deskripsi: e.target.value })} error={pErr.deskripsi} />
        </div>}
      </Modal>

      <Modal open={!!ff} onClose={() => setFf(null)} title={ff?.id ? "Ubah Fasilitas" : "Tambah Fasilitas"}
        footer={<><Button variant="secondary" onClick={() => setFf(null)}>Batal</Button><Button onClick={simpanFasilitas} loading={saving}>Simpan</Button></>}>
        {ff && <div className="space-y-4">
          <Input label="Nama fasilitas" required value={ff.nama} onChange={(e) => setFf({ ...ff, nama: e.target.value })} error={fErr.nama} />
          <Textarea label="Deskripsi" rows={3} value={ff.deskripsi || ""} onChange={(e) => setFf({ ...ff, deskripsi: e.target.value })} error={fErr.deskripsi} />
          <FileDrop label="Foto" file={fFoto} onChange={setFFoto} currentUrl={ff.foto_url} error={fErr.foto} />
        </div>}
      </Modal>

      <ConfirmDialog open={!!hapus} onClose={() => setHapus(null)} onConfirm={hapusItem} loading={busy}
        title="Hapus data?" message={<><b>{hapus?.item?.judul || hapus?.item?.nama}</b> akan dihapus dari profil sekolah.</>} />
    </>
  )
}
