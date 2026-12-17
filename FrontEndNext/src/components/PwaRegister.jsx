"use client"

import { useEffect } from "react"
import "../lib/pwa" // memasang penangkap "beforeinstallprompt" sejak awal

/** Mendaftarkan service worker (hanya di produksi). */
export default function PwaRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return
    const daftar = () => navigator.serviceWorker.register("/sw.js").catch(() => { /* PWA bersifat tambahan; abaikan galat */ })
    if (document.readyState === "complete") daftar()
    else window.addEventListener("load", daftar, { once: true })
  }, [])
  return null
}
