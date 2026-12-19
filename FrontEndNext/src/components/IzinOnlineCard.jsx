"use client"

import { useEffect, useRef, useState } from "react"
import { HiOutlineDocumentText, HiOutlinePaperClip, HiOutlinePaperAirplane, HiOutlineTrash } from "react-icons/hi"
import { ajukanIzin, ambilLampiranIzin, getIzinSaya } from "../lib/api"
import { useQuery } from "../lib/hooks"
import { fieldErrors, tanggal } from "../lib/format"
import { Badge, Button, Card, EmptyState, Input, Modal, Select, Skeleton, Textarea, useToast } from "./ui"

const STATUS_BADGE = {
  menunggu: { label: "Menunggu", color: "amber" },
  disetujui: { label: "Disetujui", color: "green" },
  ditolak: { label: "Ditolak", color: "red" },
}

const JENIS_BADGE = {
  izin: { label: "Izin", color: "blue" },
  sakit: { label: "Sakit", color: "amber" },
}

function hariIni() {
  const d = new Date()
  const p = (n) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export default function IzinOnlineCard() {
  const toast = useToast()
  const fileRef = useRef(null)
  const { data, loading, refetch } = useQuery("/izin-saya", getIzinSaya)
  const list = Array.isArray(data) ? data : []

  const [formOpen, setFormOpen] = useState(false)
  const [jenis, setJenis] = useState("sakit")
  const [tglMulai, setTglMulai] = useState(hariIni())
  const [tglSelesai, setTglSelesai] = useState(hariIni())
  const [alasan, setAlasan] = useState("")
  const [file, setFile] = useState(null)
  const [errors, setErrors] = useState({})
  const [sending, setSending] = useState(false)

  const [preview, setPreview] = useState(null) // { url, type, nama }
  const [loadingLampiran, setLoadingLampiran] = useState(0)

  useEffect(() => {
    return () => {
      if (preview?.url) URL.revokeObjectURL(preview.url)
    }
  }, [preview])

  const tutupPreview = () => {
    if (preview?.url) URL.revokeObjectURL(preview.url)
    setPreview(null)
  }

  const pilihFile = (e) => {
    const f = e.target.files?.[0]
    if (!f) return
    if (f.size > 4 * 1024 * 1024) {
      toast.error("Ukuran lampiran maksimal 4 MB.")
      e.target.value = ""
      return
    }
    const okExt = /\.(jpe?g|png|webp|pdf)$/i.test(f.name)
    if (!okExt) {
      toast.error("Lampiran harus berupa JPG, PNG, WebP, atau PDF.")
      e.target.value = ""
      return
    }
    setFile(f)
  }

  const hapusFile = () => {
    setFile(null)
    if (fileRef.current) fileRef.current.value = ""
  }

  const submit = async (e) => {
    e.preventDefault()
    const nextErr = {}
    if (!tglMulai) nextErr.tanggal_mulai = "Tanggal mulai wajib diisi"
    if (tglSelesai && tglSelesai < tglMulai) nextErr.tanggal_selesai = "Tanggal selesai tidak boleh sebelum tanggal mulai"
    if (!alasan.trim()) nextErr.alasan = "Alasan wajib diisi"
    if (Object.keys(nextErr).length > 0) {
      setErrors(nextErr)
      return
    }

    setSending(true)
    setErrors({})
    try {
      const fd = new FormData()
      fd.append("jenis", jenis)
      fd.append("tanggal_mulai", tglMulai)
      fd.append("tanggal_selesai", tglSelesai || tglMulai)
      fd.append("alasan", alasan.trim())
      if (file) fd.append("lampiran", file)
      await ajukanIzin(fd)
      toast.success(`Pengajuan ${jenis} berhasil dikirim ke wali kelas`)
      setAlasan("")
      hapusFile()
      setTglMulai(hariIni())
      setTglSelesai(hariIni())
      setFormOpen(false)
      refetch()
    } catch (err) {
      setErrors(fieldErrors(err))
      toast.error(err.message || "Gagal mengirim pengajuan")
    } finally {
      setSending(false)
    }
  }

  const bukaLampiran = async (item) => {
    setLoadingLampiran(item.id)
    try {
      const { blob, type, nama } = await ambilLampiranIzin(item.id)
      const url = URL.createObjectURL(blob)
      const labelNama = nama || item.lampiran_nama || `lampiran-${item.id}`
      if (type.startsWith("image/")) {
        setPreview((prev) => {
          if (prev?.url) URL.revokeObjectURL(prev.url)
          return { url, type, nama: labelNama }
        })
      } else {
        const a = document.createElement("a")
        a.href = url
        a.download = labelNama
        document.body.appendChild(a)
        a.click()
        a.remove()
        setTimeout(() => URL.revokeObjectURL(url), 1000)
      }
    } catch (err) {
      toast.error(err.message || "Gagal membuka lampiran")
    } finally {
      setLoadingLampiran(0)
    }
  }

  return (
    <Card className="p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-bold text-slate-900">
          <HiOutlineDocumentText className="h-5 w-5 text-blue-600" aria-hidden="true" />
          Pengajuan Izin / Sakit Online
        </h2>
        <Button
          size="sm"
          variant={formOpen ? "secondary" : "primary"}
          onClick={() => setFormOpen((v) => !v)}
        >
          {formOpen ? "Tutup Form" : "Ajukan Izin / Sakit"}
        </Button>
      </div>

      <p className="mb-4 text-xs leading-relaxed text-slate-500">
        Kirim pemberitahuan tidak hadir langsung ke wali kelas. Setelah disetujui, status otomatis tercatat pada absensi siswa. Lampiran disimpan privat dan hanya dapat dilihat oleh Anda, wali kelas, dan admin.
      </p>

      {formOpen && (
        <form onSubmit={submit} className="mb-5 space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <Select label="Jenis" value={jenis} onChange={(e) => setJenis(e.target.value)} error={errors.jenis}>
              <option value="sakit">Sakit</option>
              <option value="izin">Izin</option>
            </Select>
            <Input
              label="Tanggal mulai"
              type="date"
              required
              value={tglMulai}
              onChange={(e) => {
                const v = e.target.value
                setTglMulai(v)
                if (!tglSelesai || tglSelesai < v) setTglSelesai(v)
              }}
              error={errors.tanggal_mulai}
            />
            <Input
              label="Tanggal selesai"
              type="date"
              min={tglMulai}
              value={tglSelesai}
              onChange={(e) => setTglSelesai(e.target.value)}
              error={errors.tanggal_selesai}
            />
          </div>

          <Textarea
            label="Alasan / keterangan"
            required
            rows={3}
            maxLength={600}
            placeholder="Contoh: Demam sejak malam hari, disarankan istirahat oleh dokter."
            value={alasan}
            onChange={(e) => setAlasan(e.target.value)}
            error={errors.alasan}
          />

          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-700">
              Lampiran surat dokter / pendukung <span className="font-normal text-slate-400">(opsional, JPG/PNG/WebP/PDF, maks 4 MB)</span>
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileRef}
                type="file"
                accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf"
                onChange={pilihFile}
                className="block max-w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-blue-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-blue-700 hover:file:bg-blue-100"
              />
              {file && (
                <button
                  type="button"
                  onClick={hapusFile}
                  className="inline-flex items-center gap-1 rounded-lg bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-600 hover:bg-red-100"
                >
                  <HiOutlineTrash className="h-3.5 w-3.5" aria-hidden="true" /> Hapus
                </button>
              )}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="secondary" size="sm" onClick={() => setFormOpen(false)}>Batal</Button>
            <Button type="submit" size="sm" icon={HiOutlinePaperAirplane} loading={sending}>Kirim Pengajuan</Button>
          </div>
        </form>
      )}

      {loading && !data ? (
        <div className="space-y-2.5"><Skeleton className="h-16" /><Skeleton className="h-16" /></div>
      ) : list.length === 0 ? (
        <EmptyState
          icon={HiOutlineDocumentText}
          title="Belum ada pengajuan izin"
          text="Gunakan tombol Ajukan Izin / Sakit jika anak tidak dapat hadir ke sekolah."
        />
      ) : (
        <ul className="divide-y divide-slate-100">
          {list.map((item) => {
            const st = STATUS_BADGE[item.status] || { label: item.status, color: "slate" }
            const jn = JENIS_BADGE[item.jenis] || { label: item.jenis, color: "slate" }
            const rentang = item.tanggal_selesai && item.tanggal_selesai !== item.tanggal_mulai
              ? `${tanggal(item.tanggal_mulai)} – ${tanggal(item.tanggal_selesai)}`
              : tanggal(item.tanggal_mulai)
            return (
              <li key={item.id} className="py-3.5 first:pt-1 last:pb-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge color={jn.color}>{jn.label}</Badge>
                    <span className="text-sm font-semibold text-slate-800">{rentang}</span>
                  </div>
                  <Badge color={st.color}>{st.label}</Badge>
                </div>
                <p className="mt-1.5 text-sm text-slate-600">{item.alasan}</p>
                <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-400">
                  {item.ada_lampiran && (
                    <button
                      type="button"
                      disabled={loadingLampiran === item.id}
                      onClick={() => bukaLampiran(item)}
                      className="inline-flex items-center gap-1 font-semibold text-blue-600 hover:underline disabled:opacity-60"
                    >
                      <HiOutlinePaperClip className="h-3.5 w-3.5" aria-hidden="true" />
                      {loadingLampiran === item.id ? "Membuka..." : (item.lampiran_nama || "Lihat lampiran")}
                    </button>
                  )}
                  {item.dibuat && <span>Dikirim {item.dibuat}</span>}
                </div>
                {item.catatan_verifikasi && (
                  <p className="mt-2 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
                    <span className="font-semibold text-slate-700">Catatan guru{item.diverifikasi_oleh ? ` (${item.diverifikasi_oleh})` : ""}:</span>{" "}
                    {item.catatan_verifikasi}
                  </p>
                )}
              </li>
            )
          })}
        </ul>
      )}

      <Modal open={!!preview} onClose={tutupPreview} title={preview?.nama || "Lampiran Izin"}>
        {preview && (
          <div className="space-y-3">
            <img src={preview.url} alt={preview.nama || "Lampiran"} className="max-h-[70vh] w-full rounded-xl object-contain bg-slate-50" />
            <div className="flex justify-end">
              <a
                href={preview.url}
                download={preview.nama || "lampiran"}
                className="btn btn-secondary btn-sm"
              >
                Unduh File
              </a>
            </div>
          </div>
        )}
      </Modal>
    </Card>
  )
}
