"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { HiOutlinePencil, HiOutlinePlus, HiOutlineUpload, HiOutlineChatAlt2, HiOutlineTrash, HiOutlineUserGroup } from "react-icons/hi"
import { addKelas, deleteSiswa, getKelas, getSiswa } from "../lib/api"
import { useAuth } from "../lib/auth"
import { useQuery, usePagination } from "../lib/hooks"
import { tanggal, fieldErrors } from "../lib/format"
import CatatanModal from "../components/CatatanModal"
import { Avatar, Badge, Button, ConfirmDialog, EmptyState, ErrorState, Input, Modal, PageHeader, Pagination, ResponsiveTable, SearchBox, useToast } from "../components/ui"

export default function PanelSiswa() {
  const toast = useToast()
  const { role } = useAuth()
  const isAdmin = role === "admin"
  const siswa = useQuery("/siswa", getSiswa)
  const kelas = useQuery("/kelas", getKelas, { enabled: isAdmin })

  const [q, setQ] = useState("")
  const [kelasId, setKelasId] = useState("")
  const [target, setTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [catatan, setCatatan] = useState(null)
  const [kelasOpen, setKelasOpen] = useState(false)
  const [namaKelas, setNamaKelas] = useState("")
  const [kelasError, setKelasError] = useState("")
  const [savingKelas, setSavingKelas] = useState(false)

  const kelasOptions = useMemo(() => {
    if (isAdmin) return kelas.data || []
    const seen = new Map()
    ;(siswa.data || []).forEach((s) => {
      if (s.kelas && !seen.has(s.kelas.id_kelas)) seen.set(s.kelas.id_kelas, s.kelas)
    })
    return [...seen.values()].sort((a, b) => a.nama_kelas.localeCompare(b.nama_kelas))
  }, [isAdmin, kelas.data, siswa.data])

  const rows = useMemo(() => {
    const term = q.trim().toLowerCase()
    return (siswa.data || []).filter((s) =>
      (!kelasId || String(s.id_kelas) === kelasId) &&
      (!term || `${s.nama_siswa} ${s.nisn}`.toLowerCase().includes(term)))
  }, [siswa.data, q, kelasId])

  const pg = usePagination(rows, 10)

  const remove = async () => {
    setDeleting(true)
    try {
      await deleteSiswa(target.id_siswa)
      siswa.setData((d) => d.filter((s) => s.id_siswa !== target.id_siswa))
      toast.success("Data siswa dihapus")
      setTarget(null)
    } catch (err) {
      toast.error(err.message)
    } finally {
      setDeleting(false)
    }
  }

  const saveKelas = async () => {
    setSavingKelas(true)
    setKelasError("")
    try {
      await addKelas({ nama_kelas: namaKelas })
      toast.success("Kelas ditambahkan")
      setKelasOpen(false)
      setNamaKelas("")
      kelas.refetch()
    } catch (err) {
      setKelasError(fieldErrors(err).nama_kelas || err.message)
    } finally {
      setSavingKelas(false)
    }
  }

  const columns = [
    { key: "nama", header: "Siswa", primary: true, render: (s) => (
      <div className="flex items-center gap-3">
        <Avatar src={s.foto_url} name={s.nama_siswa} />
        <div className="min-w-0"><p className="truncate font-semibold text-slate-900">{s.nama_siswa}</p><p className="text-xs text-slate-500">NISN {s.nisn}</p></div>
      </div>
    ) },
    { key: "kelas", header: "Kelas", render: (s) => <Badge color="blue">{s.kelas?.nama_kelas || "-"}</Badge> },
    { key: "lahir", header: "Tanggal lahir", render: (s) => tanggal(s.tgll_siswa) },
    { key: "hp", header: "No. HP orang tua", render: (s) => s.nohp_ortu || "-" },
    { key: "nilai", header: "Nilai", render: (s) => <Badge color={s.sudah_nilai ? "green" : "slate"}>{s.sudah_nilai ? "Sudah" : "Belum"}</Badge> },
    { key: "actions", header: "Aksi", align: "right", render: (s) => (
      <div className="flex w-full justify-end gap-2">
        <Button size="sm" variant="secondary" icon={HiOutlineChatAlt2} aria-label="Catatan" className="flex-1 md:flex-none" onClick={() => setCatatan(s)}>Catatan</Button>
        <Button to={`/ubahsiswa/${s.id_siswa}`} size="sm" variant="soft" icon={HiOutlinePencil} className="flex-1 md:flex-none">Edit</Button>
        {isAdmin && <Button size="sm" variant="danger" icon={HiOutlineTrash} className="flex-1 md:flex-none" onClick={() => setTarget(s)}>Hapus</Button>}
      </div>
    ) },
  ]

  return (
    <>
      <PageHeader title="Data Siswa" subtitle={isAdmin ? "Kelola data siswa dan kelas" : "Siswa di kelas yang Anda ajar — data yang Anda tambahkan juga tampil di admin"}
        actions={<>
          {isAdmin && <Button variant="secondary" size="sm" icon={HiOutlinePlus} onClick={() => setKelasOpen(true)}>Kelas</Button>}
          {isAdmin && <Button to="/importsiswa" variant="secondary" size="sm" icon={HiOutlineUpload}>Import</Button>}
          <Button to="/addsiswa" size="sm" icon={HiOutlinePlus}>Tambah Siswa</Button>
        </>} />

      <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_14rem]">
        <SearchBox value={q} onChange={(v) => { setQ(v); pg.setPage(1) }} placeholder="Cari nama atau NISN..." />
        <select className="input" value={kelasId} onChange={(e) => { setKelasId(e.target.value); pg.setPage(1) }} aria-label="Filter kelas">
          <option value="">Semua kelas</option>
          {kelasOptions.map((k) => <option key={k.id_kelas} value={k.id_kelas}>{k.nama_kelas}</option>)}
        </select>
      </div>

      {siswa.error && !siswa.data ? <ErrorState error={siswa.error} onRetry={siswa.refetch} /> : (
        <>
          <ResponsiveTable columns={columns} rows={pg.slice} rowKey={(s) => s.id_siswa} loading={siswa.loading && !siswa.data}
            empty={<EmptyState icon={HiOutlineUserGroup}
              title={q || kelasId ? "Siswa tidak ditemukan" : isAdmin ? "Belum ada siswa" : "Belum ada siswa di kelas Anda"}
              text={!isAdmin && !q && !kelasId ? "Siswa tampil bila Anda wali kelas atau punya jadwal mengajar di kelas tersebut." : undefined}
              action={!q && !kelasId && <Link href="/addsiswa" className="btn btn-primary btn-sm">Tambah siswa</Link>} />} />
          <Pagination {...pg} onPage={pg.setPage} />
        </>
      )}

      {isAdmin && (
        <>
          <ConfirmDialog open={!!target} onClose={() => setTarget(null)} onConfirm={remove} loading={deleting}
            title="Hapus siswa?" message={<>Data <b>{target?.nama_siswa}</b> beserta nilainya akan dihapus permanen.</>} />

          <Modal open={kelasOpen} onClose={() => setKelasOpen(false)} title="Tambah Kelas" size="sm"
            footer={<><Button variant="secondary" onClick={() => setKelasOpen(false)}>Batal</Button><Button onClick={saveKelas} loading={savingKelas}>Simpan</Button></>}>
            <Input label="Nama kelas" placeholder="Contoh: 1A" value={namaKelas} error={kelasError} autoFocus onChange={(e) => setNamaKelas(e.target.value)} />
          </Modal>
        </>
      )}
      {catatan && <CatatanModal siswa={catatan} onClose={() => setCatatan(null)} />}
    </>
  )
}
