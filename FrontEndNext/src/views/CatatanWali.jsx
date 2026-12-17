"use client"

import { useEffect, useMemo, useState } from "react"
import { HiOutlinePencil, HiOutlineClipboardList } from "react-icons/hi"
import { getCatatanWali, getKelas, simpanCatatanWali } from "../lib/api"
import { useAuth } from "../lib/auth"
import { useQuery } from "../lib/hooks"
import { Badge, Button, Card, EmptyState, ErrorState, Modal, PageHeader, ResponsiveTable, Select, Skeleton, Textarea, useToast } from "../components/ui"

const MAKS = 500

/** Catatan wali kelas per siswa (per tahun ajaran & semester); tampil di rapor dan portal orang tua. */
export default function CatatanWali() {
  const { role, user } = useAuth()
  const isAdmin = role === "admin"
  const toast = useToast()
  const kelas = useQuery("/kelas", getKelas)
  const kelasList = useMemo(() => (kelas.data || []).filter((k) => isAdmin || k.wali_kelas === user?.nama_guru), [kelas.data, isAdmin, user])

  const [kelasId, setKelasId] = useState("")
  const [res, setRes] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [reload, setReload] = useState(0)
  const [edit, setEdit] = useState(null) // { id, nama, text }
  const [saving, setSaving] = useState(false)

  useEffect(() => { if (!kelasId && kelasList.length) setKelasId(String(kelasList[0].id_kelas)) }, [kelasList, kelasId])
  useEffect(() => {
    if (!kelasId) return
    let alive = true
    setLoading(true); setError(null); setRes(null)
    getCatatanWali(kelasId).then((r) => alive && setRes(r)).catch((e) => alive && setError(e)).finally(() => alive && setLoading(false))
    return () => { alive = false }
  }, [kelasId, reload])

  const simpan = async () => {
    setSaving(true)
    try {
      await simpanCatatanWali({ id_siswa: edit.id, catatan: edit.text })
      const text = edit.text.trim()
      setRes((r) => ({ ...r, data: r.data.map((x) => (x.id_siswa === edit.id ? { ...x, catatan: text } : x)) }))
      toast.success("Catatan disimpan")
      setEdit(null)
    } catch (err) { toast.error(err.message) } finally { setSaving(false) }
  }

  const columns = [
    { key: "nama", header: "Siswa", primary: true, render: (x) => <span className="font-semibold text-slate-900">{x.nama_siswa}</span> },
    { key: "cat", header: "Catatan", render: (x) => (x.catatan ? <span className="line-clamp-2 text-slate-600">{x.catatan}</span> : <Badge color="slate">Belum diisi</Badge>) },
    { key: "aksi", header: "", render: (x) => <Button size="sm" variant="soft" icon={HiOutlinePencil} onClick={() => setEdit({ id: x.id_siswa, nama: x.nama_siswa, text: x.catatan || "" })}>{x.catatan ? "Ubah" : "Isi"}</Button> },
  ]

  return (
    <>
      <PageHeader title="Catatan Wali Kelas" subtitle="Pesan singkat untuk orang tua tiap siswa; tampil di rapor dan portal orang tua" />
      {kelas.error && !kelas.data ? <Card><ErrorState error={kelas.error} onRetry={kelas.refetch} /></Card> : kelas.loading && !kelas.data ? (
        <Skeleton className="h-40 rounded-2xl" />
      ) : kelasList.length === 0 ? (
        <Card><EmptyState icon={HiOutlineClipboardList} title={isAdmin ? "Belum ada kelas" : "Anda belum menjadi wali kelas"}
          text={isAdmin ? "Tambahkan kelas terlebih dahulu." : "Catatan diisi oleh wali kelas. Hubungi admin untuk ditetapkan sebagai wali kelas."} /></Card>
      ) : (
        <>
          <Card className="mb-4 flex flex-col gap-3 p-4 sm:flex-row sm:items-end">
            <Select label="Kelas" value={kelasId} onChange={(e) => setKelasId(e.target.value)} className="sm:w-56">
              {kelasList.map((k) => <option key={k.id_kelas} value={k.id_kelas}>{k.nama_kelas}</option>)}
            </Select>
            {res && (
              <p className="text-sm text-slate-600 sm:ml-auto">
                Periode: <b className="text-slate-900">{res.periode.tahun_ajaran || "-"} · Semester {res.periode.semester || "-"}</b>
              </p>
            )}
          </Card>
          {res && !res.periode.tahun_ajaran && !res.periode.semester && (
            <p className="mb-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">Tahun ajaran dan semester belum diisi di Profil Sekolah, sehingga catatan tidak terpisah per semester.</p>
          )}
          {error ? <Card><ErrorState error={error} onRetry={() => setReload((n) => n + 1)} /></Card> : (
            <ResponsiveTable columns={columns} rows={res?.data || []} rowKey={(x) => x.id_siswa} loading={loading}
              empty={<EmptyState icon={HiOutlineClipboardList} title="Belum ada siswa di kelas ini" />} />
          )}
        </>
      )}

      <Modal open={!!edit} onClose={() => !saving && setEdit(null)} title={edit ? `Catatan · ${edit.nama}` : ""}
        footer={<><Button variant="secondary" onClick={() => setEdit(null)} disabled={saving}>Batal</Button><Button onClick={simpan} loading={saving}>Simpan</Button></>}>
        {edit && (
          <Textarea label="Catatan untuk orang tua" rows={6} maxLength={MAKS} value={edit.text} onChange={(e) => setEdit({ ...edit, text: e.target.value })}
            hint={`${edit.text.length}/${MAKS} karakter · kosongkan lalu simpan untuk menghapus`}
            placeholder="Contoh: Ananda aktif di kelas dan perlu meningkatkan ketelitian saat mengerjakan soal." />
        )}
      </Modal>
    </>
  )
}
