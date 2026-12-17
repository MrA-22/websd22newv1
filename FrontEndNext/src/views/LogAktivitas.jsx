"use client"

import { useEffect, useState } from "react"
import { HiOutlineExclamation, HiOutlineRefresh, HiOutlineShieldCheck } from "react-icons/hi"
import { bukaKunciAkun, getAkunTerkunci, getLogAktivitas } from "../lib/api"
import { tanggal } from "../lib/format"
import { Badge, Button, Card, EmptyState, ErrorState, PageHeader, ResponsiveTable, SearchBox, Select, useToast } from "../components/ui"

const OBJEK = ["siswa", "guru", "nilai", "jadwal", "absensi", "kelas", "mapel", "artikel", "pengumuman", "akun", "akun admin", "identitas sekolah", "bobot nilai", "permintaan ganti sandi", "kegiatan", "album", "foto album", "prestasi", "fasilitas", "profil sekolah", "ppdb", "berkas ppdb", "whatsapp", "cadangan", "pengaturan akademik", "catatan wali"]
const WAKTU = { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }
const WARNA = { hapus: "red", "hapus semua": "red", "login gagal": "red", tambah: "green", impor: "green", simpan: "green", login: "slate", ubah: "blue", "naik kelas": "indigo", reset: "amber", "kunci akun": "red", "buka kunci": "amber", lihat: "amber", unggah: "green" }

// Akun yang sedang dikunci karena terlalu banyak gagal login, atau mulai mencurigakan (admin bisa membuka kuncinya)
function KeamananLogin() {
  const toast = useToast()
  const [rows, setRows] = useState(null)
  const [busy, setBusy] = useState("")
  const muat = async () => { try { setRows(await getAkunTerkunci()) } catch { setRows([]) } }
  useEffect(() => { muat() }, [])

  const buka = async (kunci) => {
    setBusy(kunci)
    try {
      await bukaKunciAkun(kunci)
      toast.success("Kunci dibuka")
      await muat()
    } catch (err) { toast.error(err.message) } finally { setBusy("") }
  }

  if (!rows?.length) return null
  return (
    <Card className="mb-4 border border-amber-200 bg-amber-50/60 p-4">
      <h2 className="mb-2 flex items-center gap-2 text-sm font-bold text-amber-900"><HiOutlineExclamation className="h-5 w-5" aria-hidden="true" /> Peringatan keamanan login</h2>
      <ul className="space-y-2">
        {rows.map((r) => (
          <li key={r.kunci} className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="text-slate-800">
              <b>{r.pengguna || "(kosong)"}</b> <span className="text-slate-500">({r.portal})</span>{" · "}
              {r.terkunci ? <Badge color="red">Terkunci ± {Math.ceil(r.sisa_detik / 60)} menit</Badge> : <Badge color="amber">{r.gagal} kali gagal</Badge>}
            </span>
            {r.terkunci && <Button size="sm" variant="secondary" loading={busy === r.kunci} onClick={() => buka(r.kunci)}>Buka kunci</Button>}
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-amber-800">Akun dikunci 15 menit setelah 8 kali gagal berturut-turut. Pengguna yang sah bisa menunggu, atau Anda dapat membuka kuncinya.</p>
    </Card>
  )
}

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

      <KeamananLogin />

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
