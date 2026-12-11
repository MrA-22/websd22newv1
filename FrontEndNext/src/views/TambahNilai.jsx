"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { addNilai, getKelas, getMapel, getSiswa } from "../lib/api"
import { useAuth } from "../lib/auth"
import { useQuery } from "../lib/hooks"
import { Button, Card, EmptyState, Input, PageHeader, Select, Skeleton, useToast } from "../components/ui"
import { HiOutlineUserGroup } from "react-icons/hi"

/** Admin: pilih kelas lalu siswa. Guru: otomatis hanya siswa kelas yang diampu (dibatasi juga di server). */
export default function TambahNilai() {
  const { role } = useAuth()
  const toast = useToast()
  const back = role === "guru" ? "/nilaispanel" : "/nilaipanel"

  const siswa = useQuery("/siswa", getSiswa)
  const kelas = useQuery("/kelas", getKelas)
  const mapel = useQuery("/mapel", getMapel)

  const [kelasId, setKelasId] = useState("")
  const [siswaId, setSiswaId] = useState("")
  const [nilai, setNilai] = useState({})
  const [saving, setSaving] = useState(false)

  const kelasList = kelas.data || []
  const siswaList = useMemo(
    () => (siswa.data || []).filter((s) => role === "guru" || !kelasId || String(s.id_kelas) === kelasId),
    [siswa.data, kelasId, role]
  )
  const chosen = siswaList.find((s) => String(s.id_siswa) === siswaId)

  useEffect(() => setSiswaId(""), [kelasId])

  const submit = async (e) => {
    e.preventDefault()
    if (!chosen) return toast.error("Pilih siswa dulu")
    const list = (mapel.data || []).map((m) => ({ id_mapel: m.id_mapel, nilai: nilai[m.id_mapel] ?? "" })).filter((n) => n.nilai !== "")
    if (!list.length) return toast.error("Isi minimal satu nilai")
    if (list.some((n) => Number(n.nilai) < 0 || Number(n.nilai) > 100)) return toast.error("Nilai harus antara 0 sampai 100")

    setSaving(true)
    try {
      const res = await addNilai({ id_siswa: chosen.id_siswa, id_kelas: chosen.id_kelas, nilaiList: list })
      toast.success(`${res.saved} nilai tersimpan${res.skipped?.length ? `, ${res.skipped.length} sudah ada` : ""}`)
      setNilai({})
      setSiswaId("")
      siswa.refetch()
    } catch (err) {
      toast.error(err.message)
    } finally {
      setSaving(false)
    }
  }

  const loading = (siswa.loading && !siswa.data) || (mapel.loading && !mapel.data)

  return (
    <>
      <PageHeader title="Tambah Nilai" subtitle="Input nilai seluruh mata pelajaran untuk satu siswa"
        actions={<Button to={back} variant="secondary" size="sm">Kembali</Button>} />

      <Card className="max-w-3xl p-5 sm:p-6">
        {loading ? <div className="space-y-3">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-12" />)}</div> : !siswaList.length && role === "guru" ? (
          <EmptyState icon={HiOutlineUserGroup} title="Belum ada siswa" text="Anda belum ditetapkan sebagai wali kelas, atau kelas belum memiliki siswa." />
        ) : (
          <form onSubmit={submit} className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              {role === "admin" && (
                <Select label="Kelas" value={kelasId} onChange={(e) => setKelasId(e.target.value)}>
                  <option value="">Semua kelas</option>
                  {kelasList.map((k) => <option key={k.id_kelas} value={k.id_kelas}>{k.nama_kelas}</option>)}
                </Select>
              )}
              <Select label="Siswa" required value={siswaId} onChange={(e) => setSiswaId(e.target.value)} className={role === "guru" ? "sm:col-span-2" : ""}>
                <option value="">Pilih siswa</option>
                {siswaList.map((s) => (
                  <option key={s.id_siswa} value={s.id_siswa} disabled={s.sudah_nilai}>
                    {s.nama_siswa}{role === "admin" && s.kelas ? ` — ${s.kelas.nama_kelas}` : ""}{s.sudah_nilai ? " (sudah dinilai)" : ""}
                  </option>
                ))}
              </Select>
            </div>

            {chosen && (
              <fieldset className="grid gap-4 sm:grid-cols-2">
                <legend className="mb-2 text-sm font-semibold text-slate-700">Nilai {chosen.nama_siswa}</legend>
                {(mapel.data || []).map((m) => (
                  <Input key={m.id_mapel} label={m.mapel} type="number" inputMode="numeric" min="0" max="100" placeholder="0 – 100"
                    value={nilai[m.id_mapel] ?? ""} onChange={(e) => setNilai({ ...nilai, [m.id_mapel]: e.target.value.replace(/\D/g, "").slice(0, 3) })} />
                ))}
              </fieldset>
            )}

            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button to={back} variant="secondary">Selesai</Button>
              <Button type="submit" loading={saving} disabled={!chosen}>Simpan Nilai</Button>
            </div>
            <p className="text-xs text-slate-500">Siswa yang sudah dinilai tidak dapat dipilih lagi — ubah nilainya lewat tombol Edit di halaman Nilai.</p>
          </form>
        )}
      </Card>
    </>
  )
}
