"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { AnimatePresence, motion } from "framer-motion"
import clsx from "clsx"
import { HiOutlineMenu, HiOutlineX } from "react-icons/hi"
import { getIdentitas } from "../../lib/api"
import { useAuth, homeFor } from "../../lib/auth"
import { useQuery, useScrollLock, useEscape } from "../../lib/hooks"
import { Skeleton } from "../ui"
import ThemeToggle from "../ThemeToggle"
import PasangAplikasi from "../PasangAplikasi"

const LINKS = [
  { to: "/", label: "Beranda", end: true },
  { to: "/profil", label: "Profil" },
  { to: "/artikel", label: "Artikel" },
  { to: "/galery", label: "Galeri" },
  { to: "/kalender", label: "Kalender" },
  { to: "/ppdb", label: "PPDB" },
  { to: "/contact", label: "Kontak" },
]

export default function Navbar({ initialIdentitas = null }) {
  const [open, setOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const pathname = usePathname()
  const { role, ready } = useAuth()
  const { data, loading } = useQuery("/identitas", getIdentitas, { persist: true, initialData: initialIdentitas })

  useScrollLock(open)
  useEscape(() => setOpen(false), open)
  useEffect(() => setOpen(false), [pathname])

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    onScroll()
    window.addEventListener("scroll", onScroll, { passive: true })
    return () => window.removeEventListener("scroll", onScroll)
  }, [])

  const isActive = (l) => (l.end ? pathname === l.to : pathname === l.to || pathname.startsWith(l.to + "/"))
  const linkCls = (l) =>
    clsx("rounded-lg px-3 py-2 text-sm font-medium transition", isActive(l) ? "bg-blue-50 text-blue-700" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900")

  const authButtons = !ready ? null : role ? (
    <Link href={homeFor(role)} className="btn btn-primary btn-sm">Buka Dashboard</Link>
  ) : (
    <>
      <Link href="/loginorangtua" className="btn btn-secondary btn-sm">Login Orang Tua</Link>
      <Link href="/loginadmin" className="btn btn-primary btn-sm">Login Admin</Link>
    </>
  )

  return (
    <>
      <header className={clsx("fixed inset-x-0 top-0 z-50 border-b pt-[env(safe-area-inset-top)] backdrop-blur-xl transition",
        scrolled ? "border-slate-200 bg-white/90 shadow-sm" : "border-transparent bg-white/70")}>
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link href="/" className="flex min-w-0 items-center gap-2.5" aria-label="Beranda">
            <img src="/tutwuri.png" alt="" className="h-9 w-9 shrink-0 object-contain" />
            {loading && !data ? <Skeleton className="h-5 w-36" /> : (
              <span className="gradient-text truncate text-base font-bold sm:text-lg">{data?.nama_sekolah || "Sekolah"}</span>
            )}
          </Link>

          <nav className="hidden items-center gap-1 lg:flex" aria-label="Navigasi utama">
            {LINKS.map((l) => <Link key={l.to} href={l.to} className={linkCls(l)} aria-current={isActive(l) ? "page" : undefined}>{l.label}</Link>)}
          </nav>

          <div className="hidden items-center gap-2 lg:flex"><ThemeToggle />{authButtons}</div>

          <div className="flex items-center gap-1 lg:hidden">
            <ThemeToggle />
            <button onClick={() => setOpen(true)} aria-label="Buka menu" aria-expanded={open}
              className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-700 hover:bg-slate-100">
              <HiOutlineMenu className="h-6 w-6" />
            </button>
          </div>
        </div>
      </header>

      <AnimatePresence>
        {open && (
          <div className="fixed inset-0 z-[60] lg:hidden">
            <motion.div className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={() => setOpen(false)}
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
            <motion.aside role="dialog" aria-modal="true" aria-label="Menu"
              className="absolute inset-y-0 right-0 flex w-[85%] max-w-xs flex-col bg-white p-5 pt-[max(1.25rem,env(safe-area-inset-top))] shadow-lift"
              initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }} transition={{ type: "tween", duration: 0.22 }}>
              <div className="mb-6 flex items-center justify-between">
                <span className="gradient-text text-lg font-bold">Menu</span>
                <button onClick={() => setOpen(false)} aria-label="Tutup menu" className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100">
                  <HiOutlineX className="h-6 w-6" />
                </button>
              </div>
              <nav className="flex flex-col gap-1" aria-label="Navigasi utama">
                {LINKS.map((l) => (
                  <Link key={l.to} href={l.to} className={clsx(linkCls(l), "px-4 py-3 text-base")}>{l.label}</Link>
                ))}
              </nav>
              <PasangAplikasi className="mt-4" />
              <div className="mt-auto flex flex-col gap-2 pt-6 [&>a]:w-full [&>a]:py-3">{authButtons}</div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  )
}
