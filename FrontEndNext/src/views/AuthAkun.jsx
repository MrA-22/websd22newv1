"use client"

import { useEffect, useMemo, useState } from "react"
import clsx from "clsx"
import { HiOutlineEye, HiOutlineEyeOff, HiOutlineKey, HiOutlinePencil, HiOutlinePlus, HiOutlineRefresh, HiOutlineShieldCheck, HiOutlineTrash, HiOutlineUserGroup, HiOutlineUsers } from "react-icons/hi"
import { addAkunAdmin, deleteAkunAdmin, getAkunAdmin, getAkunGuru, getAkunSiswa, setSandiGuru, setSandiSiswa, updateAkunAdmin } from "../lib/api"
import { useAuth } from "../lib/auth"
import { useQuery, usePagination } from "../lib/hooks"
import { fieldErrors } from "../lib/format"
import { Avatar, Badge, Button, ConfirmDialog, EmptyState, ErrorState, Input, Modal, PageHeader, Pagination, ResponsiveTable, SearchBox, useToast } from "../components/ui"

const ALPHABET = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789"

function randomPassword(length = 8) {
  const buf = new Uint32Array(length)
  crypto.getRandomValues(buf)
  return Array.from(buf, (n) => ALPHABET[n % ALPHABET.length]).join("")
}

const TABS = [
  { key: "admin", label: "Admin", icon: HiOutlineShieldCheck },
  { key: "guru", label: "Guru", icon: HiOutlineUsers },
  { key: "ortu", label: "Orang Tua", icon: HiOutlineUserGroup },
]

function PasswordField({ value, onChange, error, label = "Sandi", hint, autoFocus }) {
  const [show, setShow] = useState(false)
  return (
    <div className="space-y-2">
      <div className="relative">
        <Input label={label} type={show ? "text" : "password"} value={value} error={error} hint={hint} autoFocus={autoFocus}
          autoComplete="new-password" onChange={(e) => onChange(e.target.value)} />
        <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? "Sembunyikan sandi" : "Tampilkan sandi"}
          className="absolute right-3 top-[2.35rem] text-slate-400 hover:text-slate-600">
          {show ? <HiOutlineEyeOff className="h-5 w-5" /> : <HiOutlineEye className="h-5 w-5" />}
        </button>
      </div>
      <Button size="sm" variant="ghost" icon={HiOutlineRefresh} onClick={() => { onChange(randomPassword()); setShow(true) }}>Buat sandi acak</Button>
    </div>
  )
}

function SandiModal({ target, defaultInfo, onClose, onSubmit }) {
  const [password, setPassword] = useState("")
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    setPassword("")
    setError("")
  }, [target])

  const run = async (payload) => {
    setBusy(true)
    setError("")
    try {
      await onSubmit(target, payload)
      onClose()
    } catch (err) {
      setError(fieldErrors(err).password || err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open={!!target} onClose={busy ? () => {} : onClose} title="Atur Sandi" size="sm"
      footer={<>
        <Button variant="secondary" onClick={onClose} disabled={busy}>Batal</Button>
        <Button onClick={() => run({ password })} loading={busy} disabled={!password}>Simpan sandi</Button>
      </>}>
      <p className="mb-4 text-sm text-slate-600">Akun: <b className="text-slate-900">{target?.nama}</b></p>
      <PasswordField value={password} onChange={setPassword} error={error} autoFocus hint="Minimal 6 karakter. Catat dan sampaikan sandi ini kepada pemilik akun." />
      {target?.punya_sandi && (
        <div className="mt-5 border-t border-slate-100 pt-4">
          <p className="mb-2 text-xs text-slate-500">{defaultInfo}</p>
          <Button size="sm" variant="secondary" onClick={() => run({ reset: true })} disabled={busy}>Kembalikan ke sandi awal</Button>
        </div>
      )}
    </Modal>
  )
}

function StatusSandi({ punya }) {
  return punya ? <Badge color="green">Sandi sendiri</Badge> : <Badge color="amber">Sandi awal</Badge>
}

function InfoBox({ children }) {
  return <p className="mb-4 rounded-xl bg-blue-50 px-4 py-3 text-sm leading-relaxed text-blue-800">{children}</p>
}

function AkunAdmin() {
  const toast = useToast()
  const { user } = useAuth()
  const list = useQuery("/akun/admin", getAkunAdmin)
  const [modal, setModal] = useState(null)
  const [form, setForm] = useState({ username: "", password: "" })
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const [target, setTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const openAdd = () => {
    setForm({ username: "", password: "" })
    setErrors({})
    setModal({ mode: "add" })
  }

  const openEdit = (row) => {
    setForm({ username: row.username, password: "" })
    setErrors({})
    setModal({ mode: "edit", row })
  }

  const save = async () => {
    setSaving(true)
    setErrors({})
    try {
      if (modal.mode === "add") {
        await addAkunAdmin({ username: form.username, password: form.password })
        toast.success("Akun admin dibuat")
      } else {
        const body = {}
        if (form.username !== modal.row.username) body.username = form.username
        if (form.password) body.password = form.password
        await updateAkunAdmin(modal.row.id, body)
        toast.success("Akun admin diperbarui")
      }
      setModal(null)
      list.refetch()
    } catch (err) {
      const fe = fieldErrors(err)
      if (Object.keys(fe).length) setErrors(fe)
      else toast.error(err.message)
    } finally {
      setSaving(false)
    }
  }

  const remove = async () => {
    setDeleting(true)
    try {
      await deleteAkunAdmin(target.id)
      list.setData((d) => d.filter((a) => a.id !== target.id))
      toast.success("Akun admin dihapus")
      setTarget(null)
    } catch (err) {
      toast.error(err.message)
    } finally {
      setDeleting(false)
    }
  }

  const columns = [
    { key: "username", header: "Username", primary: true, render: (a) => (
      <div className="flex items-center gap-3">
        <Avatar name={a.username} />
        <span className="font-semibold text-slate-900">{a.username}</span>
        {user?.id === a.id && <Badge color="indigo">Anda</Badge>}
      </div>
    ) },
    { key: "actions", header: "Aksi", align: "right", render: (a) => (
      <div className="flex w-full justify-end gap-2">
        <Button size="sm" variant="soft" icon={HiOutlinePencil} className="flex-1 md:flex-none" onClick={() => openEdit(a)}>Edit</Button>
        <Button size="sm" variant="danger" icon={HiOutlineTrash} className="flex-1 md:flex-none" disabled={user?.id === a.id} onClick={() => setTarget(a)}>Hapus</Button>
      </div>
    ) },
  ]

  return (
    <>
      <div className="mb-4 flex justify-end">
        <Button size="sm" icon={HiOutlinePlus} onClick={openAdd}>Tambah Admin</Button>
      </div>
      {list.error && !list.data ? <ErrorState error={list.error} onRetry={list.refetch} /> : (
        <ResponsiveTable columns={columns} rows={list.data || []} rowKey={(a) => a.id} loading={list.loading && !list.data}
          empty={<EmptyState icon={HiOutlineShieldCheck} title="Belum ada akun admin" />} />
      )}

      <Modal open={!!modal} onClose={saving ? () => {} : () => setModal(null)} title={modal?.mode === "edit" ? "Edit Admin" : "Tambah Admin"} size="sm"
        footer={<>
          <Button variant="secondary" onClick={() => setModal(null)} disabled={saving}>Batal</Button>
          <Button onClick={save} loading={saving}>Simpan</Button>
        </>}>
        <div className="space-y-4">
          <Input label="Username" value={form.username} error={errors.username} autoFocus autoComplete="off"
            onChange={(e) => setForm({ ...form, username: e.target.value })} />
          <PasswordField label={modal?.mode === "edit" ? "Sandi baru" : "Sandi"} value={form.password} error={errors.password}
            hint={modal?.mode === "edit" ? "Kosongkan bila sandi tidak diganti." : "Minimal 6 karakter."}
            onChange={(v) => setForm({ ...form, password: v })} />
        </div>
      </Modal>

      <ConfirmDialog open={!!target} onClose={() => setTarget(null)} onConfirm={remove} loading={deleting}
        title="Hapus akun admin?" message={<>Akun <b>{target?.username}</b> tidak akan bisa login lagi.</>} />
    </>
  )
}

function AkunGuru() {
  const toast = useToast()
  const list = useQuery("/akun/guru", getAkunGuru)
  const [q, setQ] = useState("")
  const [target, setTarget] = useState(null)

  const rows = useMemo(() => {
    const term = q.trim().toLowerCase()
    return (list.data || []).filter((g) => !term || `${g.nama} ${g.nuptk} ${g.mengajar}`.toLowerCase().includes(term))
  }, [list.data, q])
  const pg = usePagination(rows, 10)

  const submit = async (row, payload) => {
    const res = await setSandiGuru(row.id, payload)
    list.setData((d) => d.map((g) => (g.id === row.id ? { ...g, punya_sandi: !!res.punya_sandi } : g)))
    toast.success(res.message)
  }

  const columns = [
    { key: "nama", header: "Guru", primary: true, render: (g) => (
      <div className="flex items-center gap-3">
        <Avatar src={g.foto_url} name={g.nama} />
        <div className="min-w-0"><p className="truncate font-semibold text-slate-900">{g.nama}</p><p className="text-xs text-slate-500">NUPTK {g.nuptk || "-"}</p></div>
      </div>
    ) },
    { key: "mengajar", header: "Mengajar" },
    { key: "status", header: "Status sandi", render: (g) => <StatusSandi punya={g.punya_sandi} /> },
    { key: "actions", header: "Aksi", align: "right", render: (g) => (
      <div className="flex w-full justify-end gap-2">
        <Button size="sm" variant="soft" icon={HiOutlineKey} className="flex-1 md:flex-none" onClick={() => setTarget(g)}>Atur sandi</Button>
      </div>
    ) },
  ]

  return (
    <>
      <InfoBox>Guru login di halaman Login Admin / Guru memakai nama guru atau NUPTK sebagai username. Sebelum sandi diatur, sandi awalnya adalah NUPTK.</InfoBox>
      <SearchBox value={q} onChange={(v) => { setQ(v); pg.setPage(1) }} placeholder="Cari nama, NUPTK, atau mata pelajaran..." className="mb-4" />
      {list.error && !list.data ? <ErrorState error={list.error} onRetry={list.refetch} /> : (
        <>
          <ResponsiveTable columns={columns} rows={pg.slice} rowKey={(g) => g.id} loading={list.loading && !list.data}
            empty={<EmptyState icon={HiOutlineUsers} title={q ? "Guru tidak ditemukan" : "Belum ada guru"} />} />
          <Pagination {...pg} onPage={pg.setPage} />
        </>
      )}
      <SandiModal target={target} onClose={() => setTarget(null)} onSubmit={submit} defaultInfo="Sandi akan kembali menjadi NUPTK guru." />
    </>
  )
}

function AkunOrtu() {
  const toast = useToast()
  const list = useQuery("/akun/siswa", getAkunSiswa)
  const [q, setQ] = useState("")
  const [kelas, setKelas] = useState("")
  const [target, setTarget] = useState(null)

  const kelasOptions = useMemo(() => {
    const seen = new Map()
    ;(list.data || []).forEach((s) => {
      if (s.id_kelas && !seen.has(s.id_kelas)) seen.set(s.id_kelas, s.kelas)
    })
    return [...seen.entries()].sort((a, b) => a[1].localeCompare(b[1]))
  }, [list.data])

  const rows = useMemo(() => {
    const term = q.trim().toLowerCase()
    return (list.data || []).filter((s) =>
      (!kelas || String(s.id_kelas) === kelas) &&
      (!term || `${s.nama} ${s.nisn}`.toLowerCase().includes(term)))
  }, [list.data, q, kelas])
  const pg = usePagination(rows, 10)

  const submit = async (row, payload) => {
    const res = await setSandiSiswa(row.id, payload)
    list.setData((d) => d.map((s) => (s.id === row.id ? { ...s, punya_sandi: !!res.punya_sandi } : s)))
    toast.success(res.message)
  }

  const columns = [
    { key: "nama", header: "Siswa", primary: true, render: (s) => (
      <div className="min-w-0"><p className="truncate font-semibold text-slate-900">{s.nama}</p><p className="text-xs text-slate-500">NISN {s.nisn || "-"}</p></div>
    ) },
    { key: "kelas", header: "Kelas", render: (s) => <Badge color="blue">{s.kelas || "-"}</Badge> },
    { key: "status", header: "Status sandi", render: (s) => <StatusSandi punya={s.punya_sandi} /> },
    { key: "actions", header: "Aksi", align: "right", render: (s) => (
      <div className="flex w-full justify-end gap-2">
        <Button size="sm" variant="soft" icon={HiOutlineKey} className="flex-1 md:flex-none" onClick={() => setTarget(s)}>Atur sandi</Button>
      </div>
    ) },
  ]

  return (
    <>
      <InfoBox>Orang tua login di Portal Orang Tua memakai NISN anak dan sandi. Sebelum sandi diatur, sandi awalnya adalah tanggal lahir anak (format DDMMYYYY). Disarankan mengatur sandi sendiri untuk setiap siswa.</InfoBox>
      <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_14rem]">
        <SearchBox value={q} onChange={(v) => { setQ(v); pg.setPage(1) }} placeholder="Cari nama atau NISN..." />
        <select className="input" value={kelas} onChange={(e) => { setKelas(e.target.value); pg.setPage(1) }} aria-label="Filter kelas">
          <option value="">Semua kelas</option>
          {kelasOptions.map(([id, nama]) => <option key={id} value={id}>{nama}</option>)}
        </select>
      </div>
      {list.error && !list.data ? <ErrorState error={list.error} onRetry={list.refetch} /> : (
        <>
          <ResponsiveTable columns={columns} rows={pg.slice} rowKey={(s) => s.id} loading={list.loading && !list.data}
            empty={<EmptyState icon={HiOutlineUserGroup} title={q || kelas ? "Siswa tidak ditemukan" : "Belum ada siswa"} />} />
          <Pagination {...pg} onPage={pg.setPage} />
        </>
      )}
      <SandiModal target={target} onClose={() => setTarget(null)} onSubmit={submit} defaultInfo="Sandi akan kembali menjadi tanggal lahir anak (DDMMYYYY)." />
    </>
  )
}

export default function AuthAkun() {
  const [tab, setTab] = useState("admin")

  return (
    <>
      <PageHeader title="Auth" subtitle="Kelola akun login admin, guru, dan orang tua murid" />

      <div className="mb-5 inline-flex w-full gap-1 rounded-2xl bg-slate-100 p-1 sm:w-auto" role="tablist">
        {TABS.map((t) => (
          <button key={t.key} role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}
            className={clsx(
              "flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition sm:flex-none",
              tab === t.key ? "bg-white text-blue-700 shadow-sm" : "text-slate-500 hover:text-slate-800"
            )}>
            <t.icon className="h-4 w-4" />
            {t.label}
          </button>
        ))}
      </div>

      {tab === "admin" && <AkunAdmin />}
      {tab === "guru" && <AkunGuru />}
      {tab === "ortu" && <AkunOrtu />}
    </>
  )
}
