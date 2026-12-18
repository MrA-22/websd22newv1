"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { HiOutlineCalendar, HiOutlineClipboardList, HiOutlineLogin, HiOutlineMail, HiOutlineNewspaper, HiOutlinePhotograph, HiOutlineSearch, HiOutlineSparkles, HiOutlineViewGrid } from "react-icons/hi"
import { getIdentitas } from "../../lib/api"
import { useAuth, homeFor } from "../../lib/auth"
import { useQuery, useEscape } from "../../lib/hooks"
import ThemeToggle from "../ThemeToggle"
import CariModal from "./CariModal"

// Tidak ada tautan "Profil": visi & misi ada di footer, prestasi di beranda (halaman /profil tetap bisa dibuka dari footer).
const NAV = [
  { to: "/", label: "Beranda", end: true, logo: true },
  { to: "/artikel", label: "Artikel", Ikon: HiOutlineNewspaper },
  { to: "/galery", label: "Galeri", Ikon: HiOutlinePhotograph },
  { to: "/kalender", label: "Kalender", Ikon: HiOutlineCalendar },
  { to: "/ekstrakurikuler", label: "Ekskul", Ikon: HiOutlineSparkles },
  { to: "/ppdb", label: "PPDB", Ikon: HiOutlineClipboardList },
  { to: "/contact", label: "Kontak", Ikon: HiOutlineMail },
]

/** Dock navigasi melayang di bawah layar (gaya pil dengan tombol ikon): menu utama | cari, tema, masuk. */
export default function Navbar({ initialIdentitas = null }) {
  const pathname = usePathname()
  const { role, ready } = useAuth()
  const { data } = useQuery("/identitas", getIdentitas, { persist: true, initialData: initialIdentitas })
  const [cari, setCari] = useState(false)
  const [menuMasuk, setMenuMasuk] = useState(false)
  const scrollRef = useRef(null)
  const utilRef = useRef(null)

  const aktif = (l) => (l.end ? pathname === l.to : pathname === l.to || pathname.startsWith(l.to + "/"))
  const tutupMenu = useCallback(() => setMenuMasuk(false), [])

  useEscape(tutupMenu, menuMasuk)
  useEffect(() => { setMenuMasuk(false) }, [pathname])

  // Tutup menu "Masuk" saat mengetuk di luar
  useEffect(() => {
    if (!menuMasuk) return
    const onDown = (e) => { if (utilRef.current && !utilRef.current.contains(e.target)) setMenuMasuk(false) }
    document.addEventListener("pointerdown", onDown)
    return () => document.removeEventListener("pointerdown", onDown)
  }, [menuMasuk])

  // Di layar sempit dock bisa digeser; pastikan item aktif terlihat di tengah
  useEffect(() => {
    const box = scrollRef.current
    const el = box?.querySelector('[aria-current="page"]')
    if (box && el) box.scrollTo({ left: el.offsetLeft - (box.clientWidth - el.offsetWidth) / 2, behavior: "smooth" })
  }, [pathname])

  const sekolah = data?.nama_sekolah || "Sekolah"

  return (
    <>
      <div className="dock">
        <nav ref={scrollRef} className="dock-scroll" aria-label="Navigasi utama">
          {NAV.map((l) => (
            <Link key={l.to} href={l.to} className="dock-item" aria-current={aktif(l) ? "page" : undefined}
              aria-label={l.label} title={l.logo ? `Beranda · ${sekolah}` : l.label}>
              {l.logo ? <span className="dock-logo"><img src="/tutwuri.png" alt="" width="22" height="22" /></span> : <l.Ikon aria-hidden="true" />}
              <span className="dock-label">{l.label}</span>
            </Link>
          ))}
        </nav>

        <span className="dock-sep" role="separator" aria-hidden="true" />

        <div ref={utilRef} className="dock-util">
          <button type="button" className="dock-item" onClick={() => setCari(true)} aria-label="Cari" title="Cari halaman atau artikel" aria-haspopup="dialog">
            <HiOutlineSearch aria-hidden="true" />
          </button>
          <ThemeToggle varian="dock" />
          {!ready ? (
            <span className="dock-item" aria-hidden="true" />
          ) : role ? (
            <Link href={homeFor(role)} className="dock-item" aria-label="Buka dashboard" title="Dashboard">
              <HiOutlineViewGrid aria-hidden="true" />
            </Link>
          ) : (
            <>
              <button type="button" className="dock-item" onClick={() => setMenuMasuk((v) => !v)} aria-label="Masuk" title="Masuk"
                aria-haspopup="menu" aria-expanded={menuMasuk}>
                <HiOutlineLogin aria-hidden="true" />
              </button>
              {menuMasuk && (
                <div className="dock-menu" role="menu" aria-label="Pilih jenis masuk">
                  <Link href="/loginorangtua" role="menuitem">Masuk Orang Tua</Link>
                  <Link href="/loginadmin" role="menuitem">Masuk Admin / Guru</Link>
                </div>
              )}
            </>
          )}
        </div>
      </div>
      <CariModal open={cari} onClose={() => setCari(false)} />
    </>
  )
}
