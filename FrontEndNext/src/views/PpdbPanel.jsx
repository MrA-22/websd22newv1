"use client"

import { useCallback, useEffect, useState } from "react"
import { HiOutlineCheck, HiOutlineTrash, HiOutlineUserAdd, HiOutlineX, HiOutlineClipboardList } from "react-icons/hi"
import { getKelas, getPendaftarPpdb, getPpdbInfo, hapusPendaftarPpdb, jadikanSiswaPpdb, simpanPpdbPengaturan, ubahPendaftarPpdb } from "../lib/api"
import { useQuery } from "../lib/hooks"
import { fieldErrors, tanggal, waLink } from "../lib/format"
import { Badge, Button, Card, ConfirmDialog, EmptyState, ErrorState, Input, Modal, PageHeader, ResponsiveTable, Select, Skeleton, Textarea, useToast } from "../components/ui"

const STATUS = { baru: ["amber", "Baru"], diterima: ["green", "Diterima"], ditolak: ["red", "Ditolak"], didaftarkan: ["indigo", "Sudah jadi siswa"] }

export default function PpdbPanel() {
  const toast = useToast()
  const info = useQuery("/ppdb/info", getPpdbInfo)
  const kelas = useQuery("/kelas", getKelas)

  // ---- pengaturan
  const [cfg, setCfg] = useState(null)
  const [savingCfg, setSavingCfg] = useState(false)
  const [cfgErr, setCfgErr] = useState({})
  useEffect(() => {
    if (info.data && !cfg) setCfg({ buka: !!info.data.buka, tahun: info.data.tahun || "", mulai: info.data.mulai || "", selesai: info.data.selesai || "", info: info.data.info || "" })
  }, [info.data]) // eslint-disable-line react-hooks/exhaustive-deps
  const simpanCfg = async () => {
    setSavingCfg(true); setCfgErr({})
    try { await simpanPpdbPengaturan(cfg); toast.success("Pengaturan PPDB disimpan"); info.refetch() } catch (err) { setCfgErr(fieldErrors(err)); toast.error(err.message) } finally { setSavingCfg(false) }
  }

  // ---- pendaftar
  const [filter, setFilter] = useState("")
  const [rows, setRows] = useState(null)
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(true)
  const muat = useCallback(async () => {
    setLoading(true); setError(null)
    try { setRows(await getPendaftarPpdb(filter)) } catch (err) { setError(err) } finally { setLoading(false) }
  }, [filter])
  useEffect(() => { muat() }, [muat])

  const [putusan, setPutusan] = useState(null) // { row, status }
  const [catatan, setCatatan] = useState("")
  const [siswa, setSiswa] = useState(null) // { row, nisn, id_kelas }
  const [siswaErr, setSiswaErr] = useState({})
  const [hapus, setHapus] = useState(null)
  const [busy, setBusy] = useState(false)

  const simpanPutusan = async () => {
    setBusy(true)
    try { await ubahPendaftarPpdb(putusan.row.id, { status: putusan.status, catatan }); toast.success("Status diperbarui"); setPutusan(null); muat() } catch (err) { toast.error(err.message) } finally { setBusy(false) }
  }
  const jadikan = async () => {
    setBusy(true); setSiswaErr({})
    try {
      await jadikanSiswaPpdb(siswa.row.id, { nisn: siswa.nisn, id_kelas: Number(siswa.id_kelas) })
      toast.success(`${siswa.row.nama} kini tercatat sebagai siswa`); setSiswa(null); muat()
    } catch (err) { setSiswaErr(fieldErrors(err)); toast.error(err.message) } finally { setBusy(false) }
  }
  const hapusRow = async () => {
    setBusy(true)
    try { await hapusPendaftarPpdb(hapus.id); toast.success("Data dihapus"); setHapus(null); muat() } catch (err) { toast.error(err.message) } finally { setBusy(false) }
  }

  const kolom = [
    { key: "nama", header: "Pendaftar", primary: true, render: (r) => (
      <div className="min-w-0"><p className="font-semibold text-slate-900">{r.nama}</p><p className="text-xs text-slate-500">{r.no_daftar} · {r.jenis_kelamin === "L" ? "Laki-laki" : "Perempuan"}</p></div>
    ) },
    { key: "lahir", header: "Lahir", render: (r) => <span>{r.tempat_lahir}, {tanggal(r.tanggal_lahir)}</span> },
    { key: "ortu", header: "Orang tua", render: (r) => (
      <div><p>{r.nama_ortu}</p>{waLink(r.nohp_ortu) ? <a href={waLink(r.nohp_ortu)} target="_blank" rel="noreferrer" className="text-xs font-semibold text-emerald-600 hover:underline">{r.nohp_ortu} · WhatsApp</a> : <span className="text-xs">{r.nohp_ortu}</span>}</div>
    ) },
    { key: "asal", header: "Asal sekolah", render: (r) => r.asal_sekolah || "-" },
    { key: "status", header: "Status", render: (r) => <Badge color={STATUS[r.status]?.[0]}>{STATUS[r.status]?.[1] || r.status}</Badge> },
    { key: "actions", header: "Aksi", align: "right", render: (r) => (
      <div className="flex w-full flex-wrap justify-end gap-2">
        {r.status !== "didaftarkan" && r.status !== "diterima" && <Button size="sm" variant="success" icon={HiOutlineCheck} onClick={() => { setCatatan(r.catatan || ""); setPutusan({ row: r, status: "diterima" }) }}>Terima</Button>}
        {r.status !== "didaftarkan" && r.status !== "ditolak" && <Button size="sm" variant="secondary" icon={HiOutlineX} onClick={() => { setCatatan(r.catatan || ""); setPutusan({ row: r, status: "ditolak" }) }}>Tolak</Button>}
        {r.status === "diterima" && <Button size="sm" icon={HiOutlineUserAdd} onClick={() => { setSiswaErr({}); setSiswa({ row: r, nisn: "", id_kelas: "" }) }}>Jadikan siswa</Button>}
        {r.status !== "didaftarkan" && <Button size="sm" variant="ghost" icon={HiOutlineTrash} className="text-red-600 hover:bg-red-50" aria-label="Hapus" onClick={() => setHapus(r)} />}
      </div>
    ) },
  ]

  return (
    <>
      <PageHeader title="PPDB Online" subtitle="Atur pendaftaran, verifikasi pendaftar, lalu jadikan siswa" />

      <Card className="mb-6 max-w-3xl p-5 sm:p-6">
        <h2 className="mb-4 font-bold text-slate-900">Pengaturan Pendaftaran</h2>
        {!cfg ? <Skeleton className="h-40" /> : (
          <div className="space-y-4">
            <label className="flex items-center gap-2.5 text-sm font-semibold text-slate-800">
              <input type="checkbox" checked={cfg.buka} onChange={(e) => setCfg({ ...cfg, buka: e.target.checked })} className="h-5 w-5 rounded border-slate-300 text-blue-600" />
              Pendaftaran dibuka
            </label>
            <div className="grid gap-4 sm:grid-cols-3">
              <Input label="Tahun ajaran" placeholder="2027/2028" value={cfg.tahun} onChange={(e) => setCfg({ ...cfg, tahun: e.target.value })} error={cfgErr.tahun} />
              <Input label="Buka mulai" type="date" value={cfg.mulai} onChange={(e) => setCfg({ ...cfg, mulai: e.target.value })} error={cfgErr.mulai} />
              <Input label="Ditutup pada" type="date" value={cfg.selesai} onChange={(e) => setCfg({ ...cfg, selesai: e.target.value })} error={cfgErr.selesai} />
            </div>
            <Textarea label="Informasi & persyaratan (tampil di halaman PPDB)" rows={5} value={cfg.info} onChange={(e) => setCfg({ ...cfg, info: e.target.value })} error={cfgErr.info} />
            <p className="text-xs text-slate-500">Pendaftaran hanya menerima data bila saklar aktif <b>dan</b> hari ini berada dalam periode (jika tanggal diisi).</p>
            <div className="flex justify-end"><Button onClick={simpanCfg} loading={savingCfg}>Simpan Pengaturan</Button></div>
          </div>
        )}
      </Card>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-bold text-slate-900">Daftar Pendaftar {rows ? `(${rows.length})` : ""}</h2>
        <select className="input w-auto" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter status">
          <option value="">Semua status</option>
          {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v[1]}</option>)}
        </select>
      </div>
      {error && !rows ? <ErrorState error={error} onRetry={muat} /> : (
        <ResponsiveTable columns={kolom} rows={rows || []} rowKey={(r) => r.id} loading={loading && !rows}
          empty={<EmptyState icon={HiOutlineClipboardList} title="Belum ada pendaftar" />} />
      )}

      <Modal open={!!putusan} onClose={() => setPutusan(null)} size="sm" title={putusan?.status === "diterima" ? "Terima pendaftar" : "Tolak pendaftar"}
        footer={<><Button variant="secondary" onClick={() => setPutusan(null)}>Batal</Button><Button variant={putusan?.status === "diterima" ? "success" : "danger"} onClick={simpanPutusan} loading={busy}>{putusan?.status === "diterima" ? "Terima" : "Tolak"}</Button></>}>
        {putusan && <div className="space-y-3">
          <p className="text-sm text-slate-600"><b>{putusan.row.nama}</b> ({putusan.row.no_daftar})</p>
          <Textarea label="Catatan untuk pendaftar (opsional)" rows={3} value={catatan} onChange={(e) => setCatatan(e.target.value)} hint="Catatan ini terlihat saat orang tua mengecek status." />
        </div>}
      </Modal>

      <Modal open={!!siswa} onClose={() => setSiswa(null)} size="sm" title="Jadikan siswa"
        footer={<><Button variant="secondary" onClick={() => setSiswa(null)}>Batal</Button><Button onClick={jadikan} loading={busy}>Simpan sebagai siswa</Button></>}>
        {siswa && <div className="space-y-4">
          <p className="text-sm text-slate-600">Data <b>{siswa.row.nama}</b> akan dibuatkan sebagai siswa baru.</p>
          <Input label="NISN" required inputMode="numeric" value={siswa.nisn} onChange={(e) => setSiswa({ ...siswa, nisn: e.target.value })} error={siswaErr.nisn} />
          <Select label="Kelas" required value={siswa.id_kelas} onChange={(e) => setSiswa({ ...siswa, id_kelas: e.target.value })} error={siswaErr.id_kelas}>
            <option value="">Pilih kelas</option>
            {(kelas.data || []).map((k) => <option key={k.id_kelas} value={k.id_kelas}>{k.nama_kelas}</option>)}
          </Select>
        </div>}
      </Modal>

      <ConfirmDialog open={!!hapus} onClose={() => setHapus(null)} onConfirm={hapusRow} loading={busy}
        title="Hapus data pendaftar?" message={<>Data <b>{hapus?.nama}</b> akan dihapus permanen.</>} />
    </>
  )
}
