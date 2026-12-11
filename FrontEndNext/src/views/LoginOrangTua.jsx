"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { motion } from "framer-motion"
import { HiOutlineEye, HiOutlineEyeOff, HiOutlineUserGroup } from "react-icons/hi"
import { homeFor, useAuth } from "../lib/auth"
import { Button, Input } from "../components/ui"

export default function LoginOrangTua() {
  const { login, role } = useAuth()
  const router = useRouter()
  const [nisn, setNisn] = useState("")
  const [password, setPassword] = useState("")
  const [show, setShow] = useState(false)
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (role) router.replace(homeFor(role))
  }, [role, router])

  const submit = async (e) => {
    e.preventDefault()
    if (!nisn.trim() || !password) return setError("NISN dan sandi wajib diisi")
    setLoading(true)
    setError("")
    try {
      const s = await login({ username: nisn.trim(), password, portal: "orangtua" })
      router.replace(homeFor(s.role))
    } catch (err) {
      setError(err.message || "Login gagal")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex min-h-[calc(100dvh-4rem)] items-center justify-center bg-gradient-to-br from-emerald-50 via-white to-blue-50 px-4 py-10">
      <motion.form onSubmit={submit} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} className="card w-full max-w-md p-6 sm:p-8">
        <div className="mb-6 text-center">
          <span className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-blue-600 text-white shadow-lift"><HiOutlineUserGroup className="h-7 w-7" /></span>
          <h1 className="text-2xl font-bold text-slate-900">Portal Orang Tua</h1>
          <p className="mt-1 text-sm text-slate-500">Pantau nilai dan perkembangan belajar anak</p>
        </div>

        <div className="space-y-4">
          <Input label="NISN Anak" inputMode="numeric" value={nisn} autoFocus autoComplete="username" placeholder="Masukkan NISN"
            onChange={(e) => setNisn(e.target.value)} />
          <div className="relative">
            <Input label="Sandi" type={show ? "text" : "password"} value={password} autoComplete="current-password" placeholder="Masukkan sandi"
              hint="Sandi awal adalah tanggal lahir anak (DDMMYYYY) bila belum pernah diganti."
              onChange={(e) => setPassword(e.target.value)} />
            <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? "Sembunyikan sandi" : "Tampilkan sandi"}
              className="absolute right-3 top-[2.35rem] text-slate-400 hover:text-slate-600">
              {show ? <HiOutlineEyeOff className="h-5 w-5" /> : <HiOutlineEye className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {error && <p className="mt-4 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>}
        <Button type="submit" loading={loading} size="lg" className="mt-6 w-full">Masuk</Button>
        <p className="mt-4 text-center text-sm text-slate-500">
          Lupa atau ingin mengganti sandi?{" "}
          <Link href="/gantisandi" className="font-semibold text-blue-600 hover:underline">Ganti sandi</Link>
        </p>
      </motion.form>
    </div>
  )
}
