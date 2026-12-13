"use client"

import { useEffect, useState } from "react"
import { getBobot, simpanBobot } from "../lib/api"
import { useQuery } from "../lib/hooks"
import { Button, Card, Input, Skeleton, useToast } from "./ui"

/** Pengaturan bobot nilai akhir: Tugas + UTS + UAS = 100%. */
export default function BobotCard() {
  const toast = useToast()
  const { data, refetch } = useQuery("/bobot-nilai", getBobot)
  const [f, setF] = useState(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => { if (data && !f) setF({ tugas: String(data.tugas), uts: String(data.uts), uas: String(data.uas) }) }, [data]) // eslint-disable-line react-hooks/exhaustive-deps

  const total = f ? (Number(f.tugas) || 0) + (Number(f.uts) || 0) + (Number(f.uas) || 0) : 0
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value.replace(/\D/g, "").slice(0, 3) })

  const simpan = async () => {
    setSaving(true)
    try {
      await simpanBobot({ tugas: Number(f.tugas) || 0, uts: Number(f.uts) || 0, uas: Number(f.uas) || 0 })
      toast.success("Bobot nilai disimpan")
      refetch()
    } catch (err) {
      toast.error(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card className="mt-6 max-w-3xl p-5 sm:p-6">
      <h2 className="font-bold text-slate-900">Bobot Nilai Akhir</h2>
      <p className="mb-4 mt-1 text-sm text-slate-500">
        Dipakai saat guru mengisi nilai Tugas, UTS, dan UAS. Nilai akhir = rata-rata berbobot. Nilai yang sudah tersimpan tidak dihitung ulang.
      </p>
      {!f ? <Skeleton className="h-20" /> : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <Input label="Tugas (%)" inputMode="numeric" value={f.tugas} onChange={set("tugas")} />
            <Input label="UTS (%)" inputMode="numeric" value={f.uts} onChange={set("uts")} />
            <Input label="UAS (%)" inputMode="numeric" value={f.uas} onChange={set("uas")} />
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <p className={`text-sm font-semibold ${total === 100 ? "text-emerald-600" : "text-red-600"}`}>Total: {total}% {total === 100 ? "✓" : "(harus 100%)"}</p>
            <Button onClick={simpan} loading={saving} disabled={total !== 100}>Simpan Bobot</Button>
          </div>
        </>
      )}
    </Card>
  )
}
