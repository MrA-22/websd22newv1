"use client"

import Link from "next/link"
import { getPpdbInfo } from "../lib/api"
import { useQuery } from "../lib/hooks"

/** Spanduk ajakan PPDB — hanya tampil saat pendaftaran dibuka. */
export default function PpdbBanner() {
  const { data } = useQuery("/ppdb/info", getPpdbInfo)
  const buka = data?.buka ?? data?.terbuka
  if (!buka) return null
  return (
    <Link href="/ppdb" className="block rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 p-5 text-white shadow-lift transition hover:brightness-110">
      <p className="text-xs font-semibold uppercase tracking-wider text-blue-100">PPDB dibuka{data.tahun ? ` · TA ${data.tahun}` : ""}</p>
      <p className="mt-1 text-lg font-bold">Daftarkan calon siswa baru secara online →</p>
    </Link>
  )
}
