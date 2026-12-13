"use client"

import { useEffect, useState } from "react"
import { HiOutlineRefresh, HiOutlineShieldCheck } from "react-icons/hi"
import { getLogAktivitas } from "../lib/api"
import { tanggal } from "../lib/format"
import { Badge, Button, EmptyState, ErrorState, PageHeader, ResponsiveTable, SearchBox, Select } from "../components/ui"

const OBJEK = ["siswa", "guru", "nilai", "jadwal", "absensi", "kelas", "mapel", "artikel", "pengumuman", "akun", "akun admin", "identitas sekolah", "bobot nilai", "permintaan ganti sandi"]
const WAKTU = { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }
const WARNA = { hapus: "red", "hapus semua": "red", "login gagal": "red", tambah: "green", impor: "green", simpan: "green", login: "slate", ubah: "blue", "naik kelas": "indigo", reset: "amber" }

export default function LogAktivitas() {
  const [objek, setObjek] = useState("")
  const [q, setQ] = useState("")
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(true)

  const muat = async () => {
    setLoading(true)
    setError(null)
    try {
      setData(await getLogAktivitas({ objek, q, limit: 300 }))
    } catch (err) {
      setError(err)
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => { muat() }, [objek, q]) // eslint-disable-line react-hooks/exhaustive-deps

  const kolom = [
    { key: "waktu", header: "Waktu", render: (r) => <span className="whitespace-nowrap">{tanggal(r.waktu, WAKTU)}</span> },
    { key: "pengguna", header: "Pengguna", primary: true, render: (r) => <span className="font-semibold text-slate-900">{r.pengguna || "-"} <span className="font-normal text-slate-400">({r.peran})</span></span> },
    { key: "aksi", header: "Aksi", render: (r) => <Badge color={WARNA[r.aksi] || "slate"}>{r.aksi}</Badge> },
    { key: "objek", header: "Objek" },
    { key: "keterangan", header: "Keterangan", render: (r) => <span className="break-words">{r.keterangan || "-"}</span> },
    { key: "ip", header: "IP", render: (r) => <span className="text-xs text-slate-400">{r.ip}</span> },
  ]

  return (
    <>
      <PageHeader title="Log Aktivitas" subtitle="Riwayat perubahan data dan login (disimpan 180 hari)"
        actions={<Button variant="secondary" size="sm" icon={HiOutlineRefresh} onClick={muat} loading={loading}>Muat ulang</Button>} />

      <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_16rem]">
        <SearchBox value={q} onChange={setQ} placeholder="Cari pengguna atau keterangan..." />
        <select className="input" value={objek} onChange={(e) => setObjek(e.target.value)} aria-label="Filter objek">
          <option value="">Semua objek</option>
          {OBJEK.map((o) => <option key={o} value={o}>{o}</option>)}
        </select>
      </div>

      {error && !data ? <ErrorState error={error} onRetry={muat} /> : (
        <ResponsiveTable columns={kolom} rows={data || []} rowKey={(r) => r.id} loading={loading && !data}
          empty={<EmptyState icon={HiOutlineShieldCheck} title="Belum ada aktivitas tercatat" />} />
      )}
    </>
  )
}
