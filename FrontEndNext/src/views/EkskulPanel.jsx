"use client"

import { useMemo, useState } from "react"
import clsx from "clsx"
import {
  HiOutlineClock,
  HiOutlineLocationMarker,
  HiOutlinePencil,
  HiOutlinePlus,
  HiOutlineSparkles,
  HiOutlineTrash,
  HiOutlineUser,
} from "react-icons/hi"
import { addEkskul, deleteEkskul, getEkskul, updateEkskul } from "../lib/api"
import { useQuery } from "../lib/hooks"
import { fieldErrors } from "../lib/format"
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

const KATEGORI = ["Kepanduan", "Olahraga", "Seni", "Akademik", "Keagamaan", "Lainnya"]
const WARNA = {
  Kepanduan: "blue",
  Olahraga: "green",
  Seni: "indigo",
  Akademik: "amber",
  Keagamaan: "slate",
  Lainnya: "slate",
}

export default function EkskulPanel() {
  const toast = useToast()
  const { data, loading, error, refetch } = useQuery("/ekskul", getEkskul)
  const [filterKat, setFilterKat] = useState("Semua")
  const [form, setForm] = useState(null)
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const [hapus, setHapus] = useState(null)
  const [busy, setBusy] = useState(false)

  const list = useMemo(() => data || [], [data])
  const filtered = useMemo(
    () => (filterKat === "Semua" ? list : list.filter((e) => e.kategori === filterKat)),
    [list, filterKat]
  )

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  const buka = (item) => {
    setErrors({})
    setForm(
      item
        ? {
            id: item.id,
            nama: item.nama || "",
            kategori: item.kategori || "Kepanduan",
            hari: item.hari || "",
            jam: item.jam || "",
            lokasi: item.lokasi || "",
            pembina: item.pembina || "",
            deskripsi: item.deskripsi || "",
          }
        : {
            nama: "",
            kategori: "Kepanduan",
            hari: "",
            jam: "",
            lokasi: "",
            pembina: "",
            deskripsi: "",
          }
    )
  }

  const simpan = async () => {
    setSaving(true)
    setErrors({})
    try {
      const body = {
        nama: form.nama,
        kategori: form.kategori,
        hari: form.hari,
        jam: form.jam,
        lokasi: form.lokasi,
        pembina: form.pembina,
        deskripsi: form.deskripsi,
      }
      await (form.id ? updateEkskul(form.id, body) : addEkskul(body))
      toast.success(form.id ? "Ekstrakurikuler diperbarui" : "Ekstrakurikuler ditambahkan")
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
      await deleteEkskul(hapus.id)
      toast.success("Ekstrakurikuler dihapus")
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
        title="Ekstrakurikuler"
        subtitle="Kelola daftar kegiatan ekstrakurikuler yang tampil di halaman publik"
        actions={
          <Button size="sm" icon={HiOutlinePlus} onClick={() => buka(null)}>
            Tambah Ekskul
          </Button>
        }
      />

      <div className="mb-4 flex flex-wrap gap-1.5" role="tablist" aria-label="Filter kategori">
        {["Semua", ...KATEGORI].map((k) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={filterKat === k}
            onClick={() => setFilterKat(k)}
            className={clsx(
              "rounded-xl px-3 py-1.5 text-xs font-semibold transition",
              filterKat === k
                ? "bg-blue-600 text-white shadow-sm"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            )}
          >
            {k}
          </button>
        ))}
      </div>

      {error && !data ? (
        <Card><ErrorState error={error} onRetry={refetch} /></Card>
      ) : loading && !data ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => <Skeleton key={i} className="h-44 rounded-2xl" />)}
        </div>
      ) : filtered.length === 0 ? (
        <Card>
          <EmptyState
            icon={HiOutlineSparkles}
            title="Belum ada ekstrakurikuler"
            action={<Button size="sm" onClick={() => buka(null)}>Tambah Ekskul</Button>}
          />
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((item) => (
            <Card key={item.id} className="flex h-full flex-col justify-between p-5">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h2 className="text-base font-bold text-slate-900">{item.nama}</h2>
                  <Badge color={WARNA[item.kategori] || "slate"}>{item.kategori}</Badge>
                </div>
                {item.deskripsi && (
                  <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-slate-600">{item.deskripsi}</p>
                )}
              </div>

              <div className="mt-4 space-y-3 border-t border-slate-100 pt-3">
                <dl className="space-y-1 text-xs text-slate-500">
                  <div className="flex items-center gap-2">
                    <HiOutlineClock className="h-4 w-4 shrink-0 text-blue-600" />
                    <dd>{item.hari}{item.jam ? ` · ${item.jam}` : ""}</dd>
                  </div>
                  {item.lokasi && (
                    <div className="flex items-center gap-2">
                      <HiOutlineLocationMarker className="h-4 w-4 shrink-0 text-blue-600" />
                      <dd>{item.lokasi}</dd>
                    </div>
                  )}
                  {item.pembina && (
                    <div className="flex items-center gap-2">
                      <HiOutlineUser className="h-4 w-4 shrink-0 text-blue-600" />
                      <dd>Pembina: {item.pembina}</dd>
                    </div>
                  )}
                </dl>

                <div className="flex gap-2">
                  <Button size="sm" variant="soft" icon={HiOutlinePencil} onClick={() => buka(item)}>
                    Edit
                  </Button>
                  <Button size="sm" variant="danger" icon={HiOutlineTrash} onClick={() => setHapus(item)}>
                    Hapus
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={!!form}
        onClose={() => !saving && setForm(null)}
        title={form?.id ? "Ubah Ekstrakurikuler" : "Tambah Ekstrakurikuler"}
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
              label="Nama ekstrakurikuler"
              required
              value={form.nama}
              onChange={set("nama")}
              error={errors.nama}
              maxLength={120}
              placeholder="Contoh: Pramuka, Futsal, Klub Sains"
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Select label="Kategori" value={form.kategori} onChange={set("kategori")} error={errors.kategori}>
                {KATEGORI.map((k) => <option key={k} value={k}>{k}</option>)}
              </Select>
              <Input
                label="Hari latihan"
                required
                value={form.hari}
                onChange={set("hari")}
                error={errors.hari}
                maxLength={60}
                placeholder="Contoh: Jumat"
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Jam latihan (opsional)"
                value={form.jam}
                onChange={set("jam")}
                error={errors.jam}
                maxLength={60}
                placeholder="14.30 – 16.30 WITA"
              />
              <Input
                label="Lokasi (opsional)"
                value={form.lokasi}
                onChange={set("lokasi")}
                error={errors.lokasi}
                maxLength={100}
                placeholder="Lapangan Sekolah"
              />
            </div>
            <Input
              label="Pembina / Pelatih (opsional)"
              value={form.pembina}
              onChange={set("pembina")}
              error={errors.pembina}
              maxLength={120}
              placeholder="Nama guru pembina"
            />
            <Textarea
              label="Deskripsi kegiatan (opsional)"
              rows={3}
              value={form.deskripsi}
              onChange={set("deskripsi")}
              error={errors.deskripsi}
              maxLength={1000}
            />
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={!!hapus}
        onClose={() => setHapus(null)}
        onConfirm={hapusItem}
        loading={busy}
        title="Hapus ekstrakurikuler?"
        message={<>Ekstrakurikuler <b>{hapus?.nama}</b> akan dihapus permanen.</>}
      />
    </>
  )
}
