"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { motion } from "framer-motion"
import { HiOutlineEye, HiOutlineEyeOff, HiOutlineLockClosed } from "react-icons/hi"
import { homeFor, useAuth } from "../lib/auth"
import { Button, Input } from "../components/ui"

export default function LoginAdmin() {
  const { login, role } = useAuth()
  const router = useRouter()
  const [form, setForm] = useState({ username: "", password: "" })
  const [show, setShow] = useState(false)
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("expired")) setError("Sesi Anda berakhir, silakan login kembali.")
  }, [])

  useEffect(() => {
    if (role && role !== "siswa") router.replace(homeFor(role))
  }, [role, router])

  const submit = async (e) => {
    e.preventDefault()
    if (!form.username.trim() || !form.password) return setError("Username & password wajib diisi")
    setLoading(true)
    setError("")
    try {
      const s = await login({ username: form.username.trim(), password: form.password, portal: "staff" })
      const from = new URLSearchParams(window.location.search).get("from")
      router.replace(from && from.startsWith("/") && s.role === "admin" ? from : homeFor(s.role))
    } catch (err) {
      setError(err.message || "Login gagal")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex min-h-[calc(100dvh-4rem)] items-center justify-center bg-gradient-to-br from-blue-50 via-white to-indigo-50 px-4 py-10">
      <motion.form onSubmit={submit} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} className="card w-full max-w-md p-6 sm:p-8">
        <div className="mb-6 text-center">
          <span className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-lift"><HiOutlineLockClosed className="h-7 w-7" /></span>
          <h1 className="text-2xl font-bold text-slate-900">Login Admin / Guru</h1>
          <p className="mt-1 text-sm text-slate-500">Masuk untuk mengelola data sekolah</p>
        </div>

        <div className="space-y-4">
          <Input label="Username / Nama Guru" value={form.username} autoComplete="username" autoFocus
            onChange={(e) => setForm({ ...form, username: e.target.value })} />
          <div className="relative">
            <Input label="Password" type={show ? "text" : "password"} value={form.password} autoComplete="current-password"
              hint="Guru yang belum mengatur sandi memakai NUPTK sebagai sandi awal."
              onChange={(e) => setForm({ ...form, password: e.target.value })} />
            <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? "Sembunyikan password" : "Tampilkan password"}
              className="absolute right-3 top-[2.35rem] text-slate-400 hover:text-slate-600">
              {show ? <HiOutlineEyeOff className="h-5 w-5" /> : <HiOutlineEye className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {error && <p className="mt-4 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>}

        <Button type="submit" loading={loading} size="lg" className="mt-6 w-full">Masuk</Button>
        <p className="mt-4 text-center text-sm text-slate-500">
          Guru lupa atau ingin mengganti sandi?{" "}
          <Link href="/gantisandiguru" className="font-semibold text-blue-600 hover:underline">Ganti sandi</Link>
        </p>
      </motion.form>
    </div>
  )
}
