"use client"

import { useEffect, useMemo, useState } from "react"
import { HiOutlineArrowRight, HiOutlineTrendingUp } from "react-icons/hi"
import { getKelas, getRiwayatKenaikan, getSiswa, kenaikanKelas } from "../lib/api"
import { useQuery } from "../lib/hooks"
import { tanggal } from "../lib/format"
import { Badge, Button, Card, ConfirmDialog, EmptyState, PageHeader, Select, Skeleton, useToast } from "../components/ui"

export default function KenaikanKelas() {
  const toast = useToast()
  const kelas = useQuery("/kelas", getKelas)
  const siswa = useQuery("/siswa", getSiswa)
  const riwayat = useQuery("/kenaikan-kelas/riwayat", getRiwayatKenaikan)

  const [dari, setDari] = useState("")
  const [ke, setKe] = useState("")
  const [dipilih, setDipilih] = useState(new Set())
  const [arsip, setArsip] = useState(true)
  const [konfirmasi, setKonfirmasi] = useState(false)
  const [proses, setProses] = useState(false)

  const kelasList = kelas.data || []
  const anggota = useMemo(() => (siswa.data || []).filter((s) => String(s.id_kelas) === dari), [siswa.data, dari])
  const namaKelas = (id) => kelasList.find((k) => String(k.id_kelas) === String(id))?.nama_kelas || "-"

  // Saat kelas asal berubah, semua siswanya terpilih
  useEffect(() => { setDipilih(new Set(anggota.map((s) => s.id_siswa))) }, [dari, siswa.data]) // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = (id) => setDipilih((p) => { const n = new Set(p); n.has(id) ? n.delete(id) : n.add(id); return n })
  const semua = dipilih.size === anggota.length && anggota.length > 0

  const jalankan = async () => {
    setProses(true)
    try {
      const res = await kenaikanKelas({ dari_kelas_id: Number(dari), ke_kelas_id: Number(ke), id_siswa: [...dipilih], arsipkan_nilai: arsip })
      toast.success(`${res.dipindahkan} siswa dipindahkan ke kelas ${namaKelas(ke)}`)
      setKonfirmasi(false)
      setDari("")
      setKe("")
      siswa.refetch()
      kelas.refetch()
      riwayat.refetch()
    } catch (err) {
      toast.error(err.message)
    } finally {
      setProses(false)
    }
  }

  const siap = dari && ke && dari !== ke && dipilih.size > 0

  return (
    <>
      <PageHeader title="Kenaikan Kelas" subtitle="Pindahkan siswa ke kelas berikutnya sekaligus saat pergantian tahun ajaran" />

      <Card className="mb-5 p-5">
        <div className="grid items-end gap-3 sm:grid-cols-[1fr_auto_1fr]">
          <Select label="Dari kelas" value={dari} onChange={(e) => setDari(e.target.value)}>
            <option value="">Pilih kelas asal</option>
            {kelasList.map((k) => <option key={k.id_kelas} value={k.id_kelas}>{k.nama_kelas} ({k.siswa_count ?? 0} siswa)</option>)}
          </Select>
          <HiOutlineArrowRight className="hidden h-6 w-6 pb-2 text-slate-400 sm:block" />
          <Select label="Ke kelas" value={ke} onChange={(e) => setKe(e.target.value)}
            hint="Untuk siswa yang lulus: buat kelas baru (mis. “Lulus 2026”) di menu Data Siswa, lalu pilih sebagai tujuan.">
            <option value="">Pilih kelas tujuan</option>
            {kelasList.filter((k) => String(k.id_kelas) !== dari).map((k) => <option key={k.id_kelas} value={k.id_kelas}>{k.nama_kelas}</option>)}
          </Select>
        </div>

        {dari && (
          <div className="mt-5">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-sm font-semibold text-slate-700">Siswa yang dipindahkan ({dipilih.size}/{anggota.length})</p>
              <button className="text-sm font-semibold text-blue-600 hover:underline"
                onClick={() => setDipilih(semua ? new Set() : new Set(anggota.map((s) => s.id_siswa)))}>{semua ? "Hapus semua pilihan" : "Pilih semua"}</button>
            </div>
            {siswa.loading && !siswa.data ? <Skeleton className="h-32" /> : anggota.length === 0 ? (
              <EmptyState icon={HiOutlineTrendingUp} title="Kelas ini belum punya siswa" />
            ) : (
              <ul className="grid max-h-72 gap-1.5 overflow-y-auto rounded-xl border border-slate-200 p-2 sm:grid-cols-2">
                {anggota.map((s) => (
                  <li key={s.id_siswa}>
                    <label className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 hover:bg-slate-50">
                      <input type="checkbox" checked={dipilih.has(s.id_siswa)} onChange={() => toggle(s.id_siswa)} className="h-4 w-4 rounded border-slate-300 text-blue-600" />
                      <span className="truncate text-sm text-slate-800">{s.nama_siswa}</span>
                    </label>
                  </li>
                ))}
              </ul>
            )}

            <label className="mt-4 flex items-start gap-2.5 rounded-xl bg-blue-50 p-3 text-sm text-slate-700">
              <input type="checkbox" checked={arsip} onChange={(e) => setArsip(e.target.checked)} className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600" />
              <span><b>Arsipkan nilai lama</b> lalu kosongkan nilai untuk tahun ajaran baru (disarankan). Bila tidak dicentang, nilai tetap ada dan ikut pindah ke kelas baru.</span>
            </label>

            <div className="mt-4 flex justify-end">
              <Button onClick={() => setKonfirmasi(true)} disabled={!siap} icon={HiOutlineTrendingUp}>Pindahkan {dipilih.size} siswa</Button>
            </div>
          </div>
        )}
      </Card>

      <Card className="p-5">
        <h2 className="mb-3 font-bold text-slate-900">Riwayat arsip nilai</h2>
        {riwayat.loading && !riwayat.data ? <Skeleton className="h-16" /> : !riwayat.data?.length ? (
          <p className="text-sm text-slate-500">Belum ada arsip. Arsip muncul setelah kenaikan kelas dengan opsi “Arsipkan nilai lama”.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {riwayat.data.map((r, i) => (
              <li key={i} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                <span className="font-medium text-slate-800">{r.tahun_ajaran || "(tahun ajaran belum diisi)"} · {r.semester || "-"}</span>
                <span className="flex gap-2"><Badge color="blue">{r.siswa} siswa</Badge><Badge color="slate">{r.nilai} nilai</Badge><span className="text-xs text-slate-400">{tanggal(r.diarsipkan)}</span></span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <ConfirmDialog open={konfirmasi} onClose={() => setKonfirmasi(false)} onConfirm={jalankan} loading={proses} danger={false} confirmText="Ya, pindahkan"
        title="Pindahkan siswa?"
        message={<>{dipilih.size} siswa dari kelas <b>{namaKelas(dari)}</b> akan dipindahkan ke kelas <b>{namaKelas(ke)}</b>.{" "}
          {arsip ? "Nilai lama diarsipkan lalu dikosongkan." : "Nilai ikut pindah ke kelas baru."} Tindakan ini tercatat di log aktivitas.</>} />
    </>
  )
}
