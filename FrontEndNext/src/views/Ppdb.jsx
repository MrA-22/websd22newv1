"use client"

import { useState } from "react"
import clsx from "clsx"
import { HiOutlineCheckCircle, HiOutlineClipboardCopy } from "react-icons/hi"
import { daftarPpdb, getPpdbInfo, statusPpdb } from "../lib/api"
import { useQuery } from "../lib/hooks"
import { fieldErrors, tanggal } from "../lib/format"
import { Badge, Button, Card, Input, Select, Skeleton, Textarea, useToast } from "../components/ui"

const KOSONG = { nama: "", tempat_lahir: "", tanggal_lahir: "", jenis_kelamin: "", alamat: "", asal_sekolah: "", nama_ortu: "", nohp_ortu: "", email: "" }
const HASIL = {
  baru: ["amber", "Menunggu verifikasi panitia"],
  diterima: ["green", "Selamat, DITERIMA"],
  ditolak: ["red", "Belum dapat diterima"],
}

export default function Ppdb() {
  const toast = useToast()
  const info = useQuery("/ppdb/info", getPpdbInfo)
  const [tab, setTab] = useState("daftar")
  const [form, setForm] = useState(KOSONG)
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const [sukses, setSukses] = useState(null)
  const [cek, setCek] = useState({ no_daftar: "", tanggal_lahir: "" })
  const [hasil, setHasil] = useState(null)
  const [cekError, setCekError] = useState("")
  const [mengecek, setMengecek] = useState(false)

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const terbuka = info.data?.terbuka

  const kirim = async (e) => {
    e.preventDefault()
    setSaving(true)
    setErrors({})
    try {
      setSukses(await daftarPpdb(form))
      setForm(KOSONG)
      window.scrollTo({ top: 0, behavior: "smooth" })
    } catch (err) {
      setErrors(fieldErrors(err))
      toast.error(err.message)
    } finally {
      setSaving(false)
    }
  }

  const periksa = async (e) => {
    e.preventDefault()
    setMengecek(true)
    setCekError("")
    setHasil(null)
    try {
      setHasil(await statusPpdb(cek))
    } catch (err) {
      setCekError(err.message)
    } finally {
      setMengecek(false)
    }
  }

  const salin = async () => {
    try { await navigator.clipboard.writeText(sukses.no_daftar); toast.success("Nomor disalin") } catch { toast.info("Catat nomor pendaftaran Anda") }
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <h1 className="gradient-text text-3xl font-extrabold">PPDB Online</h1>
      <p className="mb-6 mt-1 text-sm text-slate-500">Penerimaan Peserta Didik Baru{info.data?.tahun ? ` · Tahun Ajaran ${info.data.tahun}` : ""}</p>

      <Card className="mb-6 p-5">
        {info.loading && !info.data ? <Skeleton className="h-16" /> : (
          <>
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <Badge color={terbuka ? "green" : "red"}>{terbuka ? "Pendaftaran DIBUKA" : "Pendaftaran ditutup"}</Badge>
              {info.data?.mulai && <span className="text-xs text-slate-500">{tanggal(info.data.mulai)}{info.data.selesai ? ` – ${tanggal(info.data.selesai)}` : ""}</span>}
            </div>
            {info.data?.info
              ? <p className="whitespace-pre-line text-sm leading-relaxed text-slate-600">{info.data.info}</p>
              : <p className="text-sm text-slate-500">Informasi persyaratan akan diumumkan oleh sekolah.</p>}
          </>
        )}
      </Card>

      <div className="mb-5 inline-flex rounded-xl bg-slate-100 p-1 text-sm font-semibold">
        {[["daftar", "Formulir Pendaftaran"], ["status", "Cek Status"]].map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} className={clsx("rounded-lg px-4 py-2 transition", tab === k ? "bg-white text-blue-700 shadow-sm" : "text-slate-500")}>{l}</button>
        ))}
      </div>

      {tab === "daftar" ? (
        sukses ? (
          <Card className="p-6 text-center">
            <HiOutlineCheckCircle className="mx-auto h-14 w-14 text-emerald-500" />
            <h2 className="mt-2 text-xl font-bold text-slate-900">Pendaftaran terkirim</h2>
            <p className="mt-1 text-sm text-slate-600">Atas nama <b>{sukses.nama}</b>. Simpan nomor pendaftaran berikut:</p>
            <p className="my-4 select-all rounded-2xl bg-blue-50 py-4 text-2xl font-extrabold tracking-wide text-blue-700">{sukses.no_daftar}</p>
            <p className="mb-4 text-sm text-slate-500">Gunakan nomor ini dan tanggal lahir calon siswa di tab <b>Cek Status</b> untuk melihat hasil seleksi.</p>
            <div className="flex flex-wrap justify-center gap-2">
              <Button variant="secondary" icon={HiOutlineClipboardCopy} onClick={salin}>Salin nomor</Button>
              <Button onClick={() => { setSukses(null) }}>Daftarkan calon siswa lain</Button>
            </div>
          </Card>
        ) : !terbuka && info.data ? (
          <Card className="p-6 text-center text-slate-600">Pendaftaran saat ini ditutup. Silakan cek kembali sesuai jadwal yang diumumkan sekolah.</Card>
        ) : (
          <Card className="p-5 sm:p-6">
            <form onSubmit={kirim} className="space-y-4" noValidate>
              <h2 className="font-bold text-slate-900">Data calon siswa</h2>
              <Input label="Nama lengkap" required value={form.nama} onChange={set("nama")} error={errors.nama} autoComplete="off" />
              <div className="grid gap-4 sm:grid-cols-2">
                <Input label="Tempat lahir" required value={form.tempat_lahir} onChange={set("tempat_lahir")} error={errors.tempat_lahir} />
                <Input label="Tanggal lahir" required type="date" value={form.tanggal_lahir} onChange={set("tanggal_lahir")} error={errors.tanggal_lahir} />
                <Select label="Jenis kelamin" required value={form.jenis_kelamin} onChange={set("jenis_kelamin")} error={errors.jenis_kelamin}>
                  <option value="">Pilih</option><option value="L">Laki-laki</option><option value="P">Perempuan</option>
                </Select>
                <Input label="Asal sekolah / TK (jika ada)" value={form.asal_sekolah} onChange={set("asal_sekolah")} error={errors.asal_sekolah} />
              </div>
              <Textarea label="Alamat" required rows={3} value={form.alamat} onChange={set("alamat")} error={errors.alamat} />
              <h2 className="pt-2 font-bold text-slate-900">Data orang tua / wali</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <Input label="Nama orang tua/wali" required value={form.nama_ortu} onChange={set("nama_ortu")} error={errors.nama_ortu} />
                <Input label="No. HP / WhatsApp" required type="tel" inputMode="tel" value={form.nohp_ortu} onChange={set("nohp_ortu")} error={errors.nohp_ortu} />
              </div>
              <Input label="Email (opsional)" type="email" value={form.email} onChange={set("email")} error={errors.email} />
              <Button type="submit" loading={saving} size="lg" className="w-full">Kirim Pendaftaran</Button>
            </form>
          </Card>
        )
      ) : (
        <Card className="p-5 sm:p-6">
          <form onSubmit={periksa} className="space-y-4">
            <Input label="Nomor pendaftaran" placeholder="PPDB-2026-0001" value={cek.no_daftar} onChange={(e) => setCek({ ...cek, no_daftar: e.target.value })} required />
            <Input label="Tanggal lahir calon siswa" type="date" value={cek.tanggal_lahir} onChange={(e) => setCek({ ...cek, tanggal_lahir: e.target.value })} required />
            <Button type="submit" loading={mengecek} className="w-full">Cek Status</Button>
          </form>
          {cekError && <p className="mt-4 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{cekError}</p>}
          {hasil && (
            <div className="mt-5 rounded-2xl bg-slate-50 p-4 text-center">
              <p className="text-sm text-slate-500">Atas nama</p>
              <p className="text-lg font-bold text-slate-900">{hasil.nama}</p>
              <Badge color={HASIL[hasil.hasil]?.[0]} className="mt-2 px-4 py-1 text-sm">{HASIL[hasil.hasil]?.[1] || hasil.hasil}</Badge>
              {hasil.catatan && <p className="mt-3 text-sm text-slate-600">Catatan panitia: {hasil.catatan}</p>}
            </div>
          )}
        </Card>
      )}
    </div>
  )
}
