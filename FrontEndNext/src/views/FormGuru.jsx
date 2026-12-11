"use client"

import { useEffect, useState } from "react"
import { useParams, useRouter } from "next/navigation"
import { addGuru, getGuruById, getMapel, updateGuru } from "../lib/api"
import { useQuery } from "../lib/hooks"
import { fieldErrors, toDateInput } from "../lib/format"
import { Button, Card, FileDrop, Input, PageHeader, Skeleton, Textarea, useToast } from "../components/ui"

const EMPTY = { nuptk: "", nama: "", tanggal_lahir: "", mengajar: "", alamat: "", nohp: "" }

export default function FormGuru() {
  const { id } = useParams()
  const edit = !!id
  const router = useRouter()
  const toast = useToast()
  const mapel = useQuery("/mapel", getMapel)
  const [form, setForm] = useState(EMPTY)
  const [foto, setFoto] = useState(null)
  const [fotoUrl, setFotoUrl] = useState(null)
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const [loading, setLoading] = useState(edit)

  useEffect(() => {
    if (!edit) return
    getGuruById(id)
      .then((g) => {
        setForm({ nuptk: g.nuptk || "", nama: g.nama_guru || "", tanggal_lahir: toDateInput(g.tgll_guru), mengajar: g.mengajar || "", alamat: g.alamat_guru || "", nohp: g.nohp_guru || "" })
        setFotoUrl(g.foto_url)
      })
      .catch((err) => { toast.error(err.message); router.replace("/gurupanel") })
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
      await (edit ? updateGuru(id, fd) : addGuru(fd))
      toast.success(edit ? "Data guru diperbarui" : "Guru ditambahkan")
      router.push("/gurupanel")
    } catch (err) {
      setErrors(fieldErrors(err))
      toast.error(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <PageHeader title={edit ? "Ubah Data Guru" : "Tambah Guru"} subtitle="Lengkapi data guru di bawah ini" />
      <Card className="max-w-3xl p-5 sm:p-6">
        {loading ? <div className="space-y-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-12" />)}</div> : (
          <form onSubmit={submit} className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="NUPTK" required inputMode="numeric" value={form.nuptk} onChange={set("nuptk")} error={errors.nuptk} hint="NUPTK dipakai guru sebagai password login." />
              <Input label="Nama lengkap" required value={form.nama} onChange={set("nama")} error={errors.nama} hint="Nama dipakai guru sebagai username login." />
              <Input label="Tanggal lahir" required type="date" value={form.tanggal_lahir} onChange={set("tanggal_lahir")} error={errors.tanggal_lahir} />
              <Input label="Mata pelajaran" required list="daftar-mapel" value={form.mengajar} onChange={set("mengajar")} error={errors.mengajar} />
              <datalist id="daftar-mapel">{(mapel.data || []).map((m) => <option key={m.id_mapel} value={m.mapel} />)}</datalist>
              <Input label="No. HP" required type="tel" inputMode="tel" value={form.nohp} onChange={set("nohp")} error={errors.nohp} className="sm:col-span-2" />
              <Textarea label="Alamat" required rows={3} value={form.alamat} onChange={set("alamat")} error={errors.alamat} className="sm:col-span-2" />
            </div>
            <FileDrop file={foto} onChange={setFoto} currentUrl={fotoUrl} error={errors.foto} />
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button variant="secondary" onClick={() => router.push("/gurupanel")}>Batal</Button>
              <Button type="submit" loading={saving}>{edit ? "Simpan Perubahan" : "Simpan"}</Button>
            </div>
          </form>
        )}
      </Card>
    </>
  )
}
