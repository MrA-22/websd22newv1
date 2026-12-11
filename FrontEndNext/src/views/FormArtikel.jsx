"use client"

import { useEffect, useState } from "react"
import { useParams, useRouter } from "next/navigation"
import { addArtikel, getArtikelById, updateArtikel } from "../lib/api"
import { useAuth } from "../lib/auth"
import { fieldErrors, toDateInput } from "../lib/format"
import { Button, Card, FileDrop, Input, PageHeader, Skeleton, Textarea, useToast } from "../components/ui"

export default function FormArtikel() {
  const { id } = useParams()
  const edit = !!id
  const router = useRouter()
  const toast = useToast()
  const { user } = useAuth()
  const [form, setForm] = useState({ judul: "", penulis: user?.username || "", isi: "", tanggal_upload: new Date().toISOString().slice(0, 10) })
  const [foto, setFoto] = useState(null)
  const [fotoUrl, setFotoUrl] = useState(null)
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const [loading, setLoading] = useState(edit)

  useEffect(() => {
    if (!edit) return
    getArtikelById(id)
      .then((a) => {
        setForm({ judul: a.judul || "", penulis: a.penulis || "", isi: a.isi || "", tanggal_upload: toDateInput(a.tanggal_upload) })
        setFotoUrl(a.foto_url)
      })
      .catch((err) => { toast.error(err.message); router.replace("/artikelpanel") })
      .finally(() => setLoading(false))
  }, [id]) // eslint-disable-line react-hooks/exhaustive-deps

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  const submit = async (e) => {
    e.preventDefault()
    setSaving(true)
    setErrors({})
    const fd = new FormData()
    Object.entries(form).forEach(([k, v]) => fd.append(k, v))
    if (foto) fd.append("foto", foto)
    try {
      await (edit ? updateArtikel(id, fd) : addArtikel(fd))
      toast.success(edit ? "Artikel diperbarui" : "Artikel diterbitkan")
      router.push("/artikelpanel")
    } catch (err) {
      setErrors(fieldErrors(err))
      toast.error(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <PageHeader title={edit ? "Ubah Artikel" : "Tambah Artikel"} subtitle="Tulis artikel untuk ditampilkan di website" />
      <Card className="max-w-3xl p-5 sm:p-6">
        {loading ? <div className="space-y-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-12" />)}</div> : (
          <form onSubmit={submit} className="space-y-5">
            <Input label="Judul" required value={form.judul} onChange={set("judul")} error={errors.judul} />
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="Penulis" required value={form.penulis} onChange={set("penulis")} error={errors.penulis} />
              <Input label="Tanggal" type="date" value={form.tanggal_upload} onChange={set("tanggal_upload")} error={errors.tanggal_upload} />
            </div>
            <Textarea label="Isi artikel" required rows={12} value={form.isi} onChange={set("isi")} error={errors.isi} />
            <FileDrop label="Foto sampul" file={foto} onChange={setFoto} currentUrl={fotoUrl} error={errors.foto} />
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button variant="secondary" onClick={() => router.push("/artikelpanel")}>Batal</Button>
              <Button type="submit" loading={saving}>{edit ? "Simpan Perubahan" : "Terbitkan"}</Button>
            </div>
          </form>
        )}
      </Card>
    </>
  )
}
