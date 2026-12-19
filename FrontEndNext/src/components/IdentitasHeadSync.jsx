"use client"

import { useEffect } from "react"
import { usePathname } from "next/navigation"
import { getIdentitas } from "../lib/api"
import { useQuery } from "../lib/hooks"

function terapkanJudul(namaSekolah) {
  const nama = String(namaSekolah || "").trim()
  if (!nama || typeof document === "undefined") return
  const cur = document.title || ""
  const sep = " · "
  const idx = cur.indexOf(sep)
  if (idx > 0) {
    const prefix = cur.slice(0, idx).trim()
    document.title = prefix ? `${prefix}${sep}${nama}` : nama
  } else {
    document.title = nama
  }
}

function terapkanIkon(logoUrl) {
  if (typeof document === "undefined") return
  const href = String(logoUrl || "").trim()
  const iconHref = href || "/tutwuri.ico"
  const appleHref = href || "/icons/apple-touch-icon.png"

  document.querySelectorAll('link[rel="icon"], link[rel="shortcut icon"]').forEach((el) => {
    if (el.getAttribute("href") !== iconHref) el.setAttribute("href", iconHref)
  })
  document.querySelectorAll('link[rel="apple-touch-icon"]').forEach((el) => {
    if (el.getAttribute("href") !== appleHref) el.setAttribute("href", appleHref)
  })
}

/** Menyelaraskan judul tab browser & favicon secara langsung saat nama/logo sekolah diperbarui. */
export default function IdentitasHeadSync() {
  const pathname = usePathname()
  const { data } = useQuery("/identitas", getIdentitas, { persist: true })

  useEffect(() => {
    if (!data) return
    terapkanJudul(data.nama_sekolah)
    terapkanIkon(data.logo_url)
  }, [data, pathname])

  useEffect(() => {
    const onUpdated = (e) => {
      const detail = e?.detail || {}
      if ("nama_sekolah" in detail) terapkanJudul(detail.nama_sekolah)
      if ("logo_url" in detail) terapkanIkon(detail.logo_url)
    }
    window.addEventListener("identitas:updated", onUpdated)
    return () => window.removeEventListener("identitas:updated", onUpdated)
  }, [])

  return null
}
