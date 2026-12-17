"use client"

import { useState } from "react"
import { HiOutlineDownload } from "react-icons/hi"
import { usePwaInstall } from "../lib/pwa"
import { Button } from "./ui"

/** Tombol "Pasang Aplikasi" (Android/Chrome); di iPhone/iPad menampilkan petunjuk "Tambahkan ke Layar Utama". Tersembunyi bila sudah terpasang. */
export default function PasangAplikasi({ size = "sm", variant = "soft", className }) {
  const { bisaPasang, pasang, ios, terpasang } = usePwaInstall()
  const [petunjuk, setPetunjuk] = useState(false)
  if (terpasang || (!bisaPasang && !ios)) return null
  return (
    <div className={className}>
      <Button variant={variant} size={size} icon={HiOutlineDownload} onClick={bisaPasang ? pasang : () => setPetunjuk((v) => !v)}>Pasang Aplikasi</Button>
      {petunjuk && !bisaPasang && (
        <p className="mt-2 text-xs text-slate-500">Ketuk tombol <b>Bagikan</b> di Safari, lalu pilih <b>Tambahkan ke Layar Utama</b>.</p>
      )}
    </div>
  )
}
