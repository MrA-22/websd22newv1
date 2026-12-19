"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { AnimatePresence, motion } from "framer-motion"
import {
  HiOutlineCalendar,
  HiOutlineClipboardList,
  HiOutlineHome,
  HiOutlineLogin,
  HiOutlineMail,
  HiOutlineNewspaper,
  HiOutlinePhotograph,
  HiOutlineSearch,
  HiOutlineSparkles,
  HiOutlineViewGrid,
  HiOutlineX,
} from "react-icons/hi"
import { getIdentitas } from "../../lib/api"
import { useAuth, homeFor } from "../../lib/auth"
import { logoSekolah } from "../../lib/format"
import { useQuery, useEscape } from "../../lib/hooks"
import ThemeToggle from "../ThemeToggle"
import CariModal from "./CariModal"

const NAV = [
  { to: "/", label: "Beranda", end: true, Ikon: HiOutlineHome },
  { to: "/artikel", label: "Artikel", Ikon: HiOutlineNewspaper },
  { to: "/galery", label: "Galeri", Ikon: HiOutlinePhotograph },
  { to: "/kalender", label: "Kalender", Ikon: HiOutlineCalendar },
  { to: "/ekstrakurikuler", label: "Ekskul", Ikon: HiOutlineSparkles },
  { to: "/ppdb", label: "PPDB", Ikon: HiOutlineClipboardList },
  { to: "/contact", label: "Kontak", Ikon: HiOutlineMail },
]

// Posisi sudut (derajat, 180 = kiri, 90 = atas, 0 = kanan) untuk setengah lingkaran di mobile
const OUTER_ANGLES = [166, 141, 115.5, 90, 64.5, 39, 14]
const INNER_ANGLES = [142, 90, 38]

function radialPos(angleDeg, radius) {
  const rad = (angleDeg * Math.PI) / 180
  return {
    x: Math.round(radius * Math.cos(rad)),
    y: -Math.round(radius * Math.sin(rad)),
  }
}

/** Dock navigasi hybrid: desktop tampil bar horizontal biasa; mobile tampil 1 logo sekolah berlabel "Menu" yang berputar membuka setengah lingkaran dengan tombol X di tengah. */
export default function Navbar({ initialIdentitas = null }) {
  const pathname = usePathname()
  const { role, ready } = useAuth()
  const { data } = useQuery("/identitas", getIdentitas, { persist: true, initialData: initialIdentitas })
  const [open, setOpen] = useState(false)
  const [cari, setCari] = useState(false)
  const [menuMasuk, setMenuMasuk] = useState(false)
  const mobileRef = useRef(null)
  const desktopRef = useRef(null)

  const aktif = (l) => (l.end ? pathname === l.to : pathname === l.to || pathname.startsWith(l.to + "/"))
  const tutupSemua = useCallback(() => {
    setOpen(false)
    setMenuMasuk(false)
  }, [])

  useEscape(tutupSemua, open || menuMasuk)

  useEffect(() => {
    setOpen(false)
    setMenuMasuk(false)
  }, [pathname])

  useEffect(() => {
    if (!open && !menuMasuk) return
    const onDown = (e) => {
      const diMobile = mobileRef.current?.contains(e.target)
      const diDesktop = desktopRef.current?.contains(e.target)
      if (!diMobile && !diDesktop) {
        setOpen(false)
        setMenuMasuk(false)
      }
    }
    document.addEventListener("pointerdown", onDown)
    return () => document.removeEventListener("pointerdown", onDown)
  }, [open, menuMasuk])

  const sekolah = data?.nama_sekolah || "Sekolah"
  const logo = logoSekolah(data)
  const outerR = 142
  const innerR = 78

  const slotTransition = (idx) => ({
    type: "spring",
    stiffness: 340,
    damping: 24,
    delay: open ? idx * 0.024 : 0,
  })

  const renderSlot = (key, pos, idx, children) => (
    <motion.div
      key={key}
      className="dock-radial-slot"
      initial={{ x: "-50%", y: "-50%", scale: 0.25, rotate: -180, opacity: 0 }}
      animate={{
        x: `calc(-50% + ${pos.x}px)`,
        y: `calc(-50% + ${pos.y}px)`,
        scale: 1,
        rotate: 0,
        opacity: 1,
      }}
      exit={{ x: "-50%", y: "-50%", scale: 0.25, rotate: 180, opacity: 0 }}
      transition={slotTransition(idx)}
    >
      {children}
    </motion.div>
  )

  return (
    <>
      {/* -------- MODE MOBILE (<768px): 1 logo berputar -> setengah lingkaran -------- */}
      <AnimatePresence>
        {open && (
          <motion.div
            key="dock-backdrop"
            className="dock-backdrop"
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={tutupSemua}
          />
        )}
      </AnimatePresence>

      <div ref={mobileRef} className="dock-mobile">
        <AnimatePresence>
          {open && (
            <motion.div
              key="dock-arc"
              className="dock-arc"
              aria-hidden="true"
              initial={{ scale: 0.25, rotate: -90, opacity: 0, x: "-50%" }}
              animate={{ scale: 1, rotate: 0, opacity: 1, x: "-50%" }}
              exit={{ scale: 0.25, rotate: 90, opacity: 0, x: "-50%" }}
              transition={{ type: "spring", stiffness: 300, damping: 24 }}
            />
          )}
        </AnimatePresence>

        <nav aria-label="Navigasi utama">
          <AnimatePresence>
            {open && (
              <>
                {NAV.map((l, idx) => {
                  const pos = radialPos(OUTER_ANGLES[idx], outerR)
                  return renderSlot(
                    l.to,
                    pos,
                    idx,
                    <>
                      <Link
                        href={l.to}
                        className="dock-btn"
                        aria-current={aktif(l) ? "page" : undefined}
                        aria-label={l.label}
                        title={l.label}
                        onClick={tutupSemua}
                      >
                        <l.Ikon aria-hidden="true" />
                      </Link>
                      <span className="dock-radial-label">{l.label}</span>
                    </>
                  )
                })}

                {renderSlot(
                  "util-cari",
                  radialPos(INNER_ANGLES[0], innerR),
                  7,
                  <>
                    <button
                      type="button"
                      className="dock-btn"
                      onClick={() => {
                        tutupSemua()
                        setCari(true)
                      }}
                      aria-label="Cari"
                      title="Cari halaman atau artikel"
                      aria-haspopup="dialog"
                    >
                      <HiOutlineSearch aria-hidden="true" />
                    </button>
                    <span className="dock-radial-label">Cari</span>
                  </>
                )}

                {renderSlot(
                  "util-tema",
                  radialPos(INNER_ANGLES[1], innerR),
                  8,
                  <>
                    <ThemeToggle varian="dock" />
                    <span className="dock-radial-label">Tema</span>
                  </>
                )}

                {renderSlot(
                  "util-masuk",
                  radialPos(INNER_ANGLES[2], innerR),
                  9,
                  !ready ? (
                    <>
                      <span className="dock-btn" aria-hidden="true" />
                      <span className="dock-radial-label">Akun</span>
                    </>
                  ) : role ? (
                    <>
                      <Link
                        href={homeFor(role)}
                        className="dock-btn"
                        aria-label="Buka dashboard"
                        title="Dashboard"
                        onClick={tutupSemua}
                      >
                        <HiOutlineViewGrid aria-hidden="true" />
                      </Link>
                      <span className="dock-radial-label">Panel</span>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="dock-btn"
                        onClick={() => setMenuMasuk((v) => !v)}
                        aria-label="Masuk"
                        title="Masuk"
                        aria-haspopup="menu"
                        aria-expanded={menuMasuk}
                      >
                        <HiOutlineLogin aria-hidden="true" />
                      </button>
                      <span className="dock-radial-label">Masuk</span>
                    </>
                  )
                )}
              </>
            )}
          </AnimatePresence>
        </nav>

        <AnimatePresence>
          {open && menuMasuk && !role && (
            <motion.div
              key="dock-menu-masuk"
              className="dock-menu"
              role="menu"
              aria-label="Pilih jenis masuk"
              initial={{ opacity: 0, y: 10, scale: 0.94, x: "-50%" }}
              animate={{ opacity: 1, y: 0, scale: 1, x: "-50%" }}
              exit={{ opacity: 0, y: 10, scale: 0.94, x: "-50%" }}
              transition={{ duration: 0.16 }}
            >
              <Link href="/loginorangtua" role="menuitem" onClick={tutupSemua}>
                Masuk Orang Tua
              </Link>
              <Link href="/loginadmin" role="menuitem" onClick={tutupSemua}>
                Masuk Admin / Guru
              </Link>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Tombol utama: 1 logo sekolah saat tertutup -> berputar menjadi tombol X di tengah saat terbuka */}
        <motion.button
          type="button"
          className="dock-trigger"
          onClick={() => {
            setOpen((v) => !v)
            setMenuMasuk(false)
          }}
          aria-expanded={open}
          aria-label={open ? "Tutup menu navigasi" : `Buka menu navigasi ${sekolah}`}
          title={open ? "Tutup menu" : `Menu · ${sekolah}`}
          animate={{ rotate: open ? 180 : 0 }}
          whileTap={{ scale: 0.92 }}
          transition={{ type: "spring", stiffness: 320, damping: 22 }}
        >
          <AnimatePresence mode="wait" initial={false}>
            {open ? (
              <motion.span
                key="close"
                initial={{ opacity: 0, scale: 0.5, rotate: -90 }}
                animate={{ opacity: 1, scale: 1, rotate: -180 }}
                exit={{ opacity: 0, scale: 0.5, rotate: 90 }}
                transition={{ duration: 0.18 }}
                className="flex items-center justify-center"
              >
                <HiOutlineX className="h-6 w-6" aria-hidden="true" />
              </motion.span>
            ) : (
              <motion.span
                key="logo"
                initial={{ opacity: 0, scale: 0.5, rotate: 90 }}
                animate={{ opacity: 1, scale: 1, rotate: 0 }}
                exit={{ opacity: 0, scale: 0.5, rotate: -90 }}
                transition={{ duration: 0.18 }}
                className="flex items-center justify-center"
              >
                <img
                  src={logo}
                  alt={sekolah}
                  className="dock-trigger-logo"
                  width="36"
                  height="36"
                  onError={(e) => { e.currentTarget.src = "/tutwuri.png" }}
                />
              </motion.span>
            )}
          </AnimatePresence>
        </motion.button>

        {/* Tulisan kecil di bawah docking logo */}
        <AnimatePresence mode="wait" initial={false}>
          <motion.span
            key={open ? "tutup" : "menu"}
            className="dock-trigger-label"
            aria-hidden="true"
            initial={{ opacity: 0, y: -2, x: "-50%" }}
            animate={{ opacity: 1, y: 0, x: "-50%" }}
            exit={{ opacity: 0, y: 2, x: "-50%" }}
            transition={{ duration: 0.15 }}
          >
            {open ? "Tutup" : "Menu"}
          </motion.span>
        </AnimatePresence>
      </div>

      {/* -------- MODE DESKTOP (>=768px): DOCK HORIZONTAL BIASA -------- */}
      <div ref={desktopRef} className="dock-desktop">
        <Link href="/" className="dock-desktop-logo-wrap" title={sekolah} aria-label={sekolah}>
          <img
            src={logo}
            alt={sekolah}
            width="28"
            height="28"
            onError={(e) => { e.currentTarget.src = "/tutwuri.png" }}
          />
          <span className="dock-desktop-logo-text">Beranda</span>
        </Link>

        <span className="dock-sep" aria-hidden="true" />

        <nav aria-label="Navigasi desktop">
          {NAV.map((l) => (
            <Link
              key={l.to}
              href={l.to}
              className="dock-btn"
              data-label={l.label}
              aria-current={aktif(l) ? "page" : undefined}
              aria-label={l.label}
            >
              <l.Ikon aria-hidden="true" />
            </Link>
          ))}
        </nav>

        <span className="dock-sep" aria-hidden="true" />

        <button
          type="button"
          className="dock-btn"
          data-label="Cari"
          onClick={() => {
            setMenuMasuk(false)
            setCari(true)
          }}
          aria-label="Cari halaman atau artikel"
          aria-haspopup="dialog"
        >
          <HiOutlineSearch aria-hidden="true" />
        </button>

        <span className="inline-flex" data-label="Tema">
          <ThemeToggle varian="dock" />
        </span>

        {!ready ? (
          <span className="dock-btn" aria-hidden="true" />
        ) : role ? (
          <Link
            href={homeFor(role)}
            className="dock-btn"
            data-label="Panel"
            aria-label="Buka dashboard"
          >
            <HiOutlineViewGrid aria-hidden="true" />
          </Link>
        ) : (
          <div className="dock-desktop-menu-wrap">
            <button
              type="button"
              className="dock-btn"
              data-label="Masuk"
              onClick={() => setMenuMasuk((v) => !v)}
              aria-label="Masuk"
              aria-haspopup="menu"
              aria-expanded={menuMasuk}
            >
              <HiOutlineLogin aria-hidden="true" />
            </button>

            <AnimatePresence>
              {menuMasuk && (
                <motion.div
                  key="dock-desktop-menu"
                  className="dock-desktop-menu"
                  role="menu"
                  aria-label="Pilih jenis masuk"
                  initial={{ opacity: 0, y: 8, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 8, scale: 0.96 }}
                  transition={{ duration: 0.14 }}
                >
                  <Link href="/loginorangtua" role="menuitem" onClick={tutupSemua}>
                    Masuk Orang Tua
                  </Link>
                  <Link href="/loginadmin" role="menuitem" onClick={tutupSemua}>
                    Masuk Admin / Guru
                  </Link>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}
      </div>

      <CariModal open={cari} onClose={() => setCari(false)} />
    </>
  )
}
