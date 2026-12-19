"use client"

import { useEffect, useState } from "react"
import clsx from "clsx"
import { HiOutlineMoon, HiOutlineSun } from "react-icons/hi"
import { terapkanTema } from "../lib/tema"

/** Tombol ganti mode terang/gelap. varian="dock" memakai gaya tombol dock navigasi. */
export default function ThemeToggle({ className, varian }) {
  const [tema, setTema] = useState(null) // diketahui setelah hidrasi (class "dark" sudah dipasang skrip di <head>)
  useEffect(() => { setTema(document.documentElement.classList.contains("dark") ? "gelap" : "terang") }, [])

  const dock = varian === "dock"
  if (!tema) return <span className={dock ? "dock-radial-btn" : "inline-block h-10 w-10"} aria-hidden="true" />
  const ganti = () => {
    const baru = tema === "gelap" ? "terang" : "gelap"
    setTema(baru)
    terapkanTema(baru)
    try { localStorage.setItem("tema", baru) } catch { /* mode privat: pilihan tidak tersimpan */ }
  }
  const label = tema === "gelap" ? "Ganti ke mode terang" : "Ganti ke mode gelap"
  return (
    <button type="button" onClick={ganti} aria-label={label} title={label}
      className={dock ? "dock-radial-btn" : clsx("flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 transition hover:bg-slate-100 hover:text-slate-800", className)}>
      {tema === "gelap" ? <HiOutlineSun className="h-5 w-5" aria-hidden="true" /> : <HiOutlineMoon className="h-5 w-5" aria-hidden="true" />}
    </button>
  )
}
