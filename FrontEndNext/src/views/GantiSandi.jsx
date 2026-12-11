"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { motion } from "framer-motion"
import { HiOutlineCheckCircle, HiOutlineClock, HiOutlineEye, HiOutlineEyeOff, HiOutlineKey } from "react-icons/hi"
import { gantiSandiOrtu, mintaGantiSandi, statusGantiSandi } from "../lib/api"
import { fieldErrors } from "../lib/format"
import { Button, Input, Spinner } from "../components/ui"

const STORE_KEY = "sd22_pwreq"

function readStore() {
  try {
    const raw = localStorage.getItem(STORE_KEY)
    const v = raw ? JSON.parse(raw) : null
    return v?.nisn && v?.token ? v : null
  } catch {
    return null
  }
}

function writeStore(v) {
  try {
    if (v) localStorage.setItem(STORE_KEY, JSON.stringify(v))
    else localStorage.removeItem(STORE_KEY)
  } catch {}
}

export default function GantiSandi() {
  const [ready, setReady] = useState(false)
  const [req, setReq] = useState(null)
  const [state, setState] = useState(null)
  const [nisn, setNisn] = useState("")
  const [password, setPassword] = useState("")
  const [konfirmasi, setKonfirmasi] = useState("")
  const [show, setShow] = useState(false)
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)
  const [done, setDone] = useState(false)

  useEffect(() => {
    setReq(readStore())
    setReady(true)
  }, [])

  const poll = useCallback(async () => {
    if (!req) return
    try {
      const r = await statusGantiSandi(req.nisn, req.token)
      setState(r.state)
    } catch {}
  }, [req])

  useEffect(() => {
    if (!req || done) return
    poll()
    const timer = setInterval(poll, 5000)
    return () => clearInterval(timer)
  }, [req, done, poll])

  const kirimPermintaan = async (e) => {
    e.preventDefault()
    if (!nisn.trim()) return setError("NISN wajib diisi")
    setLoading(true)
    setError("")
    try {
      const r = await mintaGantiSandi(nisn.trim())
      const next = { nisn: nisn.trim(), token: r.token }
      writeStore(next)
      setReq(next)
      setState("menunggu")
    } catch (err) {
      setError(err.message || "Permintaan gagal dikirim")
    } finally {
      setLoading(false)
    }
  }

  const kirimSandi = async (e) => {
    e.preventDefault()
    if (password.length < 6) return setError("Sandi minimal 6 karakter")
    if (password !== konfirmasi) return setError("Konfirmasi sandi tidak sama")
    setLoading(true)
    setError("")
    try {
      await gantiSandiOrtu({ nisn: req.nisn, token: req.token, password })
      writeStore(null)
      setDone(true)
    } catch (err) {
      setError(fieldErrors(err).password || err.message || "Gagal mengubah sandi")
    } finally {
      setLoading(false)
    }
  }

  const ulang = () => {
    writeStore(null)
    setReq(null)
    setState(null)
    setPassword("")
    setKonfirmasi("")
    setError("")
  }

  const shell = (icon, title, subtitle, body) => (
    <div className="flex min-h-[calc(100dvh-4rem)] items-center justify-center bg-gradient-to-br from-emerald-50 via-white to-blue-50 px-4 py-10">
      <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} className="card w-full max-w-md p-6 sm:p-8">
        <div className="mb-6 text-center">
          <span className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-blue-600 text-white shadow-lift">{icon}</span>
          <h1 className="text-2xl font-bold text-slate-900">{title}</h1>
          <p className="mt-1 text-sm text-slate-500">{subtitle}</p>
        </div>
        {body}
      </motion.div>
    </div>
  )

  if (!ready) return null

  if (done) {
    return shell(<HiOutlineCheckCircle className="h-7 w-7" />, "Sandi Berhasil Diubah", "Silakan masuk dengan sandi baru Anda",
      <Button to="/loginorangtua" size="lg" className="w-full">Ke halaman login</Button>)
  }

  if (!req) {
    return shell(<HiOutlineKey className="h-7 w-7" />, "Ganti Sandi", "Permintaan akan dikirim ke admin sekolah untuk diizinkan",
      <form onSubmit={kirimPermintaan}>
        <Input label="NISN Anak" inputMode="numeric" value={nisn} autoFocus placeholder="Masukkan NISN" onChange={(e) => setNisn(e.target.value)} />
        {error && <p className="mt-4 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>}
        <Button type="submit" loading={loading} size="lg" className="mt-6 w-full">Kirim permintaan ke admin</Button>
        <p className="mt-4 text-center text-sm"><Link href="/loginorangtua" className="font-semibold text-blue-600 hover:underline">Kembali ke login</Link></p>
      </form>)
  }

  if (state === "disetujui") {
    return shell(<HiOutlineCheckCircle className="h-7 w-7" />, "Izin Diberikan", "Silakan buat sandi baru Anda",
      <form onSubmit={kirimSandi} className="space-y-4">
        <div className="relative">
          <Input label="Sandi baru" type={show ? "text" : "password"} value={password} autoFocus autoComplete="new-password"
            hint="Minimal 6 karakter." onChange={(e) => setPassword(e.target.value)} />
          <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? "Sembunyikan sandi" : "Tampilkan sandi"}
            className="absolute right-3 top-[2.35rem] text-slate-400 hover:text-slate-600">
            {show ? <HiOutlineEyeOff className="h-5 w-5" /> : <HiOutlineEye className="h-5 w-5" />}
          </button>
        </div>
        <Input label="Ulangi sandi baru" type={show ? "text" : "password"} value={konfirmasi} autoComplete="new-password" onChange={(e) => setKonfirmasi(e.target.value)} />
        {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>}
        <Button type="submit" loading={loading} size="lg" className="w-full">Kirim</Button>
      </form>)
  }

  if (state === "ditolak" || state === "kedaluwarsa" || state === "selesai" || state === "tidak_ada") {
    const pesan = {
      ditolak: "Permintaan Anda ditolak oleh admin. Hubungi sekolah bila perlu.",
      kedaluwarsa: "Izin sudah tidak berlaku. Silakan kirim permintaan baru.",
      selesai: "Sandi untuk permintaan ini sudah diubah. Silakan masuk, atau kirim permintaan baru bila perlu.",
      tidak_ada: "Permintaan tidak ditemukan. Silakan kirim permintaan baru.",
    }[state]
    return shell(<HiOutlineClock className="h-7 w-7" />, "Ganti Sandi", pesan,
      <div className="space-y-3">
        <Button size="lg" className="w-full" onClick={ulang}>Kirim permintaan baru</Button>
        <Button to="/loginorangtua" variant="secondary" size="lg" className="w-full">Kembali ke login</Button>
      </div>)
  }

  return shell(<HiOutlineClock className="h-7 w-7" />, "Menunggu Izin Admin", `Permintaan untuk NISN ${req.nisn} sudah terkirim`,
    <div className="space-y-4 text-center">
      <p className="flex items-center justify-center gap-2 text-sm text-slate-600"><Spinner className="h-4 w-4" /> Halaman ini otomatis berubah setelah admin memberi izin.</p>
      <Button variant="secondary" size="lg" className="w-full" onClick={ulang}>Batalkan permintaan</Button>
    </div>)
}
