"use client"

import { useEffect, useState } from "react"
import { getKegiatan } from "./api"
import { tanggal } from "./format"

export const JENIS = {
  kegiatan: { label: "Kegiatan", color: "blue", dot: "bg-blue-500" },
  ujian: { label: "Ujian", color: "amber", dot: "bg-amber-500" },
  libur: { label: "Libur", color: "red", dot: "bg-red-500" },
  rapat: { label: "Rapat", color: "indigo", dot: "bg-indigo-500" },
}

// Tanggal lokal perangkat, format YYYY-MM-DD
export const hariIniStr = () => new Date().toLocaleDateString("en-CA")
export const bulanSekarang = () => hariIniStr().slice(0, 7)

export function namaBulan(ym) {
  const [y, m] = String(ym).split("-").map(Number)
  return y && m ? new Date(y, m - 1, 1).toLocaleDateString("id-ID", { month: "long", year: "numeric" }) : ym
}

export function geserBulan(ym, delta) {
  const [y, m] = String(ym).split("-").map(Number)
  const d = new Date(y, m - 1 + delta, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`
}

/** Apakah kegiatan e berlangsung pada tanggal d (YYYY-MM-DD)? */
export const hariCakup = (e, d) => e.mulai <= d && (e.selesai || e.mulai) >= d

export function rentangTanggal(e) {
  const opsi = { day: "numeric", month: "long", year: "numeric" }
  return e.selesai ? `${tanggal(e.mulai, opsi)} – ${tanggal(e.selesai, opsi)}` : tanggal(e.mulai, opsi)
}

/** Kegiatan pada satu bulan. reloadKey dinaikkan untuk memuat ulang setelah perubahan. */
export function useKegiatanBulan(bulan, reloadKey = 0) {
  const [state, setState] = useState({ data: null, loading: true, error: null })
  useEffect(() => {
    let alive = true
    setState({ data: null, loading: true, error: null })
    getKegiatan({ bulan })
      .then((data) => alive && setState({ data, loading: false, error: null }))
      .catch((error) => alive && setState({ data: null, loading: false, error }))
    return () => { alive = false }
  }, [bulan, reloadKey])
  return state
}
