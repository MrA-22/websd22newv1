"use client"

import { useEffect, useState } from "react"

// Penangkap event pemasangan harus dipasang sedini mungkin (sebelum komponen tombol dimuat), karena itu di tingkat modul.
let tertunda = null
const pendengar = new Set()
const kabari = () => pendengar.forEach((f) => f())

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); tertunda = e; kabari() })
  window.addEventListener("appinstalled", () => { tertunda = null; kabari() })
}

export function usePwaInstall() {
  const [, tick] = useState(0)
  const [info, setInfo] = useState({ ios: false, terpasang: false })
  useEffect(() => {
    const f = () => tick((n) => n + 1)
    pendengar.add(f)
    const ua = navigator.userAgent
    const ios = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1) // iPadOS memakai UA Mac
    setInfo({
      ios,
      terpasang: window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true,
    })
    return () => { pendengar.delete(f) }
  }, [])

  return {
    ...info,
    bisaPasang: !!tertunda,
    pasang: async () => {
      if (!tertunda) return
      tertunda.prompt()
      await tertunda.userChoice
      tertunda = null
      kabari()
    },
  }
}
