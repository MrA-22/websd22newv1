"use client"

import { useMemo, useState } from "react"
import {
  HiOutlineDocumentDownload,
  HiOutlineDocumentText,
  HiOutlinePaperClip,
  HiOutlinePencil,
  HiOutlinePlus,
  HiOutlineTrash,
  HiOutlineUpload,
  HiOutlineX,
} from "react-icons/hi"
import { addDokumen, deleteDokumen, getDokumen, unduhDokumenUrl, updateDokumen } from "../lib/api"
import { useQuery } from "../lib/hooks"
import { fieldErrors, tanggal } from "../lib/format"
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Input,
  Modal,
  PageHeader,
  Select,
  Skeleton,
  Textarea,
  useToast,
} from "../components/ui"

const KATEGORI = ["Akademik", "PPDB", "Kesiswaan", "Ekstrakurikuler", "Umum"]
const WARNA = {
  Akademik: "amber",
  PPDB: "blue",
  Kesiswaan: "indigo",
  Ekstrakurikuler: "green",
  Umum: "slate",
}

export default function DokumenPanel() {
  const toast = useToast()
  const { data, loading, error, refetch } = useQuery("/dokumen", getDokumen)
  const [form, setForm] = useState(null)
  const [file, setFile] = useState(null)
  const [hapusFile, setHapusFile] = useState(false)
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const [hapus, setHapus] = useState(null)
  const [busy, setBusy] = useState(false)

  const list = useMemo(() => data || [], [data])
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  const buka = (doc) => {
    setErrors({})
    setFile(null)
    setHapusFile(false)
    if (doc) {
      const isiTeks = doc.isi_teks ?? (Array.isArray(doc.isi) ? doc.isi.join("\n") : "")
      setForm({
        id: doc.id,
        judul: doc.judul || "",
        kategori: doc.kategori || "Akademik",
        deskripsi: doc.deskripsi || "",
        isi_teks: isiTeks,
        nama_file: doc.nama_file || "",
        ada_file: Boolean(doc.ada_file),
      })
    } else {
      setForm({
        judul: "",
        kategori: "Akademik",
        deskripsi: "",
        isi_teks: "",
        nama_file: "",
        ada_file: false,
      })
    }
  }

  const simpan = async () => {
    setSaving(true)
    setErrors({})
    try {
      const fd = new FormData()
      fd.append("judul", form.judul)
      fd.append("kategori", form.kategori)
      fd.append("deskripsi", form.deskripsi)
      fd.append("isi_teks", form.isi_teks)
      if (hapusFile) fd.append("hapus_file", "1")
      if (file) fd.append("file", file)

      await (form.id ? updateDokumen(form.id, fd) : addDokumen(fd))
      toast.success(form.id ? "Dokumen diperbarui" : "Dokumen ditambahkan")
      setForm(null)
      refetch()
    } catch (err) {
      setErrors(fieldErrors(err))
      toast.error(err.message)
    } finally {
      setSaving(false)
    }
  }

  const hapusItem = async () => {
    setBusy(true)
    try {
      await deleteDokumen(hapus.id)
      toast.success("Dokumen dihapus")
      setHapus(null)
      refetch()
    } catch (err) {
      toast.error(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <PageHeader
        title="Pusat Unduhan Dokumen"
        subtitle="Unggah file PDF/Word/Excel resmi atau tulis ringkasan dokumen untuk diunduh pengunjung"
        actions={
          <Button size="sm" icon={HiOutlinePlus} onClick={() => buka(null)}>
            Tambah Dokumen
          </Button>
        }
      />

      {error && !data ? (
        <Card><ErrorState error={error} onRetry={refetch} /></Card>
      ) : loading && !data ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-40 rounded-2xl" />)}
        </div>
      ) : list.length === 0 ? (
        <Card>
          <EmptyState
            icon={HiOutlineDocumentText}
            title="Belum ada dokumen unduhan"
            action={<Button size="sm" onClick={() => buka(null)}>Tambah Dokumen</Button>}
          />
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {list.map((doc) => (
            <Card key={doc.id} className="flex flex-col justify-between gap-4 p-5">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge color={WARNA[doc.kategori] || "slate"}>{doc.kategori}</Badge>
                    {doc.ada_file ? (
                      <Badge color="green">File {doc.format || "Terunggah"}</Badge>
                    ) : (
                      <Badge color="blue">PDF Otomatis</Badge>
                    )}
                  </div>
                  <span className="text-xs text-slate-400">
                    Diperbarui {tanggal(doc.diperbarui)}
                  </span>
                </div>

                <h2 className="mt-2.5 text-base font-bold text-slate-900">{doc.judul}</h2>
                {doc.deskripsi && (
                  <p className="mt-1 line-clamp-2 text-sm text-slate-600">{doc.deskripsi}</p>
                )}
                {doc.nama_file && (
                  <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                    <HiOutlinePaperClip className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{doc.nama_file} ({doc.ukuran})</span>
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                <div className="flex gap-2">
                  <Button size="sm" variant="soft" icon={HiOutlinePencil} onClick={() => buka(doc)}>
                    Edit
                  </Button>
                  <Button size="sm" variant="danger" icon={HiOutlineTrash} onClick={() => setHapus(doc)}>
                    Hapus
                  </Button>
                </div>
                {doc.ada_file && (
                  <a
                    href={unduhDokumenUrl(doc.id)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline"
                  >
                    <HiOutlineDocumentDownload className="h-4 w-4" /> Unduh File
                  </a>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={!!form}
        onClose={() => !saving && setForm(null)}
        title={form?.id ? "Ubah Dokumen" : "Tambah Dokumen"}
        footer={
          <>
            <Button variant="secondary" onClick={() => setForm(null)} disabled={saving}>Batal</Button>
            <Button onClick={simpan} loading={saving}>Simpan</Button>
          </>
        }
      >
        {form && (
          <div className="space-y-4">
            <Input
              label="Judul dokumen"
              required
              value={form.judul}
              onChange={set("judul")}
              error={errors.judul}
              maxLength={160}
              placeholder="Contoh: Kalender Pendidikan TA 2027/2028"
            />
            <Select label="Kategori" value={form.kategori} onChange={set("kategori")} error={errors.kategori}>
              {KATEGORI.map((k) => <option key={k} value={k}>{k}</option>)}
            </Select>
            <Textarea
              label="Deskripsi singkat (opsional)"
              rows={2}
              value={form.deskripsi}
              onChange={set("deskripsi")}
              error={errors.deskripsi}
              maxLength={1000}
              placeholder="Ringkasan singkat isi dokumen untuk pengunjung."
            />

            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                Unggah File Dokumen (opsional, maks 10 MB)
              </label>
              <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-sm text-slate-600 transition hover:border-blue-400 hover:bg-blue-50/40">
                <HiOutlineUpload className="h-5 w-5 shrink-0 text-blue-600" />
                <span className="min-w-0 flex-1 truncate">
                  {file ? file.name : "Pilih file PDF, Word (.doc/.docx), Excel (.xls/.xlsx), atau gambar…"}
                </span>
                <input
                  type="file"
                  className="hidden"
                  accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.jpg,.jpeg,.png,.webp"
                  onChange={(e) => {
                    const picked = e.target.files?.[0] || null
                    setFile(picked)
                    if (picked) setHapusFile(false)
                  }}
                />
              </label>

              {form.ada_file && !file && !hapusFile && (
                <div className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                  <span className="flex items-center gap-1.5 truncate">
                    <HiOutlinePaperClip className="h-4 w-4 shrink-0" />
                    File terpasang: <b>{form.nama_file}</b>
                  </span>
                  <button
                    type="button"
                    onClick={() => setHapusFile(true)}
                    className="inline-flex items-center gap-1 font-semibold text-red-600 hover:underline"
                  >
                    <HiOutlineX className="h-3.5 w-3.5" /> Hapus file
                  </button>
                </div>
              )}
              {errors.file && <p className="mt-1 text-xs text-red-600">{errors.file}</p>}
            </div>

            <Textarea
              label="Isi Poin / Ringkasan PDF Otomatis"
              rows={5}
              value={form.isi_teks}
              onChange={set("isi_teks")}
              error={errors.isi_teks}
              maxLength={10000}
              hint="Satu poin per baris. Jika Anda tidak mengunggah file, sistem otomatis membuatkan file PDF resmi dari teks ini."
              placeholder={"1. Poin pertama...\n2. Poin kedua..."}
            />
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={!!hapus}
        onClose={() => setHapus(null)}
        onConfirm={hapusItem}
        loading={busy}
        title="Hapus dokumen?"
        message={<>Dokumen <b>{hapus?.judul}</b> akan dihapus permanen.</>}
      />
    </>
  )
}
