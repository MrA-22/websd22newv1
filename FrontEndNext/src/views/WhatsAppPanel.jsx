"use client"

import { useState } from "react"
import { getWaStatus, simpanWaPengaturan, ujiWa } from "../lib/api"
import { useQuery } from "../lib/hooks"
import { tanggal } from "../lib/format"
import { Badge, Button, Card, ErrorState, Input, PageHeader, Skeleton, useToast } from "../components/ui"

const JENIS_WA = { "ppdb-daftar": "PPDB: pendaftaran", "ppdb-status": "PPDB: status", "ppdb-siswa": "PPDB: jadi siswa", "absensi-alfa": "Siswa alfa", pengumuman: "Pengumuman", uji: "Uji" }
const WARNA_WA = { terkirim: "green", gagal: "red", dilewati: "slate" }


function Saklar({ checked, disabled, onChange, judul, ket }) {
  return (
    <label className="flex items-start gap-2 text-sm text-slate-700">
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600" />
      <span>{judul}<span className="block text-xs text-slate-400">{ket}</span></span>
    </label>
  )
}

export default function WhatsAppPanel() {
  const toast = useToast()
  const { data: d, loading, error, refetch } = useQuery("/wa/status", getWaStatus)
  const [nomor, setNomor] = useState("")
  const [uji, setUji] = useState(false)
  const [menyimpan, setMenyimpan] = useState("")

  const ubah = async (kunci, nilai) => {
    setMenyimpan(kunci)
    try { await simpanWaPengaturan({ [kunci]: nilai }); await refetch() } catch (err) { toast.error(err.message) } finally { setMenyimpan("") }
  }
  const kirimUji = async () => {
    setUji(true)
    try {
      await ujiWa(nomor)
      toast.success("Pesan uji terkirim. Periksa WhatsApp di nomor tersebut.")
    } catch (err) { toast.error(err.message) } finally { setUji(false); refetch() }
  }

  return (
    <>
      <PageHeader title="WhatsApp Otomatis" subtitle="Pesan ke orang tua dikirim langsung oleh sistem lewat Fonnte" />

      {error && !d ? <Card><ErrorState error={error} onRetry={refetch} /></Card> : loading && !d ? (
        <Skeleton className="h-64 rounded-2xl" />
      ) : d && (
        <div className="space-y-5">
          <Card className="space-y-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-bold text-slate-900">Status</h2>
              {!d.tersedia ? <Badge color="amber">Belum aktif</Badge> : d.otomatis ? <Badge color="green">Aktif</Badge> : <Badge color="slate">Dimatikan</Badge>}
            </div>

            {!d.tersedia ? (
              <p className="text-sm text-slate-600">
                Daftarkan nomor sekolah di <b>fonnte.com</b>, hubungkan perangkatnya (scan QR), lalu isi variabel <code className="rounded bg-slate-100 px-1">FONNTE_TOKEN</code> di server
                (opsional: <code className="rounded bg-slate-100 px-1">FRONTEND_URL</code> agar pesan memuat tautan situs) dan jalankan ulang API.
              </p>
            ) : (
              <>
                <Saklar checked={d.otomatis} disabled={menyimpan === "otomatis"} onChange={(v) => ubah("otomatis", v)}
                  judul="Kirim pesan otomatis ke orang tua" ket="Saklar utama. Bila dimatikan, tidak ada pesan otomatis yang dikirim." />
                <div className="space-y-3 border-l-2 border-slate-100 pl-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Yang dikirim otomatis</p>
                  <p className="text-sm text-slate-600"><b>PPDB:</b> konfirmasi pendaftaran, perubahan status (kotak centang di Simpan Status), dan saat dijadikan siswa.</p>
                  <Saklar checked={d.absensi} disabled={!d.otomatis || menyimpan === "absensi"} onChange={(v) => ubah("absensi", v)}
                    judul="Kabari orang tua saat siswa tercatat alfa hari ini"
                    ket="Dikirim ±3 menit setelah absensi disimpan, hanya bila status masih alfa (salah klik yang cepat dikoreksi tidak terkirim). Absensi tanggal lampau tidak memicu pesan." />
                  <p className="text-sm text-slate-600"><b>Pengumuman:</b> dicentang per pengumuman di menu Pengumuman (&ldquo;Kirim juga lewat WhatsApp ke orang tua&rdquo;), dikirim bertahap ke semua nomor orang tua yang valid.</p>
                </div>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                  <Input label="Kirim pesan uji ke nomor" type="tel" inputMode="tel" value={nomor} onChange={(e) => setNomor(e.target.value)} placeholder="081234567890" className="sm:w-64" />
                  <Button variant="secondary" loading={uji} disabled={!nomor.trim()} onClick={kirimUji}>Kirim uji</Button>
                </div>
              </>
            )}
          </Card>

          {d.riwayat?.length > 0 && (
            <Card className="p-5">
              <h2 className="mb-2 font-bold text-slate-900">Pesan terakhir</h2>
              <ul className="divide-y divide-slate-100 text-sm">
                {d.riwayat.map((r, i) => (
                  <li key={i} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span className="min-w-0 text-slate-700">
                      <span className="font-medium">{JENIS_WA[r.jenis] || r.jenis}</span>{r.nama && r.nama !== "-" ? ` · ${r.nama}` : ""}
                      <span className="block text-xs text-slate-400">{r.tujuan} · {tanggal(r.waktu, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
                    </span>
                    <span className="flex items-center gap-2">
                      {r.keterangan && <span className="max-w-[16rem] truncate text-xs text-red-600" title={r.keterangan}>{r.keterangan}</span>}
                      <Badge color={WARNA_WA[r.status] || "slate"}>{r.status}</Badge>
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-xs text-slate-400">&ldquo;Terkirim&rdquo; berarti diterima Fonnte untuk diantrikan; status akhir di HP penerima dapat dilihat di dashboard Fonnte.</p>
            </Card>
          )}
        </div>
      )}
    </>
  )
}
