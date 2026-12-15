"use client"

import { useState } from "react"
import clsx from "clsx"
import { HiOutlineCheckCircle, HiOutlineClipboardList, HiOutlineSearch } from "react-icons/hi"
import { cekStatusPpdb, daftarPpdb, getPpdbInfo } from "../lib/api"
import { useQuery } from "../lib/hooks"
import { fieldErrors, tanggal } from "../lib/format"
import { STATUS_PPDB } from "../lib/ppdb"
import { Badge, Button, Card, ErrorState, Input, Select, Skeleton, Textarea, useToast } from "../components/ui"

const KOSONG = { nama: "", nisn: "", tempat_lahir: "", tgl_lahir: "", jenis_kelamin: "", alamat: "", asal_sekolah: "", nama_ortu: "", hp_ortu: "" }

function FormDaftar({ onSukses }) {
  const toast = useToast()
  const [f, setF] = useState(KOSONG)
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))

  const kirim = async (e) => {
    e.preventDefault()
    setSaving(true)
    setErrors({})
    try {
      const res = await daftarPpdb(f)
      onSukses(res.nomor, f)
    } catch (err) {
      setErrors(fieldErrors(err))
      toast.error(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={kirim} className="space-y-4" noValidate>
      <Input label="Nama lengkap calon siswa" required value={f.nama} onChange={set("nama")} error={errors.nama} maxLength={100} autoComplete="off" />
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label="Tempat lahir" required value={f.tempat_lahir} onChange={set("tempat_lahir")} error={errors.tempat_lahir} maxLength={60} />
        <Input label="Tanggal lahir" type="date" required value={f.tgl_lahir} onChange={set("tgl_lahir")} error={errors.tgl_lahir} />
        <Select label="Jenis kelamin" required value={f.jenis_kelamin} onChange={set("jenis_kelamin")} error={errors.jenis_kelamin}>
          <option value="">Pilih</option>
          <option value="L">Laki-laki</option>
          <option value="P">Perempuan</option>
        </Select>
        <Input label="NISN (jika sudah punya)" value={f.nisn} onChange={set("nisn")} error={errors.nisn} maxLength={20} inputMode="numeric" />
      </div>
      <Textarea label="Alamat" required rows={3} value={f.alamat} onChange={set("alamat")} error={errors.alamat} maxLength={300} />
      <Input label="Asal sekolah / TK (jika ada)" value={f.asal_sekolah} onChange={set("asal_sekolah")} error={errors.asal_sekolah} maxLength={100} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label="Nama orang tua / wali" required value={f.nama_ortu} onChange={set("nama_ortu")} error={errors.nama_ortu} maxLength={100} />
        <Input label="No. HP / WhatsApp orang tua" type="tel" required value={f.hp_ortu} onChange={set("hp_ortu")} error={errors.hp_ortu} maxLength={20} inputMode="tel" />
      </div>
      <Button type="submit" loading={saving} className="w-full sm:w-auto">Kirim Pendaftaran</Button>
    </form>
  )
}

function CekStatus({ nomorAwal = "", tglAwal = "" }) {
  const toast = useToast()
  const [nomor, setNomor] = useState(nomorAwal)
  const [tgl, setTgl] = useState(tglAwal)
  const [loading, setLoading] = useState(false)
  const [hasil, setHasil] = useState(null)
  const [pesan, setPesan] = useState("")

  const cek = async (e) => {
    e.preventDefault()
    setLoading(true)
    setHasil(null)
    setPesan("")
    try {
      setHasil(await cekStatusPpdb({ nomor, tgl_lahir: tgl }))
    } catch (err) {
      setPesan(err.message)
      if (err.status !== 404 && err.status !== 422) toast.error(err.message)
    } finally {
      setLoading(false)
    }
  }

  const st = hasil && (STATUS_PPDB[hasil.status] || { label: hasil.status, color: "slate" })
  return (
    <div>
      <form onSubmit={cek} className="space-y-4" noValidate>
        <Input label="Nomor pendaftaran" required value={nomor} onChange={(e) => setNomor(e.target.value)} placeholder="PPDB-2027-A1B2C3" autoComplete="off" />
        <Input label="Tanggal lahir calon siswa" type="date" required value={tgl} onChange={(e) => setTgl(e.target.value)} />
        <Button type="submit" loading={loading} icon={HiOutlineSearch}>Cek Status</Button>
      </form>
      {pesan && <p role="alert" className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{pesan}</p>}
      {hasil && (
        <Card className="mt-5 space-y-2 p-4">
          <p className="text-sm text-slate-500">{hasil.nomor} · didaftarkan {tanggal(hasil.dibuat)}</p>
          <p className="text-lg font-bold text-slate-900">{hasil.nama}</p>
          <Badge color={st.color}>{st.label}</Badge>
          {hasil.catatan && <p className="whitespace-pre-line rounded-xl bg-slate-50 p-3 text-sm text-slate-700"><b>Catatan sekolah:</b> {hasil.catatan}</p>}
        </Card>
      )}
    </div>
  )
}

export default function PpdbHome() {
  const { data, loading, error, refetch } = useQuery("/ppdb/info", getPpdbInfo)
  const [tab, setTab] = useState("daftar")
  const [sukses, setSukses] = useState(null) // { nomor, tgl }

  const tabBtn = (k, label, Icon) => (
    <button type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
      className={clsx("flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition",
        tab === k ? "bg-blue-600 text-white shadow-sm" : "bg-slate-100 text-slate-600 hover:bg-slate-200")}>
      <Icon className="h-4 w-4" aria-hidden="true" /> {label}
    </button>
  )

  return (
    <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
      <h1 className="gradient-text text-3xl font-extrabold">PPDB Online</h1>
      <p className="mb-6 mt-1 text-sm text-slate-500">Penerimaan Peserta Didik Baru{data?.tahun ? ` · ${data.tahun}` : ""}</p>

      {error && !data ? <ErrorState error={error} onRetry={refetch} /> : loading && !data ? (
        <Skeleton className="h-64 rounded-2xl" />
      ) : (
        <>
          {data?.info && <Card className="mb-5 whitespace-pre-line p-4 text-sm leading-relaxed text-slate-700">{data.info}</Card>}

          <div className="mb-5 flex gap-2" role="tablist" aria-label="Menu PPDB">
            {tabBtn("daftar", "Daftar", HiOutlineClipboardList)}
            {tabBtn("status", "Cek Status", HiOutlineSearch)}
          </div>

          <Card className="p-5">
            {tab === "daftar" ? (
              sukses ? (
                <div className="space-y-3 text-center">
                  <HiOutlineCheckCircle className="mx-auto h-14 w-14 text-emerald-500" aria-hidden="true" />
                  <h2 className="text-xl font-bold text-slate-900">Pendaftaran terkirim</h2>
                  <p className="text-sm text-slate-600">Simpan nomor pendaftaran berikut. Nomor ini dan tanggal lahir dipakai untuk mengecek status.</p>
                  <p className="select-all rounded-xl bg-blue-50 py-3 text-2xl font-extrabold tracking-wider text-blue-700">{sukses.nomor}</p>
                  <div className="flex flex-col justify-center gap-2 sm:flex-row">
                    <Button onClick={() => setTab("status")}>Cek status</Button>
                    <Button variant="secondary" onClick={() => setSukses(null)}>Daftarkan siswa lain</Button>
                  </div>
                </div>
              ) : data?.buka ? (
                <FormDaftar onSukses={(nomor, f) => setSukses({ nomor, tgl: f.tgl_lahir })} />
              ) : (
                <div className="py-8 text-center">
                  <p className="text-lg font-semibold text-slate-900">Pendaftaran sedang ditutup</p>
                  <p className="mt-1 text-sm text-slate-500">Pantau informasi terbaru di halaman ini. Sudah mendaftar? Buka tab Cek Status.</p>
                </div>
              )
            ) : (
              <CekStatus nomorAwal={sukses?.nomor || ""} tglAwal={sukses?.tgl || ""} />
            )}
          </Card>
        </>
      )}
    </div>
  )
}
