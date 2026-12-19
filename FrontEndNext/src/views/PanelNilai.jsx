"use client"

import { useMemo, useState } from "react"
import { HiOutlineChartBar, HiOutlineDocumentDownload, HiOutlinePencil, HiOutlinePlus, HiOutlineTrash, HiOutlineUpload, HiOutlineUserAdd } from "react-icons/hi"
import { getGuru, getKelas, getMapel, getNilai, resetNilaiKelas, updateKelas, updateNilai } from "../lib/api"
import { useAuth } from "../lib/auth"
import { useQuery } from "../lib/hooks"
import { nilaiColor } from "../lib/format"
import { Badge, Button, Card, ConfirmDialog, EmptyState, ErrorState, Input, Modal, PageHeader, ResponsiveTable, Select, Skeleton, useToast } from "../components/ui"

/** Satu komponen untuk admin & guru. Guru hanya menerima data kelasnya (dibatasi di server). */
export default function PanelNilai() {
  const { role, user } = useAuth()
  const isAdmin = role === "admin"
  const toast = useToast()

  const nilai = useQuery("/nilai", getNilai)
  const kelas = useQuery("/kelas", getKelas)
  const mapel = useQuery("/mapel", getMapel)
  const guru = useQuery("/guru", getGuru, { enabled: isAdmin })

  const [exportKelas, setExportKelas] = useState("all")
  const [exporting, setExporting] = useState("")
  const [edit, setEdit] = useState(null) // { kelas, siswaId, mapel, value }
  const [wali, setWali] = useState(null) // { kelas, guru }
  const [reset, setReset] = useState(null)
  const [busy, setBusy] = useState(false)

  const mapelList = useMemo(() => (mapel.data || []).map((m) => m.mapel), [mapel.data])
  const kelasList = useMemo(
    () => (kelas.data || []).filter((k) => isAdmin || k.wali_kelas === user?.nama_guru),
    [kelas.data, isAdmin, user]
  )

  // Kelompokkan nilai per siswa (kunci = id, bukan nama → aman bila ada nama kembar)
  const students = useMemo(() => {
    const map = new Map()
    for (const n of nilai.data || []) {
      if (!n.siswa) continue
      if (!map.has(n.id_siswa)) map.set(n.id_siswa, { id: n.id_siswa, nama: n.siswa.nama_siswa, kelas_id: n.id_kelas, nilai: {}, ids: {}, rinci: {} })
      const s = map.get(n.id_siswa)
      if (n.mapel) { s.nilai[n.mapel.mapel] = Number(n.nilai); s.ids[n.mapel.mapel] = n.id; s.rinci[n.mapel.mapel] = { tugas: n.tugas, uts: n.uts, uas: n.uas } }
    }
    return [...map.values()].map((s) => {
      const vals = Object.values(s.nilai)
      return { ...s, rata: vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : 0 }
    })
  }, [nilai.data])

  const shownKelas = kelasList.filter((k) => exportKelas === "all" || String(k.id_kelas) === exportKelas)
  const addPath = isAdmin ? "/addnilai" : "/addsnilai"

  const doExport = async (type) => {
    setExporting(type)
    try {
      const mod = await import("../lib/exportNilai")
      const args = { kelasList: shownKelas, students, mapelList }
      await (type === "pdf" ? mod.exportNilaiPDF(args) : mod.exportNilaiWord(args))
    } catch (err) {
      toast.error("Gagal membuat file: " + err.message)
    } finally {
      setExporting("")
    }
  }

  const openEdit = (k) => {
    const first = students.find((s) => String(s.kelas_id) === String(k.id_kelas))
    setEdit({ kelas: k, siswaId: first ? String(first.id) : "", mapel: "", value: "", tugas: "", uts: "", uas: "" })
  }

  const editStudent = edit && students.find((s) => String(s.id) === edit.siswaId)

  const saveEdit = async () => {
    const id = editStudent?.ids[edit.mapel]
    if (!id) return toast.error("Pilih siswa dan mata pelajaran")
    const komponen = ["tugas", "uts", "uas"].some((k) => edit[k] !== "")
    const cek = (v) => v === "" || (Number.isInteger(Number(v)) && Number(v) >= 0 && Number(v) <= 100)
    let payload
    if (komponen) {
      if (!["tugas", "uts", "uas"].every((k) => cek(edit[k]))) return toast.error("Nilai harus bilangan 0–100")
      payload = { rinci: true, tugas: edit.tugas, uts: edit.uts, uas: edit.uas }
    } else {
      if (edit.value === "" || !cek(edit.value)) return toast.error("Nilai harus bilangan 0–100")
      payload = { nilai: Number(edit.value) }
    }
    setBusy(true)
    try {
      const res = await updateNilai(id, payload)
      nilai.setData((d) => d.map((n) => (n.id === id ? { ...n, nilai: res.nilai, tugas: res.tugas, uts: res.uts, uas: res.uas } : n)))
      toast.success("Nilai diperbarui")
      setEdit(null)
    } catch (err) { toast.error(err.message) } finally { setBusy(false) }
  }

  const saveWali = async () => {
    if (!wali.guru) return toast.error("Pilih guru")
    setBusy(true)
    try {
      await updateKelas(wali.kelas.id_kelas, { wali_kelas: wali.guru })
      kelas.refetch()
      toast.success("Wali kelas disimpan")
      setWali(null)
    } catch (err) { toast.error(err.message) } finally { setBusy(false) }
  }

  const doReset = async () => {
    setBusy(true)
    try {
      await resetNilaiKelas(reset.id_kelas)
      nilai.setData((d) => d.filter((n) => String(n.id_kelas) !== String(reset.id_kelas)))
      toast.success("Semua nilai kelas dihapus")
      setReset(null)
    } catch (err) { toast.error(err.message) } finally { setBusy(false) }
  }

  const loading = (nilai.loading && !nilai.data) || (kelas.loading && !kelas.data) || (mapel.loading && !mapel.data)
  const error = nilai.error || kelas.error

  const columnsFor = (k) => [
    { key: "rank", header: "#", className: "w-12 font-semibold", render: (s) => s._rank },
    { key: "nama", header: "Nama", primary: true, render: (s) => <span className="font-semibold text-slate-900">{s.nama}</span> },
    ...mapelList.map((m) => ({ key: m, header: m, align: "center", render: (s) => (s.nilai[m] === undefined ? <span className="text-slate-300">-</span> : <span className={`font-semibold ${nilaiColor(s.nilai[m])}`}>{s.nilai[m]}</span>) })),
    { key: "rata", header: "Rata-rata", align: "center", render: (s) => <Badge color="green">{s.rata}</Badge> },
  ]

  return (
    <>
      <PageHeader title="Nilai Siswa" subtitle={isAdmin ? "Rekap nilai seluruh kelas" : "Rekap nilai kelas yang Anda ampu"}
        actions={<>
          {isAdmin && <Button to="/importsiswa?jenis=nilai" variant="secondary" size="sm" icon={HiOutlineUpload}>Import</Button>}
          <Button to={addPath} size="sm" icon={HiOutlinePlus}>Tambah Nilai</Button>
        </>} />

      {error && !nilai.data ? <Card><ErrorState error={error} onRetry={() => { nilai.refetch(); kelas.refetch() }} /></Card> : loading ? (
        <div className="space-y-4"><Skeleton className="h-16 rounded-2xl" /><Skeleton className="h-72 rounded-2xl" /></div>
      ) : kelasList.length === 0 ? (
        <Card><EmptyState icon={HiOutlineUserAdd} title={isAdmin ? "Belum ada kelas" : "Anda belum menjadi wali kelas"}
          text={isAdmin ? "Tambahkan kelas di menu Data Siswa." : "Hubungi admin untuk ditetapkan sebagai wali kelas."} /></Card>
      ) : (
        <>
          <Card className="mb-5 flex flex-col gap-3 p-4 sm:flex-row sm:items-end">
            <Select label="Tampilkan / export kelas" value={exportKelas} onChange={(e) => setExportKelas(e.target.value)} className="sm:w-60">
              <option value="all">Semua kelas</option>
              {kelasList.map((k) => <option key={k.id_kelas} value={k.id_kelas}>{k.nama_kelas}</option>)}
            </Select>
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" icon={HiOutlineDocumentDownload} loading={exporting === "pdf"} onClick={() => doExport("pdf")}>PDF</Button>
              <Button variant="secondary" size="sm" icon={HiOutlineDocumentDownload} loading={exporting === "docx"} onClick={() => doExport("docx")}>Word</Button>
            </div>
          </Card>

          <div className="space-y-6">
            {shownKelas.map((k) => {
              const rows = students.filter((s) => String(s.kelas_id) === String(k.id_kelas)).sort((a, b) => b.rata - a.rata).map((s, i) => ({ ...s, _rank: i + 1 }))
              return (
                <section key={k.id_kelas}>
                  <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <h2 className="text-lg font-bold text-slate-900">Kelas {k.nama_kelas}</h2>
                      <p className="text-xs text-slate-500">Wali kelas: {k.wali_kelas || "-"} · {rows.length} siswa dinilai</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" variant="soft" icon={HiOutlinePencil} disabled={!rows.length} onClick={() => openEdit(k)}>Edit nilai</Button>
                      {isAdmin && <Button size="sm" variant="secondary" onClick={() => setWali({ kelas: k, guru: k.wali_kelas || "" })}>Set wali</Button>}
                      {isAdmin && <Button size="sm" variant="ghost" icon={HiOutlineTrash} className="text-red-600 hover:bg-red-50" disabled={!rows.length} onClick={() => setReset(k)}>Hapus semua</Button>}
                    </div>
                  </div>
                  <ResponsiveTable columns={columnsFor(k)} rows={rows} rowKey={(s) => s.id}
                    empty={<EmptyState icon={HiOutlineChartBar} title="Belum ada nilai" text="Nilai akan tampil setelah diinput." action={<Button to={addPath} size="sm">Input nilai</Button>} />} />
                </section>
              )
            })}
          </div>
        </>
      )}

      {/* Edit nilai */}
      <Modal open={!!edit} onClose={() => setEdit(null)} title={`Edit Nilai — Kelas ${edit?.kelas.nama_kelas || ""}`} size="sm"
        footer={<><Button variant="secondary" onClick={() => setEdit(null)}>Batal</Button><Button onClick={saveEdit} loading={busy}>Simpan</Button></>}>
        {edit && (
          <div className="space-y-4">
            <Select label="Siswa" value={edit.siswaId} onChange={(e) => setEdit({ ...edit, siswaId: e.target.value, mapel: "", value: "", tugas: "", uts: "", uas: "" })}>
              {students.filter((s) => String(s.kelas_id) === String(edit.kelas.id_kelas)).map((s) => <option key={s.id} value={s.id}>{s.nama}</option>)}
            </Select>
            <Select label="Mata pelajaran" value={edit.mapel}
              onChange={(e) => {
                const r = editStudent?.rinci?.[e.target.value] || {}
                setEdit({ ...edit, mapel: e.target.value, value: String(editStudent?.nilai[e.target.value] ?? ""), tugas: r.tugas == null ? "" : String(r.tugas), uts: r.uts == null ? "" : String(r.uts), uas: r.uas == null ? "" : String(r.uas) })
              }}>
              <option value="">Pilih mata pelajaran</option>
              {Object.keys(editStudent?.nilai || {}).map((m) => <option key={m} value={m}>{m}</option>)}
            </Select>
            <div className="grid grid-cols-3 gap-2">
              {[["tugas", "Tugas"], ["uts", "UTS"], ["uas", "UAS"]].map(([k, l]) => (
                <Input key={k} label={l} type="number" inputMode="numeric" min="0" max="100" value={edit[k]} onChange={(e) => setEdit({ ...edit, [k]: e.target.value })} />
              ))}
            </div>
            <Input label="Nilai akhir (0–100)" type="number" inputMode="numeric" min="0" max="100" value={edit.value} disabled={["tugas", "uts", "uas"].some((k) => edit[k] !== "")}
              hint="Bila salah satu komponen diisi, nilai akhir dihitung otomatis berdasarkan bobot. Kosongkan komponen untuk mengisi nilai akhir langsung."
              onChange={(e) => setEdit({ ...edit, value: e.target.value })} />
          </div>
        )}
      </Modal>

      {/* Set wali kelas */}
      <Modal open={!!wali} onClose={() => setWali(null)} title={`Wali Kelas ${wali?.kelas.nama_kelas || ""}`} size="sm"
        footer={<><Button variant="secondary" onClick={() => setWali(null)}>Batal</Button><Button onClick={saveWali} loading={busy}>Simpan</Button></>}>
        {wali && (
          <Select label="Pilih guru" value={wali.guru} onChange={(e) => setWali({ ...wali, guru: e.target.value })}>
            <option value="">Pilih guru</option>
            {(guru.data || []).map((g) => <option key={g.id_guru} value={g.nama_guru}>{g.nama_guru}</option>)}
          </Select>
        )}
      </Modal>

      <ConfirmDialog open={!!reset} onClose={() => setReset(null)} onConfirm={doReset} loading={busy}
        title="Hapus semua nilai kelas?" message={<>Seluruh nilai siswa kelas <b>{reset?.nama_kelas}</b> akan dihapus permanen. Data siswa tidak ikut terhapus.</>} />
    </>
  )
}
