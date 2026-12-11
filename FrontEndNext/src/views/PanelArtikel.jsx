"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { HiOutlineExternalLink, HiOutlineNewspaper, HiOutlinePencil, HiOutlinePlus, HiOutlineTrash } from "react-icons/hi"
import { deleteArtikel, getArtikel } from "../lib/api"
import { useQuery, usePagination } from "../lib/hooks"
import { tanggal } from "../lib/format"
import { Button, ConfirmDialog, EmptyState, ErrorState, PageHeader, Pagination, ResponsiveTable, SearchBox, useToast } from "../components/ui"

export default function PanelArtikel() {
  const toast = useToast()
  const artikel = useQuery("/artikel", getArtikel)
  const [q, setQ] = useState("")
  const [target, setTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const rows = useMemo(() => {
    const term = q.trim().toLowerCase()
    return (artikel.data || []).filter((a) => !term || `${a.judul} ${a.penulis}`.toLowerCase().includes(term))
  }, [artikel.data, q])
  const pg = usePagination(rows, 10)

  const remove = async () => {
    setDeleting(true)
    try {
      await deleteArtikel(target.id_artikel)
      artikel.setData((d) => d.filter((a) => a.id_artikel !== target.id_artikel))
      toast.success("Artikel dihapus")
      setTarget(null)
    } catch (err) {
      toast.error(err.message)
    } finally {
      setDeleting(false)
    }
  }

  const columns = [
    { key: "judul", header: "Artikel", primary: true, render: (a) => (
      <div className="flex items-center gap-3">
        {a.foto_url ? <img src={a.foto_url} alt="" loading="lazy" className="h-12 w-16 shrink-0 rounded-lg object-cover" />
          : <span className="flex h-12 w-16 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-400"><HiOutlineNewspaper className="h-5 w-5" /></span>}
        <p className="line-clamp-2 font-semibold text-slate-900">{a.judul}</p>
      </div>
    ) },
    { key: "penulis", header: "Penulis" },
    { key: "tanggal", header: "Tanggal", render: (a) => tanggal(a.tanggal_upload) },
    { key: "actions", header: "Aksi", align: "right", render: (a) => (
      <div className="flex w-full justify-end gap-2">
        <Button to={`/artikel/${a.id_artikel}`} size="sm" variant="ghost" icon={HiOutlineExternalLink} aria-label="Lihat" target="_blank" />
        <Button to={`/ubahartikel/${a.id_artikel}`} size="sm" variant="soft" icon={HiOutlinePencil} className="flex-1 md:flex-none">Edit</Button>
        <Button size="sm" variant="danger" icon={HiOutlineTrash} className="flex-1 md:flex-none" onClick={() => setTarget(a)}>Hapus</Button>
      </div>
    ) },
  ]

  return (
    <>
      <PageHeader title="Artikel" subtitle="Kelola artikel dan berita sekolah"
        actions={<Button to="/addartikel" size="sm" icon={HiOutlinePlus}>Tambah Artikel</Button>} />
      <SearchBox value={q} onChange={(v) => { setQ(v); pg.setPage(1) }} placeholder="Cari judul atau penulis..." className="mb-4" />

      {artikel.error && !artikel.data ? <ErrorState error={artikel.error} onRetry={artikel.refetch} /> : (
        <>
          <ResponsiveTable columns={columns} rows={pg.slice} rowKey={(a) => a.id_artikel} loading={artikel.loading && !artikel.data}
            empty={<EmptyState icon={HiOutlineNewspaper} title={q ? "Artikel tidak ditemukan" : "Belum ada artikel"}
              action={!q && <Link href="/addartikel" className="btn btn-primary btn-sm">Tulis artikel</Link>} />} />
          <Pagination {...pg} onPage={pg.setPage} />
        </>
      )}

      <ConfirmDialog open={!!target} onClose={() => setTarget(null)} onConfirm={remove} loading={deleting}
        title="Hapus artikel?" message={<>Artikel <b>{target?.judul}</b> akan dihapus permanen.</>} />
    </>
  )
}
