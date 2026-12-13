"use client"

import { useEffect, useState } from "react"
import { useParams, useRouter } from "next/navigation"
import { addSiswa, getKelas, getKelasSaya, getSiswaById, updateSiswa } from "../lib/api"
import { useAuth } from "../lib/auth"
import { useQuery } from "../lib/hooks"
import { fieldErrors, toDateInput } from "../lib/format"
import { Button, Card, FileDrop, Input, PageHeader, Select, Skeleton, Textarea, useToast } from "../components/ui"

const EMPTY = { nisn: "", nama: "", tanggal_lahir: "", id_kelas: "", alamat: "", nohp: "" }

export default function FormSiswa() {
  const { id } = useParams()
  const edit = !!id
  const router = useRouter()
  const toast = useToast()
  const { role } = useAuth()
  // Admin: semua kelas. Guru: hanya kelas yang ia ajar (wali kelas atau punya jadwal di kelas itu).
  const kelas = useQuery(role === "guru" ? "/kelas-saya" : "/kelas", role === "guru" ? getKelasSaya : getKelas, { enabled: !!role })
  const [form, setForm] = useState(EMPTY)
  const [foto, setFoto] = useState(null)
  const [fotoUrl, setFotoUrl] = useState(null)
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const [loading, setLoading] = useState(edit)

  useEffect(() => {
    if (!edit) return
    getSiswaById(id)
      .then((s) => {
        setForm({ nisn: s.nisn || "", nama: s.nama_siswa || "", tanggal_lahir: toDateInput(s.tgll_siswa), id_kelas: String(s.id_kelas || ""), alamat: s.alamat || "", nohp: s.nohp_ortu || "" })
        setFotoUrl(s.foto_url)
      })
      .catch((err) => { toast.error(err.message); router.replace("/siswapanel") })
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
      await (edit ? updateSiswa(id, fd) : addSiswa(fd))
      toast.success(edit ? "Data siswa diperbarui" : "Siswa ditambahkan")
      router.push("/siswapanel")
    } catch (err) {
      setErrors(fieldErrors(err))
      toast.error(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <PageHeader title={edit ? "Ubah Data Siswa" : "Tambah Siswa"} subtitle="Lengkapi data siswa di bawah ini" />
      <Card className="max-w-3xl p-5 sm:p-6">
        {loading ? <div className="space-y-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-12" />)}</div> : (
          <form onSubmit={submit} className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="NISN" required inputMode="numeric" value={form.nisn} onChange={set("nisn")} error={errors.nisn} />
              <Input label="Nama lengkap" required value={form.nama} onChange={set("nama")} error={errors.nama} />
              <Input label="Tanggal lahir" required type="date" value={form.tanggal_lahir} onChange={set("tanggal_lahir")} error={errors.tanggal_lahir} />
              <Select label="Kelas" required value={form.id_kelas} onChange={set("id_kelas")} error={errors.id_kelas}
                hint={role === "guru" && kelas.data && kelas.data.length === 0 ? "Anda belum menjadi wali kelas dan belum punya jadwal mengajar di kelas mana pun. Hubungi admin." : undefined}>
                <option value="">Pilih kelas</option>
                {(kelas.data || []).map((k) => <option key={k.id_kelas} value={k.id_kelas}>{k.nama_kelas}</option>)}
              </Select>
              <Input label="No. HP orang tua" required type="tel" inputMode="tel" value={form.nohp} onChange={set("nohp")} error={errors.nohp} className="sm:col-span-2" />
              <Textarea label="Alamat" required rows={3} value={form.alamat} onChange={set("alamat")} error={errors.alamat} className="sm:col-span-2" />
            </div>
            <FileDrop file={foto} onChange={setFoto} currentUrl={fotoUrl} error={errors.foto} />
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button variant="secondary" onClick={() => router.push("/siswapanel")}>Batal</Button>
              <Button type="submit" loading={saving}>{edit ? "Simpan Perubahan" : "Simpan"}</Button>
            </div>
          </form>
        )}
      </Card>
    </>
  )
}
