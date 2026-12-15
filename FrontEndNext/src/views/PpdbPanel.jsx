"use client"

import { useEffect, useMemo, useState } from "react"
import clsx from "clsx"
import { HiOutlineChatAlt2, HiOutlineEye, HiOutlineTrash, HiOutlineUserAdd } from "react-icons/hi"
import { ambilBerkasPpdb, deletePpdb, getBerkasPpdb, getIdentitas, getKelas, getPpdbInfo, getPpdbList, getWaStatus, jadikanSiswaPpdb, simpanPengaturanPpdb, simpanWaPengaturan, ubahStatusPpdb, ujiWa } from "../lib/api"
import { useQuery } from "../lib/hooks"
import { fieldErrors, tanggal, waLink } from "../lib/format"
import { STATUS_PPDB, ukuranFile } from "../lib/ppdb"
import { Badge, Button, Card, ConfirmDialog, EmptyState, ErrorState, Input, Modal, PageHeader, ResponsiveTable, Select, Skeleton, Textarea, useToast } from "../components/ui"

const KALIMAT_STATUS = {
  menunggu: "pendaftaran ananda telah kami terima dan sedang menunggu verifikasi.",
  diverifikasi: "berkas pendaftaran ananda telah kami verifikasi.",
  diterima: "selamat, ananda dinyatakan DITERIMA.",
  ditolak: "mohon maaf, ananda belum dapat kami terima.",
}

// Pesan WhatsApp untuk orang tua sesuai status pendaftar (p.status / p.catatan = nilai terbaru)
function pesanPpdb(p, sekolah) {
  const kalimat = KALIMAT_STATUS[p.status] || `status pendaftaran ananda: ${STATUS_PPDB[p.status]?.label || p.status}.`
  const catatan = String(p.catatan || "").trim()
  return [
    `Yth. Orang tua/wali dari ${p.nama},`,
    "",
    `Informasi PPDB${sekolah ? ` ${sekolah}` : ""} (No. ${p.nomor}): ${kalimat}`,
    ...(catatan ? ["", `Catatan: ${catatan}`] : []),
    "",
    `Cek status dan unggah berkas: ${window.location.origin}/ppdb`,
    "Terima kasih.",
  ].join("\n")
}

function urlWa(p, sekolah) {
  const base = waLink(p.hp_ortu)
  return base ? `${base}?text=${encodeURIComponent(pesanPpdb(p, sekolah))}` : ""
}

const FILTER = [["semua", "Semua"], ["menunggu", "Menunggu"], ["diverifikasi", "Terverifikasi"], ["diterima", "Diterima"], ["ditolak", "Ditolak"], ["terdaftar", "Terdaftar"]]
const STATUS_BISA_DIPILIH = ["menunggu", "diverifikasi", "diterima", "ditolak"]

const JENIS_WA = { "ppdb-daftar": "Pendaftaran", "ppdb-status": "Status", "ppdb-siswa": "Jadi siswa", uji: "Uji" }
const WARNA_WA = { terkirim: "green", gagal: "red", dilewati: "slate" }

// Status & pengaturan pengiriman WhatsApp otomatis lewat Fonnte (token diisi di server: FONNTE_TOKEN)
function PanelWhatsApp({ wa }) {
  const toast = useToast()
  const [nomor, setNomor] = useState("")
  const [uji, setUji] = useState(false)
  const [menyimpan, setMenyimpan] = useState(false)
  const d = wa.data
  if (wa.error && !d) return null
  if (!d) return <Skeleton className="mb-5 h-24 rounded-2xl" />

  const ubahOtomatis = async (nilai) => {
    setMenyimpan(true)
    try { await simpanWaPengaturan(nilai); await wa.refetch() } catch (err) { toast.error(err.message) } finally { setMenyimpan(false) }
  }
  const kirimUji = async () => {
    setUji(true)
    try {
      await ujiWa(nomor)
      toast.success("Pesan uji terkirim. Periksa WhatsApp di nomor tersebut.")
    } catch (err) { toast.error(err.message) } finally { setUji(false); wa.refetch() }
  }

  return (
    <Card className="mb-5 space-y-3 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-bold text-slate-900">WhatsApp otomatis (Fonnte)</h2>
        {!d.tersedia ? <Badge color="amber">Belum aktif</Badge> : d.otomatis ? <Badge color="green">Aktif</Badge> : <Badge color="slate">Dimatikan</Badge>}
      </div>
      {!d.tersedia ? (
        <p className="text-sm text-slate-600">
          Daftarkan nomor sekolah di <b>fonnte.com</b>, hubungkan perangkatnya (scan QR), lalu isi variabel <code className="rounded bg-slate-100 px-1">FONNTE_TOKEN</code> di server
          (opsional: <code className="rounded bg-slate-100 px-1">FRONTEND_URL</code> agar pesan memuat tautan situs) dan jalankan ulang API. Sebelum itu, tombol WhatsApp tetap membuka WhatsApp untuk dikirim manual.
        </p>
      ) : (
        <>
          <label className="flex items-start gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={d.otomatis} disabled={menyimpan} onChange={(e) => ubahOtomatis(e.target.checked)} className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600" />
            <span>Kirim pesan otomatis ke orang tua
              <span className="block text-xs text-slate-400">Konfirmasi saat mendaftar, saat status diubah, dan saat dijadikan siswa.</span>
            </span>
          </label>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <Input label="Kirim pesan uji ke nomor" type="tel" inputMode="tel" value={nomor} onChange={(e) => setNomor(e.target.value)} placeholder="081234567890" className="sm:w-64" />
            <Button variant="secondary" loading={uji} disabled={!nomor.trim()} onClick={kirimUji}>Kirim uji</Button>
          </div>
          {d.riwayat?.length > 0 && (
            <div>
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-400">Pesan terakhir</p>
              <ul className="divide-y divide-slate-100 text-sm">
                {d.riwayat.slice(0, 6).map((r, i) => (
                  <li key={i} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
                    <span className="min-w-0 truncate text-slate-700">{JENIS_WA[r.jenis] || r.jenis} · {r.nama && r.nama !== "-" ? `${r.nama} · ` : ""}<span className="text-slate-400">{r.tujuan}</span></span>
                    <span className="flex items-center gap-2">
                      {r.keterangan && <span className="max-w-[16rem] truncate text-xs text-red-600" title={r.keterangan}>{r.keterangan}</span>}
                      <Badge color={WARNA_WA[r.status] || "slate"}>{r.status}</Badge>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </Card>
  )
}

function Pengaturan() {
  const toast = useToast()
  const { data, refetch } = useQuery("/ppdb/info", getPpdbInfo)
  const [f, setF] = useState({ buka: false, tahun: "", info: "" })
  const [terisi, setTerisi] = useState(false)
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (data && !terisi) {
      setF({ buka: !!data.buka, tahun: data.tahun || "", info: data.info || "" })
      setTerisi(true)
    }
  }, [data, terisi])

  const simpan = async () => {
    setSaving(true)
    setErrors({})
    try {
      await simpanPengaturanPpdb(f)
      toast.success(f.buka ? "Pendaftaran dibuka" : "Pengaturan disimpan")
      refetch()
    } catch (err) {
      setErrors(fieldErrors(err))
      toast.error(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card className="mb-5 space-y-4 p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <label className="flex items-center gap-2 text-sm font-semibold text-slate-800">
          <input type="checkbox" checked={f.buka} onChange={(e) => setF((x) => ({ ...x, buka: e.target.checked }))} className="h-5 w-5 rounded border-slate-300 text-blue-600" />
          Pendaftaran dibuka
        </label>
        <Input label="Tahun / periode" value={f.tahun} onChange={(e) => setF((x) => ({ ...x, tahun: e.target.value }))} error={errors.tahun} maxLength={9} placeholder="2027" className="sm:w-40" />
      </div>
      <Textarea label="Informasi untuk calon pendaftar (opsional)" rows={3} value={f.info} onChange={(e) => setF((x) => ({ ...x, info: e.target.value }))} error={errors.info} maxLength={2000}
        hint="Contoh: syarat, jadwal pendaftaran, berkas yang dibawa saat verifikasi." />
      <Button onClick={simpan} loading={saving}>Simpan Pengaturan</Button>
    </Card>
  )
}

export default function PpdbPanel() {
  const toast = useToast()
  const { data, loading, error, refetch } = useQuery("/ppdb", getPpdbList)
  const kelas = useQuery("/kelas", getKelas)
  const [filter, setFilter] = useState("semua")
  const [detail, setDetail] = useState(null) // pendaftar yang dibuka
  const [status, setStatus] = useState("menunggu")
  const [catatan, setCatatan] = useState("")
  const [saving, setSaving] = useState(false)
  const [siswaForm, setSiswaForm] = useState(null) // { id_kelas, nisn }
  const [errors, setErrors] = useState({})
  const [hapus, setHapus] = useState(null)
  const [busy, setBusy] = useState(false)
  const identitas = useQuery("/identitas", getIdentitas, { persist: true })
  const wa = useQuery("/wa/status", getWaStatus)
  const waOtomatis = !!(wa.data?.tersedia && wa.data?.otomatis) // server mengirim sendiri lewat Fonnte
  const [kirimWa, setKirimWa] = useState(true) // buka WhatsApp orang tua setelah status disimpan
  const [berkas, setBerkas] = useState(null) // { daftar_berkas, berkas } milik pendaftar yang dibuka
  const [membuka, setMembuka] = useState("")

  // Muat daftar berkas saat detail pendaftar dibuka
  useEffect(() => {
    if (!detail) { setBerkas(null); return }
    let alive = true
    setBerkas(null)
    getBerkasPpdb(detail.id).then((r) => alive && setBerkas(r)).catch(() => alive && setBerkas({ daftar_berkas: [], berkas: [], gagal: true }))
    return () => { alive = false }
  }, [detail?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  // Berkas hanya bisa diambil dengan token, jadi diunduh lewat fetch lalu dibuka sebagai blob.
  const bukaBerkas = async (kode) => {
    setMembuka(kode)
    const win = window.open("", "_blank") // dibuka sinkron agar tidak diblokir pop-up
    try {
      const { blob, type } = await ambilBerkasPpdb(detail.id, kode)
      const url = URL.createObjectURL(blob)
      if (type.includes("pdf")) {
        win?.close()
        const a = document.createElement("a")
        a.href = url
        a.download = `${kode}-${detail.nomor}.pdf`
        document.body.appendChild(a)
        a.click()
        a.remove()
      } else if (win) {
        win.location.href = url
      } else {
        window.location.href = url
      }
      setTimeout(() => URL.revokeObjectURL(url), 120000)
    } catch (err) {
      win?.close()
      toast.error(err.message)
    } finally {
      setMembuka("")
    }
  }

  const list = data || []
  const hitung = useMemo(() => {
    const c = { semua: list.length }
    for (const p of list) c[p.status] = (c[p.status] || 0) + 1
    return c
  }, [list])
  const tampil = filter === "semua" ? list : list.filter((p) => p.status === filter)

  const buka = (p) => {
    setDetail(p)
    setStatus(p.status === "terdaftar" ? "diterima" : p.status)
    setCatatan(p.catatan || "")
    setSiswaForm(null)
    setErrors({})
  }
  const tutup = () => { if (!saving) { setDetail(null); setSiswaForm(null) } }

  const simpanStatus = async () => {
    if (waOtomatis) {
      setSaving(true)
      setErrors({})
      try {
        const res = await ubahStatusPpdb(detail.id, { status, catatan, kirim_wa: kirimWa })
        if (!res.wa) toast.success("Status diperbarui")
        else if (res.wa.dikirim) toast.success("Status diperbarui dan WhatsApp terkirim ke orang tua.")
        else toast.info(`Status diperbarui, tetapi WhatsApp gagal: ${res.wa.keterangan || "alasan tidak diketahui"}`)
        setDetail(null)
        refetch()
        wa.refetch()
      } catch (err) {
        setErrors(fieldErrors(err))
        toast.error(err.message)
      } finally {
        setSaving(false)
      }
      return
    }
    const tujuan = kirimWa ? urlWa({ ...detail, status, catatan }, identitas.data?.nama_sekolah) : ""
    // Tab WhatsApp dibuka SAAT tombol ditekan (agar tidak diblokir browser); isinya diarahkan setelah status tersimpan.
    const win = tujuan ? window.open("", "_blank") : null
    setSaving(true)
    setErrors({})
    try {
      await ubahStatusPpdb(detail.id, { status, catatan })
      if (!tujuan) {
        toast.success("Status diperbarui")
      } else if (win) {
        win.location.href = tujuan
        toast.success("Status diperbarui. Tekan kirim di WhatsApp untuk mengabari orang tua.")
      } else {
        toast.info("Status diperbarui, tetapi pop-up WhatsApp diblokir browser. Izinkan pop-up atau pakai tombol WhatsApp orang tua.")
      }
      setDetail(null)
      refetch()
    } catch (err) {
      win?.close()
      setErrors(fieldErrors(err))
      toast.error(err.message)
    } finally {
      setSaving(false)
    }
  }

  const jadikanSiswa = async () => {
    setSaving(true)
    setErrors({})
    try {
      const res = await jadikanSiswaPpdb(detail.id, { id_kelas: Number(siswaForm.id_kelas) || 0, nisn: siswaForm.nisn, kirim_wa: waOtomatis && siswaForm.kirim_wa })
      if (res.wa && !res.wa.dikirim) toast.info(`${detail.nama} kini siswa, tetapi WhatsApp gagal: ${res.wa.keterangan || "alasan tidak diketahui"}`)
      else toast.success(`${detail.nama} kini terdaftar sebagai siswa${res.wa?.dikirim ? " dan orang tua sudah dikabari lewat WhatsApp" : ""}`)
      wa.refetch()
      setDetail(null)
      setSiswaForm(null)
      refetch()
    } catch (err) {
      setErrors(fieldErrors(err))
      toast.error(err.message)
    } finally {
      setSaving(false)
    }
  }

  const hapusItem = async () => {
    setBusy(true)
    try {
      await deletePpdb(hapus.id)
      toast.success("Data pendaftar dihapus")
      setHapus(null)
      refetch()
    } catch (err) { toast.error(err.message) } finally { setBusy(false) }
  }

  const waPesan = (p) => urlWa(p, identitas.data?.nama_sekolah)

  const columns = [
    { key: "nomor", header: "No. Pendaftaran", primary: true, render: (p) => <span className="font-mono text-xs font-semibold text-slate-700">{p.nomor}</span> },
    { key: "nama", header: "Nama", render: (p) => <span className="font-semibold text-slate-900">{p.nama}</span> },
    { key: "asal", header: "Asal sekolah", render: (p) => p.asal_sekolah || <span className="text-slate-300">-</span> },
    { key: "dibuat", header: "Mendaftar", render: (p) => tanggal(p.dibuat) },
    { key: "berkas", header: "Berkas", align: "center", render: (p) => (p.jumlah_berkas ? <Badge color="blue">{p.jumlah_berkas} file</Badge> : <span className="text-slate-300">-</span>) },
    { key: "status", header: "Status", render: (p) => <Badge color={STATUS_PPDB[p.status]?.color}>{STATUS_PPDB[p.status]?.label || p.status}</Badge> },
    { key: "aksi", header: "Aksi", render: (p) => <Button size="sm" variant="soft" icon={HiOutlineEye} onClick={() => buka(p)}>Detail</Button> },
  ]

  const baris = (label, nilai) => (
    <div className="flex justify-between gap-4 border-b border-slate-100 py-1.5 text-sm last:border-0">
      <span className="text-slate-500">{label}</span><span className="text-right font-medium text-slate-900">{nilai || "-"}</span>
    </div>
  )

  return (
    <>
      <PageHeader title="PPDB Online" subtitle="Buka pendaftaran, verifikasi pendaftar, lalu jadikan siswa" />
      <Pengaturan />
      <PanelWhatsApp wa={wa} />

      <div className="mb-3 flex flex-wrap gap-2" role="tablist" aria-label="Filter status">
        {FILTER.map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={filter === k} onClick={() => setFilter(k)}
            className={clsx("rounded-full px-3.5 py-1.5 text-xs font-semibold transition", filter === k ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200")}>
            {label} <span className="opacity-70">{hitung[k] || 0}</span>
          </button>
        ))}
      </div>

      {error && !data ? <Card><ErrorState error={error} onRetry={refetch} /></Card> : (
        <ResponsiveTable columns={columns} rows={tampil} rowKey={(p) => p.id} loading={loading && !data}
          empty={<EmptyState title="Belum ada pendaftar" text="Pendaftar dari halaman PPDB akan tampil di sini." />} />
      )}

      <Modal open={!!detail} onClose={tutup} title={detail ? `${detail.nama}` : ""} size="lg"
        footer={detail && (siswaForm ? (
          <>
            <Button variant="secondary" onClick={() => setSiswaForm(null)} disabled={saving}>Kembali</Button>
            <Button icon={HiOutlineUserAdd} onClick={jadikanSiswa} loading={saving}>Jadikan Siswa</Button>
          </>
        ) : (
          <>
            <Button variant="danger" icon={HiOutlineTrash} onClick={() => { setHapus(detail); setDetail(null) }}>Hapus</Button>
            {detail.status === "diterima" && (
              <Button variant="soft" icon={HiOutlineUserAdd} onClick={() => setSiswaForm({ id_kelas: "", nisn: detail.nisn || "", kirim_wa: true })}>Jadikan siswa...</Button>
            )}
            {detail.status !== "terdaftar" && <Button onClick={simpanStatus} loading={saving}>Simpan Status</Button>}
          </>
        ))}>
        {detail && (siswaForm ? (
          <div className="space-y-4">
            <p className="text-sm text-slate-600">Data <b>{detail.nama}</b> akan ditambahkan ke Data Siswa. Pilih kelas dan pastikan NISN terisi.</p>
            <Select label="Kelas" required value={siswaForm.id_kelas} onChange={(e) => setSiswaForm((f) => ({ ...f, id_kelas: e.target.value }))} error={errors.id_kelas}>
              <option value="">Pilih kelas</option>
              {(kelas.data || []).map((k) => <option key={k.id_kelas} value={k.id_kelas}>{k.nama_kelas}</option>)}
            </Select>
            <Input label="NISN" required value={siswaForm.nisn} onChange={(e) => setSiswaForm((f) => ({ ...f, nisn: e.target.value }))} error={errors.nisn} maxLength={20} inputMode="numeric" />
            {waOtomatis && (
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input type="checkbox" checked={!!siswaForm.kirim_wa} onChange={(e) => setSiswaForm((f) => ({ ...f, kirim_wa: e.target.checked }))} className="h-4 w-4 rounded border-slate-300 text-blue-600" />
                Kabari orang tua lewat WhatsApp
              </label>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              {baris("No. pendaftaran", detail.nomor)}
              {baris("Tempat, tanggal lahir", `${detail.tempat_lahir}, ${tanggal(detail.tgl_lahir)}`)}
              {baris("Jenis kelamin", detail.jenis_kelamin === "L" ? "Laki-laki" : "Perempuan")}
              {baris("NISN", detail.nisn)}
              {baris("Alamat", detail.alamat)}
              {baris("Asal sekolah", detail.asal_sekolah)}
              {baris("Orang tua / wali", detail.nama_ortu)}
              {baris("No. HP", detail.hp_ortu)}
            </div>
            <div>
              <p className="mb-1 text-sm font-semibold text-slate-800">Berkas pendukung</p>
              {!berkas ? <p className="text-sm text-slate-400">Memuat...</p> : berkas.gagal ? <p className="text-sm text-red-600">Gagal memuat daftar berkas.</p> : (
                <ul className="space-y-1.5">
                  {berkas.daftar_berkas.map((b) => {
                    const ada = berkas.berkas.find((x) => x.jenis === b.kode)
                    return (
                      <li key={b.kode} className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2 text-sm">
                        <div className="min-w-0">
                          <p className="font-medium text-slate-800">{b.label}{!b.wajib && <span className="font-normal text-slate-400"> (opsional)</span>}</p>
                          <p className={`truncate text-xs ${ada ? "text-emerald-600" : b.wajib ? "text-amber-600" : "text-slate-400"}`}>
                            {ada ? `${ada.mime === "application/pdf" ? "PDF" : "Gambar"} · ${ukuranFile(ada.ukuran)} · ${ada.nama_asli}` : "Belum diunggah"}
                          </p>
                        </div>
                        {ada && <Button size="sm" variant="soft" loading={membuka === b.kode} onClick={() => bukaBerkas(b.kode)}>{ada.mime === "application/pdf" ? "Unduh" : "Lihat"}</Button>}
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
            {waPesan(detail) && (
              <a href={waPesan(detail)} target="_blank" rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-1.5 text-sm font-semibold text-emerald-700 hover:bg-emerald-100">
                <HiOutlineChatAlt2 className="h-4 w-4" aria-hidden="true" /> WhatsApp orang tua
              </a>
            )}
            {detail.status === "terdaftar" ? (
              <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">Pendaftar ini sudah menjadi siswa. Statusnya tidak dapat diubah lagi.</p>
            ) : (
              <>
                <Select label="Status" value={status} onChange={(e) => setStatus(e.target.value)} error={errors.status}>
                  {STATUS_BISA_DIPILIH.map((s) => <option key={s} value={s}>{STATUS_PPDB[s].label}</option>)}
                </Select>
                <Textarea label="Catatan untuk pendaftar (opsional)" rows={3} value={catatan} onChange={(e) => setCatatan(e.target.value)} error={errors.catatan} maxLength={500}
                  hint="Tampil kepada pendaftar saat mengecek status. Contoh: berkas yang perlu dilengkapi atau jadwal daftar ulang." />
                {waLink(detail.hp_ortu) ? (
                  <label className="flex items-start gap-2 text-sm text-slate-700">
                    <input type="checkbox" checked={kirimWa} onChange={(e) => setKirimWa(e.target.checked)} className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600" />
                    {waOtomatis ? (
                      <span>
                        Kirim pemberitahuan WhatsApp otomatis ke orang tua setelah menyimpan
                        <span className="block text-xs text-slate-400">Pesan dikirim langsung oleh sistem sesuai status dan catatan di atas.</span>
                      </span>
                    ) : (
                      <span>
                        Buka WhatsApp orang tua dengan pesan siap kirim setelah menyimpan
                        <span className="block text-xs text-slate-400">Pesan menyesuaikan status dan catatan di atas; Anda tinggal menekan kirim di WhatsApp.</span>
                      </span>
                    )}
                  </label>
                ) : (
                  <p className="text-xs text-slate-400">No. HP orang tua tidak valid, jadi pesan WhatsApp tidak dapat dibuka.</p>
                )}
                {detail.status !== "diterima" && status === "diterima" && (
                  <p className="text-xs text-slate-500">Simpan status “Diterima” dulu, lalu tombol “Jadikan siswa” akan muncul.</p>
                )}
              </>
            )}
          </div>
        ))}
      </Modal>

      <ConfirmDialog open={!!hapus} onClose={() => setHapus(null)} onConfirm={hapusItem} loading={busy}
        title="Hapus data pendaftar?" message={<>Data <b>{hapus?.nama}</b> ({hapus?.nomor}) akan dihapus permanen.</>} />
    </>
  )
}
