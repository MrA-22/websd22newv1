"use client"

import { useEffect, useState } from "react"
import { getAkademik, simpanSemester, simpanSkala } from "../lib/api"
import { useQuery } from "../lib/hooks"
import { fieldErrors } from "../lib/format"
import { Button, Card, Input, Skeleton, Textarea, useToast } from "./ui"

/** Tanggal semester (untuk rekap absensi per semester) dan skala predikat + deskripsi capaian (untuk rapor). */
export default function AkademikCards() {
  const toast = useToast()
  const { data, refetch } = useQuery("/akademik", getAkademik)
  const [sem, setSem] = useState(null)
  const [sk, setSk] = useState(null)
  const [errSem, setErrSem] = useState({})
  const [errSk, setErrSk] = useState({})
  const [saving, setSaving] = useState("")

  useEffect(() => {
    if (data && !sem) {
      setSem({ mulai: data.semester_mulai || "", akhir: data.semester_akhir || "" })
      setSk({ a: String(data.skala.a), b: String(data.skala.b), c: String(data.skala.c), da: data.deskripsi.a, db: data.deskripsi.b, dc: data.deskripsi.c, dd: data.deskripsi.d })
    }
  }, [data]) // eslint-disable-line react-hooks/exhaustive-deps

  const simpanSem = async () => {
    setSaving("sem"); setErrSem({})
    try { await simpanSemester(sem); toast.success("Tanggal semester disimpan"); refetch() } catch (err) { setErrSem(fieldErrors(err)); toast.error(err.message) } finally { setSaving("") }
  }
  const simpanSk = async () => {
    setSaving("sk"); setErrSk({})
    try {
      await simpanSkala({ a: Number(sk.a) || 0, b: Number(sk.b) || 0, c: Number(sk.c) || 0, deskripsi: { a: sk.da, b: sk.db, c: sk.dc, d: sk.dd } })
      toast.success("Skala predikat disimpan"); refetch()
    } catch (err) { setErrSk(fieldErrors(err)); toast.error(err.message) } finally { setSaving("") }
  }
  const angka = (k) => (e) => setSk({ ...sk, [k]: e.target.value.replace(/\D/g, "").slice(0, 3) })
  const teks = (k) => (e) => setSk({ ...sk, [k]: e.target.value })

  return (
    <>
      <Card className="mt-6 max-w-3xl p-5 sm:p-6">
        <h2 className="font-bold text-slate-900">Tanggal Semester</h2>
        <p className="mb-4 mt-1 text-sm text-slate-500">Dipakai untuk rekap absensi per semester (guru) dan ringkasan kehadiran semester di portal orang tua serta rapor.</p>
        {!sem ? <Skeleton className="h-16" /> : (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="Mulai" type="date" value={sem.mulai} onChange={(e) => setSem({ ...sem, mulai: e.target.value })} error={errSem.mulai} />
              <Input label="Berakhir" type="date" value={sem.akhir} min={sem.mulai} onChange={(e) => setSem({ ...sem, akhir: e.target.value })} error={errSem.akhir} />
            </div>
            <div className="mt-4 flex justify-end"><Button onClick={simpanSem} loading={saving === "sem"}>Simpan Tanggal</Button></div>
          </>
        )}
      </Card>

      <Card className="mt-6 max-w-3xl p-5 sm:p-6">
        <h2 className="font-bold text-slate-900">Skala Predikat & Deskripsi Capaian</h2>
        <p className="mb-4 mt-1 text-sm text-slate-500">Tampil di rapor dan portal orang tua. Predikat D berlaku untuk nilai di bawah batas C. Kosongkan deskripsi untuk memakai teks bawaan.</p>
        {!sk ? <Skeleton className="h-40" /> : (
          <>
            <div className="grid gap-4 sm:grid-cols-3">
              <Input label="Predikat A bila nilai ≥" inputMode="numeric" value={sk.a} onChange={angka("a")} error={errSk.a} />
              <Input label="Predikat B bila nilai ≥" inputMode="numeric" value={sk.b} onChange={angka("b")} />
              <Input label="Predikat C bila nilai ≥" inputMode="numeric" value={sk.c} onChange={angka("c")} />
            </div>
            <div className="mt-4 space-y-3">
              {[["da", "A", "a"], ["db", "B", "b"], ["dc", "C", "c"], ["dd", "D", "d"]].map(([k, p, kk]) => (
                <Textarea key={k} label={`Deskripsi predikat ${p}`} rows={2} maxLength={200} value={sk[k]} onChange={teks(k)}
                  error={errSk[`deskripsi_${kk}`]} placeholder={data?.bawaan?.[kk]} />
              ))}
            </div>
            <div className="mt-4 flex justify-end"><Button onClick={simpanSk} loading={saving === "sk"}>Simpan Skala</Button></div>
          </>
        )}
      </Card>
    </>
  )
}
