"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { HiOutlinePencil, HiOutlinePlus, HiOutlineTrash, HiOutlineUpload, HiOutlineUsers } from "react-icons/hi"
import { deleteGuru, getGuru } from "../lib/api"
import { useQuery, usePagination } from "../lib/hooks"
import { Avatar, Badge, Button, ConfirmDialog, EmptyState, ErrorState, PageHeader, Pagination, ResponsiveTable, SearchBox, useToast } from "../components/ui"

export default function PanelGuru() {
  const toast = useToast()
  const guru = useQuery("/guru", getGuru)
  const [q, setQ] = useState("")
  const [target, setTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const rows = useMemo(() => {
    const term = q.trim().toLowerCase()
    return (guru.data || []).filter((g) => !term || `${g.nama_guru} ${g.nuptk} ${g.mengajar}`.toLowerCase().includes(term))
  }, [guru.data, q])
  const pg = usePagination(rows, 10)

  const remove = async () => {
    setDeleting(true)
    try {
      await deleteGuru(target.id_guru)
      guru.setData((d) => d.filter((g) => g.id_guru !== target.id_guru))
      toast.success("Data guru dihapus")
      setTarget(null)
    } catch (err) {
      toast.error(err.message)
    } finally {
      setDeleting(false)
    }
  }

  const columns = [
    { key: "nama", header: "Guru", primary: true, render: (g) => (
      <div className="flex items-center gap-3">
        <Avatar src={g.foto_url} name={g.nama_guru} />
        <div className="min-w-0"><p className="truncate font-semibold text-slate-900">{g.nama_guru}</p><p className="text-xs text-slate-500">NUPTK {g.nuptk}</p></div>
      </div>
    ) },
    { key: "jabatan", header: "Jabatan", render: (g) => <Badge color={g.jabatan === "Kepala Sekolah" ? "indigo" : "slate"}>{g.jabatan}</Badge> },
    { key: "mengajar", header: "Mengajar" },
    { key: "nohp", header: "No. HP", render: (g) => g.nohp_guru || "-" },
    { key: "actions", header: "Aksi", align: "right", render: (g) => (
      <div className="flex w-full justify-end gap-2">
        <Button to={`/ubahguru/${g.id_guru}`} size="sm" variant="soft" icon={HiOutlinePencil} className="flex-1 md:flex-none">Edit</Button>
        <Button size="sm" variant="danger" icon={HiOutlineTrash} className="flex-1 md:flex-none" onClick={() => setTarget(g)}>Hapus</Button>
      </div>
    ) },
  ]

  return (
    <>
      <PageHeader title="Data Guru" subtitle="Kelola data guru dan tenaga pengajar"
        actions={<>
          <Button to="/importsiswa?jenis=guru" variant="secondary" size="sm" icon={HiOutlineUpload}>Import</Button>
          <Button to="/addguru" size="sm" icon={HiOutlinePlus}>Tambah Guru</Button>
        </>} />
      <SearchBox value={q} onChange={(v) => { setQ(v); pg.setPage(1) }} placeholder="Cari nama, NUPTK, atau mata pelajaran..." className="mb-4" />

      {guru.error && !guru.data ? <ErrorState error={guru.error} onRetry={guru.refetch} /> : (
        <>
          <ResponsiveTable columns={columns} rows={pg.slice} rowKey={(g) => g.id_guru} loading={guru.loading && !guru.data}
            empty={<EmptyState icon={HiOutlineUsers} title={q ? "Guru tidak ditemukan" : "Belum ada guru"}
              action={!q && <Link href="/addguru" className="btn btn-primary btn-sm">Tambah guru</Link>} />} />
          <Pagination {...pg} onPage={pg.setPage} />
        </>
      )}

      <ConfirmDialog open={!!target} onClose={() => setTarget(null)} onConfirm={remove} loading={deleting}
        title="Hapus guru?" message={<>Data <b>{target?.nama_guru}</b> beserta jadwal mengajarnya akan dihapus permanen.</>} />
    </>
  )
}
