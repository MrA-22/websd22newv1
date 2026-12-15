"use client"

import { useCallback, useEffect, useState } from "react"
import { HiOutlineTrash } from "react-icons/hi"
import { addCatatan, deleteCatatan, getCatatan } from "../lib/api"
import { useAuth } from "../lib/auth"
import { tanggal } from "../lib/format"
import { Button, Modal, Skeleton, Textarea, useToast } from "./ui"

const WAKTU = { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }

/** Catatan wali kelas/guru untuk seorang siswa — dapat dibaca orang tua di portalnya. */
export default function CatatanModal({ siswa, onClose }) {
  const toast = useToast()
  const { role, user } = useAuth()
  const [list, setList] = useState(null)
  const [isi, setIsi] = useState("")
  const [saving, setSaving] = useState(false)

  const muat = useCallback(async () => {
    try { setList(await getCatatan(siswa.id_siswa)) } catch (err) { toast.error(err.message); setList([]) }
  }, [siswa.id_siswa]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { muat() }, [muat])

  const kirim = async () => {
    setSaving(true)
    try { await addCatatan({ id_siswa: siswa.id_siswa, isi }); setIsi(""); toast.success("Catatan disimpan"); await muat() } catch (err) { toast.error(err.message) } finally { setSaving(false) }
  }
  const hapus = async (c) => { try { await deleteCatatan(c.id); await muat() } catch (err) { toast.error(err.message) } }
  const boleh = (c) => role === "admin" || (c.peran === "guru" && c.dibuat_oleh === user?.nama_guru)

  return (
    <Modal open onClose={onClose} title={`Catatan — ${siswa.nama_siswa}`}
      footer={<Button variant="secondary" onClick={onClose}>Tutup</Button>}>
      <div className="space-y-4">
        <div className="space-y-2">
          <Textarea label="Catatan baru untuk orang tua" rows={3} value={isi} maxLength={1000} onChange={(e) => setIsi(e.target.value)}
            placeholder="Mis. perkembangan belajar, sikap di kelas, atau hal yang perlu didukung di rumah." />
          <Button size="sm" onClick={kirim} loading={saving} disabled={!isi.trim()}>Simpan catatan</Button>
        </div>
        <div className="border-t border-slate-100 pt-3">
          {!list ? <Skeleton className="h-16" /> : list.length === 0 ? <p className="text-sm text-slate-500">Belum ada catatan.</p> : (
            <ul className="space-y-3">
              {list.map((c) => (
                <li key={c.id} className="rounded-xl bg-slate-50 p-3">
                  <p className="whitespace-pre-line break-words text-sm text-slate-700">{c.isi}</p>
                  <div className="mt-1.5 flex items-center justify-between text-xs text-slate-400">
                    <span>{c.dibuat_oleh} · {tanggal(c.dibuat, WAKTU)}</span>
                    {boleh(c) && <button onClick={() => hapus(c)} aria-label="Hapus catatan" className="rounded p-1 text-red-500 hover:bg-red-50"><HiOutlineTrash className="h-4 w-4" /></button>}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Modal>
  )
}
