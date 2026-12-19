"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import {
  getGuru, getIdentitas, getLatar, resetLogoSekolah, updateIdentitas, updateLatar, updateLogoSekolah,
} from "../lib/api"
import { useQuery } from "../lib/hooks"
import { fieldErrors, logoSekolah } from "../lib/format"
import BobotCard from "../components/BobotCard"
import AkademikCards from "../components/AkademikCards"
import { Button, Card, FileDrop, Input, PageHeader, Select, Skeleton, Textarea, useToast } from "../components/ui"

export default function LatarSekolah() {
  const router = useRouter()
  const toast = useToast()
  const identitas = useQuery("/identitas", getIdentitas)
  const latar = useQuery("/latar", getLatar)
  const guru = useQuery("/guru", getGuru)

  const [form, setForm] = useState(null)
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const [logoFile, setLogoFile] = useState(null)
  const [savingLogo, setSavingLogo] = useState(false)
  const [foto, setFoto] = useState(null)
  const [savingFoto, setSavingFoto] = useState(false)

  useEffect(() => {
    const d = identitas.data
    if (d && !form) {
      setForm({
        nama_sekolah: d.nama_sekolah || "", nuptk: d.nuptkkp ? String(d.nuptkkp) : "", tahun_ajaran: d.tahun_ajaran || "",
        semester: d.semester || "Semester 1", alamat_sekolah: d.alamat_sekolah || "", email: d.email || "", noponsel: d.noponsel || "",
        jam_operasional: d.jam_operasional || "", instagram: d.instagram || "", youtube: d.youtube || "", facebook: d.facebook || "", tiktok: d.tiktok || "",
      })
    }
  }, [identitas.data]) // eslint-disable-line react-hooks/exhaustive-deps

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  const saveIdentitas = async (e) => {
    e.preventDefault()
    setSaving(true)
    setErrors({})
    try {
      await updateIdentitas(form)
      toast.success("Identitas sekolah diperbarui")
      window.dispatchEvent(new CustomEvent("identitas:updated", { detail: { nama_sekolah: form.nama_sekolah } }))
      identitas.refetch()
      router.refresh()
    } catch (err) {
      setErrors(fieldErrors(err))
      toast.error(err.message)
    } finally {
      setSaving(false)
    }
  }

  const saveLogo = async () => {
    if (!logoFile) return
    setSavingLogo(true)
    try {
      const fd = new FormData()
      fd.append("logo", logoFile)
      const res = await updateLogoSekolah(fd)
      const newLogo = res?.data?.logo_url || ""
      toast.success("Logo sekolah diperbarui")
      setLogoFile(null)
      window.dispatchEvent(new CustomEvent("identitas:updated", { detail: { logo_url: newLogo } }))
      identitas.refetch()
      router.refresh()
    } catch (err) {
      toast.error(err.message)
    } finally {
      setSavingLogo(false)
    }
  }

  const resetLogo = async () => {
    setSavingLogo(true)
    try {
      await resetLogoSekolah()
      toast.success("Logo dikembalikan ke bawaan")
      setLogoFile(null)
      window.dispatchEvent(new CustomEvent("identitas:updated", { detail: { logo_url: "" } }))
      identitas.refetch()
      router.refresh()
    } catch (err) {
      toast.error(err.message)
    } finally {
      setSavingLogo(false)
    }
  }

  const saveLatar = async () => {
    if (!foto) return
    setSavingFoto(true)
    try {
      const fd = new FormData()
      fd.append("latar", foto)
      await updateLatar(fd)
      toast.success("Gambar latar diperbarui")
      setFoto(null)
      latar.refetch()
    } catch (err) {
      toast.error(err.message)
    } finally {
      setSavingFoto(false)
    }
  }

  const logoAktif = logoSekolah(identitas.data)
  const adaLogoKustom = Boolean(identitas.data?.logo_url)

  return (
    <>
      <PageHeader title="Profil Sekolah" subtitle="Identitas, logo, dan gambar latar yang tampil di website & rapor" />

      <div className="grid gap-6 xl:grid-cols-5">
        <Card className="p-5 sm:p-6 xl:col-span-3">
          <h2 className="mb-4 font-bold text-slate-900">Identitas Sekolah</h2>
          {!form ? <div className="space-y-3">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-12" />)}</div> : (
            <form onSubmit={saveIdentitas} className="space-y-4">
              <Input label="Nama sekolah" required value={form.nama_sekolah} onChange={set("nama_sekolah")} error={errors.nama_sekolah} hint="Otomatis mengubah judul tab browser dan nama website." />
              <Select label="Kepala sekolah" required value={form.nuptk} onChange={set("nuptk")} error={errors.nuptk} hint="Pilih dari daftar guru. Jabatan guru terpilih otomatis menjadi Kepala Sekolah.">
                <option value="">Pilih guru</option>
                {(guru.data || []).map((g) => <option key={g.id_guru} value={g.nuptk}>{g.nama_guru} — {g.nuptk}</option>)}
              </Select>
              <div className="grid gap-4 sm:grid-cols-2">
                <Input label="Tahun ajaran" required placeholder="2026/2027" value={form.tahun_ajaran} onChange={set("tahun_ajaran")} error={errors.tahun_ajaran} />
                <Select label="Semester" required value={form.semester} onChange={set("semester")} error={errors.semester}>
                  <option>Semester 1</option><option>Semester 2</option>
                </Select>
                <Input label="Email" type="email" value={form.email} onChange={set("email")} error={errors.email} />
                <Input label="No. ponsel / WhatsApp" type="tel" inputMode="tel" value={form.noponsel} onChange={set("noponsel")} error={errors.noponsel} />
              </div>
              <Textarea label="Alamat sekolah" required rows={3} value={form.alamat_sekolah} onChange={set("alamat_sekolah")} error={errors.alamat_sekolah} />
              <Input
                label="Jam operasional / layanan TU"
                placeholder="Senin–Jumat, 07.00–14.00 WITA"
                value={form.jam_operasional}
                onChange={set("jam_operasional")}
                error={errors.jam_operasional}
              />
              <div className="border-t border-slate-100 pt-4">
                <p className="mb-3 text-sm font-semibold text-slate-800">Media Sosial Resmi <span className="font-normal text-slate-400">(opsional, awali dengan https://)</span></p>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Input label="Instagram" type="url" placeholder="https://instagram.com/..." value={form.instagram} onChange={set("instagram")} error={errors.instagram} />
                  <Input label="YouTube" type="url" placeholder="https://youtube.com/@..." value={form.youtube} onChange={set("youtube")} error={errors.youtube} />
                  <Input label="Facebook" type="url" placeholder="https://facebook.com/..." value={form.facebook} onChange={set("facebook")} error={errors.facebook} />
                  <Input label="TikTok" type="url" placeholder="https://tiktok.com/@..." value={form.tiktok} onChange={set("tiktok")} error={errors.tiktok} />
                </div>
              </div>
              <div className="flex justify-end"><Button type="submit" loading={saving}>Simpan Identitas</Button></div>
            </form>
          )}
        </Card>

        <div className="space-y-6 self-start xl:col-span-2">
          <Card className="space-y-4 p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-bold text-slate-900">Logo Sekolah</h2>
                <p className="text-xs text-slate-500">Tampil di dock, footer, panel, favicon tab browser, &amp; PDF</p>
              </div>
              <img
                src={logoAktif}
                alt="Logo sekolah saat ini"
                className="h-12 w-12 shrink-0 rounded-xl border border-slate-200 bg-white object-contain p-1"
                onError={(e) => { e.currentTarget.src = "/tutwuri.png" }}
              />
            </div>
            <FileDrop
              label="Unggah Logo Baru"
              maxMB={5}
              file={logoFile}
              onChange={setLogoFile}
              currentUrl={logoAktif}
              hint="Disarankan PNG transparan rasio 1:1 (maks 5 MB)."
            />
            <div className="flex flex-wrap gap-2">
              <Button onClick={saveLogo} loading={savingLogo} disabled={!logoFile} className="flex-1">Simpan Logo</Button>
              {adaLogoKustom && (
                <Button variant="secondary" onClick={resetLogo} disabled={savingLogo}>Kembalikan Default</Button>
              )}
            </div>
          </Card>

          <Card className="space-y-4 p-5 sm:p-6">
            <h2 className="font-bold text-slate-900">Gambar Latar Beranda</h2>
            <FileDrop label="Gambar" maxMB={8} file={foto} onChange={setFoto} currentUrl={latar.data?.[0]?.url} hint="Disarankan landscape, minimal 1600px. Otomatis dikompres." />
            <Button onClick={saveLatar} loading={savingFoto} disabled={!foto} className="w-full">Simpan Gambar</Button>
          </Card>
        </div>
      </div>
      <BobotCard />
      <AkademikCards />
    </>
  )
}
