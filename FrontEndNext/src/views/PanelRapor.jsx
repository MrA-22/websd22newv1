"use client"

import { useEffect, useMemo, useState } from "react"
import { HiOutlineDocumentDownload, HiOutlineDocumentText, HiOutlinePencil } from "react-icons/hi"
import { getKelas, getRaporKelas, saveCatatanRapor } from "../lib/api"
import { useAuth } from "../lib/auth"
import { useQuery } from "../lib/hooks"
import { Badge, Button, Card, EmptyState, ErrorState, Modal, PageHeader, ResponsiveTable, Select, Skeleton, Textarea, useToast } from "../components/ui"

const MAKS_CATATAN = 500

/** Satu komponen untuk admin & guru. Guru hanya kelas yang ia wali (dibatasi juga di server). */
export default function PanelRapor() {
  const { role, user } = useAuth()
  const isAdmin = role === "admin"
  const toast = useToast()

  const kelas = useQuery("/kelas", getKelas)
  const kelasList = useMemo(
    () => (kelas.data || []).filter((k) => isAdmin || k.wali_kelas === user?.nama_guru),
    [kelas.data, isAdmin, user]
  )

  const [kelasId, setKelasId] = useState("")
  const [res, setRes] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [reload, setReload] = useState(0)

  const [catatan, setCatatan] = useState(null) // { id, nama, text }
  const [saving, setSaving] = useState(false)
  const [unduh, setUnduh] = useState("") // "" | "semua" | id siswa

  useEffect(() => {
    if (!kelasId && kelasList.length > 0) setKelasId(String(kelasList[0].id_kelas))
  }, [kelasList, kelasId])

  useEffect(() => {
    if (!kelasId) return
    let alive = true
    setLoading(true)
    setError(null)
    setRes(null)
    getRaporKelas(kelasId)
      .then((r) => alive && setRes(r))
      .catch((err) => alive && setError(err))
      .finally(() => alive && setLoading(false))
    return () => { alive = false }
  }, [kelasId, reload])

  const kelasAktif = kelasList.find((k) => String(k.id_kelas) === kelasId)
  const list = res?.data || []

  const download = async (items, filename, tag) => {
    setUnduh(tag)
    try {
      const mod = await import("../lib/exportRapor")
      mod.exportRaporPDF(items, filename)
    } catch (err) {
      toast.error("Gagal membuat PDF: " + err.message)
    } finally {
      setUnduh("")
    }
  }

  const simpanCatatan = async () => {
    setSaving(true)
    try {
      await saveCatatanRapor({ id_siswa: catatan.id, catatan: catatan.text })
      const text = catatan.text.trim()
      setRes((r) => ({ ...r, data: r.data.map((x) => (x.siswa.id_siswa === catatan.id ? { ...x, catatan_wali: text } : x)) }))
      toast.success("Catatan disimpan")
      setCatatan(null)
    } catch (err) {
      toast.error(err.message)
    } finally {
      setSaving(false)
    }
  }

  const columns = [
    { key: "nama", header: "Nama", primary: true, render: (x) => <span className="font-semibold text-slate-900">{x.siswa.nama_siswa}</span> },
    { key: "rata", header: "Rata-rata", align: "center", render: (x) => (x.rata_rata == null ? <span className="text-slate-300">-</span> : <Badge color="green">{x.rata_rata}</Badge>) },
    { key: "rank", header: "Peringkat", align: "center", render: (x) => (x.peringkat ? `${x.peringkat} / ${x.jumlah_dinilai}` : <span className="text-slate-300">-</span>) },
    { key: "hadir", header: "Kehadiran", align: "center", render: (x) => (x.absensi.total ? `${x.absensi.persen_hadir}%` : <span className="text-slate-300">-</span>) },
    { key: "cat", header: "Catatan", align: "center", render: (x) => (x.catatan_wali ? <Badge color="blue">Ada</Badge> : <Badge color="slate">Belum</Badge>) },
    {
      key: "actions", header: "Aksi",
      render: (x) => (
        <span className="inline-flex gap-2">
          <Button variant="secondary" size="sm" icon={HiOutlinePencil}
            onClick={() => setCatatan({ id: x.siswa.id_siswa, nama: x.siswa.nama_siswa, text: x.catatan_wali || "" })}>Catatan</Button>
          <Button variant="secondary" size="sm" icon={HiOutlineDocumentDownload} loading={unduh === String(x.siswa.id_siswa)}
            onClick={() => download([x], `rapor_${x.siswa.nama_siswa.replace(/[^\w-]+/g, "_")}.pdf`, String(x.siswa.id_siswa))}>PDF</Button>
        </span>
      ),
    },
  ]

  const kelasLoading = kelas.loading && !kelas.data

  return (
    <>
      <PageHeader
        title="Rapor Siswa"
        subtitle={isAdmin ? "Cetak rapor dan isi catatan wali kelas" : "Cetak rapor dan isi catatan untuk siswa kelas Anda"}
        actions={list.length > 0 && (
          <Button size="sm" icon={HiOutlineDocumentDownload} loading={unduh === "semua"}
            onClick={() => download(list, `rapor_kelas_${(kelasAktif?.nama_kelas || "kelas").replace(/[^\w-]+/g, "_")}.pdf`, "semua")}>
            Unduh semua kelas (PDF)
          </Button>
        )}
      />

      {kelas.error && !kelas.data ? (
        <Card><ErrorState error={kelas.error} onRetry={kelas.refetch} /></Card>
      ) : kelasLoading ? (
        <div className="space-y-4"><Skeleton className="h-20 rounded-2xl" /><Skeleton className="h-72 rounded-2xl" /></div>
      ) : kelasList.length === 0 ? (
        <Card>
          <EmptyState icon={HiOutlineDocumentText}
            title={isAdmin ? "Belum ada kelas" : "Anda belum menjadi wali kelas"}
            text={isAdmin ? "Tambahkan kelas di menu Data Siswa." : "Rapor dikelola oleh wali kelas. Hubungi admin untuk ditetapkan sebagai wali kelas."} />
        </Card>
      ) : (
        <>
          <Card className="mb-5 flex flex-col gap-3 p-4 sm:flex-row sm:items-end">
            <Select label="Kelas" value={kelasId} onChange={(e) => setKelasId(e.target.value)} className="sm:w-56">
              {kelasList.map((k) => <option key={k.id_kelas} value={k.id_kelas}>{k.nama_kelas}</option>)}
            </Select>
            {res && (
              <p className="text-sm text-slate-600 sm:ml-auto">
                {res.tahun_ajaran || res.semester
                  ? <>Periode: <span className="font-semibold text-slate-900">{res.tahun_ajaran || "-"} · Semester {res.semester || "-"}</span></>
                  : <>Tahun ajaran dan semester belum diisi di <span className="font-semibold">Profil Sekolah</span>; catatan akan tersimpan tanpa periode.</>}
              </p>
            )}
          </Card>

          {error ? (
            <Card><ErrorState error={error} onRetry={() => setReload((n) => n + 1)} /></Card>
          ) : (
            <ResponsiveTable columns={columns} rows={list} rowKey={(x) => x.siswa.id_siswa} loading={loading}
              empty={<EmptyState icon={HiOutlineDocumentText} title="Belum ada siswa di kelas ini" text="Tambahkan siswa di menu Data Siswa terlebih dahulu." />} />
          )}
        </>
      )}

      <Modal open={!!catatan} onClose={() => !saving && setCatatan(null)} title={catatan ? `Catatan wali kelas · ${catatan.nama}` : ""}
        footer={<>
          <Button variant="secondary" onClick={() => setCatatan(null)} disabled={saving}>Batal</Button>
          <Button loading={saving} onClick={simpanCatatan}>Simpan</Button>
        </>}>
        <Textarea label="Catatan" rows={6} maxLength={MAKS_CATATAN} value={catatan?.text || ""}
          onChange={(e) => setCatatan((c) => ({ ...c, text: e.target.value }))}
          hint={`${(catatan?.text || "").length}/${MAKS_CATATAN} karakter · kosongkan lalu simpan untuk menghapus catatan`}
          placeholder="Contoh: Ananda aktif di kelas dan perlu meningkatkan ketelitian dalam mengerjakan soal." />
      </Modal>
    </>
  )
}
