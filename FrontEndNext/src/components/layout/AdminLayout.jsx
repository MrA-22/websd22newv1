"use client"

import ThemeToggle from "../ThemeToggle"
import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { AnimatePresence, motion } from "framer-motion"
import clsx from "clsx"
import {
  HiOutlineCalendar, HiOutlineChartBar, HiOutlineChevronDown, HiOutlineClock, HiOutlineExclamation, HiOutlineHome, HiOutlineLockClosed, HiOutlineLogout,
  HiOutlineMenu, HiOutlineNewspaper, HiOutlineOfficeBuilding, HiOutlineUserGroup, HiOutlineUsers, HiOutlineX,
  HiOutlineExternalLink, HiOutlineKey, HiOutlineBell, HiOutlineClipboardCheck, HiOutlineSpeakerphone, HiOutlineTrendingUp, HiOutlineShieldCheck,
  HiOutlinePhotograph, HiOutlineAcademicCap, HiOutlineClipboardList, HiOutlineChatAlt2, HiOutlineAnnotation, HiOutlineChip, HiOutlineDatabase,
  HiOutlineDocumentDownload, HiOutlineDocumentText, HiOutlineSparkles, HiOutlineUpload,
} from "react-icons/hi"
import { useAuth } from "../../lib/auth"
import { getIdentitas, getIzinList, getJumlahNotifikasi, getLangganan } from "../../lib/api"
import { tanggal } from "../../lib/format"
import { useQuery, useScrollLock, useEscape } from "../../lib/hooks"
import { Avatar, Skeleton } from "../ui"

const MENUS = {
  admin: [
    {
      id: "dashboard",
      to: "/adminhome",
      label: "Dashboard",
      icon: HiOutlineHome,
      match: ["/adminhome"],
    },
    {
      id: "data-sekolah",
      label: "Data Sekolah",
      icon: HiOutlineUserGroup,
      items: [
        { to: "/siswapanel", label: "Data Siswa", icon: HiOutlineUserGroup, match: ["/siswapanel", "/addsiswa", "/ubahsiswa"] },
        { to: "/gurupanel", label: "Data Guru", icon: HiOutlineUsers, match: ["/gurupanel", "/addguru", "/ubahguru"] },
        { to: "/kenaikankelas", label: "Kenaikan Kelas", icon: HiOutlineTrendingUp, match: ["/kenaikankelas"] },
        { to: "/importsiswa", label: "Import Excel / CSV", icon: HiOutlineUpload, match: ["/importsiswa"] },
      ],
    },
    {
      id: "akademik",
      label: "Akademik",
      icon: HiOutlineAcademicCap,
      items: [
        { to: "/jadwalpanel", label: "Jadwal Pelajaran", icon: HiOutlineCalendar, match: ["/jadwalpanel"] },
        { to: "/nilaipanel", label: "Nilai Siswa", icon: HiOutlineChartBar, match: ["/nilaipanel", "/addnilai"] },
        { to: "/absensi", label: "Absensi", icon: HiOutlineClipboardCheck, match: ["/absensi"] },
        { to: "/absensi?tab=izin", label: "Pengajuan Izin", icon: HiOutlineDocumentText, match: ["/absensi?tab=izin"], izinBadge: true },
        { to: "/catatanwali", label: "Catatan Wali Kelas", icon: HiOutlineAnnotation, match: ["/catatanwali"] },
      ],
    },
    {
      id: "konten",
      label: "Konten Website",
      icon: HiOutlineNewspaper,
      items: [
        { to: "/pengumumanpanel", label: "Pengumuman", icon: HiOutlineSpeakerphone, match: ["/pengumumanpanel"] },
        { to: "/artikelpanel", label: "Artikel", icon: HiOutlineNewspaper, match: ["/artikelpanel", "/addartikel", "/ubahartikel"] },
        { to: "/albumpanel", label: "Album Galeri", icon: HiOutlinePhotograph, match: ["/albumpanel"] },
        { to: "/kegiatanpanel", label: "Kalender Kegiatan", icon: HiOutlineCalendar, match: ["/kegiatanpanel"] },
        { to: "/ekskulpanel", label: "Ekstrakurikuler", icon: HiOutlineSparkles, match: ["/ekskulpanel"] },
        { to: "/dokumenpanel", label: "Pusat Unduhan", icon: HiOutlineDocumentDownload, match: ["/dokumenpanel"] },
      ],
    },
    {
      id: "profil-layanan",
      label: "Profil & Layanan",
      icon: HiOutlineOfficeBuilding,
      items: [
        { to: "/latarsekolah", label: "Profil Sekolah", icon: HiOutlineOfficeBuilding, match: ["/latarsekolah"] },
        { to: "/profilpanel", label: "Halaman Profil", icon: HiOutlineAcademicCap, match: ["/profilpanel"] },
        { to: "/ppdbpanel", label: "PPDB Online", icon: HiOutlineClipboardList, match: ["/ppdbpanel"] },
        { to: "/whatsappanel", label: "WhatsApp Otomatis", icon: HiOutlineChatAlt2, match: ["/whatsappanel"] },
      ],
    },
    {
      id: "keamanan",
      label: "Sistem & Keamanan",
      icon: HiOutlineShieldCheck,
      items: [
        { to: "/akun", label: "Auth", icon: HiOutlineKey, match: ["/akun"] },
        { to: "/notifikasi", label: "Notifikasi", icon: HiOutlineBell, match: ["/notifikasi"], badge: true },
        { to: "/logaktivitas", label: "Log Aktivitas", icon: HiOutlineShieldCheck, match: ["/logaktivitas"] },
        { to: "/statuspanel", label: "Status Sistem", icon: HiOutlineChip, match: ["/statuspanel"] },
        { to: "/langganan", label: "Masa Aktif Langganan", icon: HiOutlineClock, match: ["/langganan"], subBadge: true },
        { to: "/cadangan", label: "Cadangan Data", icon: HiOutlineDatabase, match: ["/cadangan"] },
      ],
    },
  ],
  guru: [
    {
      id: "dashboard",
      to: "/guru",
      label: "Dashboard",
      icon: HiOutlineHome,
      match: ["/guru"],
    },
    {
      id: "data-sekolah",
      label: "Data Sekolah",
      icon: HiOutlineUserGroup,
      items: [
        { to: "/siswapanel", label: "Data Siswa", icon: HiOutlineUserGroup, match: ["/siswapanel", "/addsiswa", "/ubahsiswa"] },
        { to: "/absensi", label: "Absensi", icon: HiOutlineClipboardCheck, match: ["/absensi"] },
        { to: "/absensi?tab=izin", label: "Pengajuan Izin", icon: HiOutlineDocumentText, match: ["/absensi?tab=izin"], izinBadge: true },
        { to: "/nilaispanel", label: "Nilai Siswa", icon: HiOutlineChartBar, match: ["/nilaispanel", "/addsnilai"] },
        { to: "/catatanwali", label: "Catatan Wali Kelas", icon: HiOutlineAnnotation, match: ["/catatanwali"] },
      ],
    },
  ],
}

function SidebarContent({ onNavigate, notif = 0, izinCount = 0, langganan = null, currentTab = "" }) {
  const { role, user, logout } = useAuth()
  const pathname = usePathname()
  const { data: identitas, loading } = useQuery("/identitas", getIdentitas, { persist: true })

  const groups = MENUS[role] || []
  const name = role === "guru" ? user?.nama_guru : user?.username

  const isActive = (item) => {
    if (item.to === "/absensi?tab=izin") return pathname === "/absensi" && currentTab === "izin"
    if (item.to === "/absensi") return pathname === "/absensi" && currentTab !== "izin"
    return (item.match || []).some((m) => pathname === m || pathname.startsWith(m + "/"))
  }

  const activeGroupId = groups.find((g) => g.items?.some(isActive))?.id || null

  const [openGroups, setOpenGroups] = useState(() => {
    const initial = {}
    if (activeGroupId) initial[activeGroupId] = true
    else initial["data-sekolah"] = true
    return initial
  })

  useEffect(() => {
    if (!activeGroupId) return
    setOpenGroups((prev) => (prev[activeGroupId] ? prev : { ...prev, [activeGroupId]: true }))
  }, [activeGroupId])

  const toggleGroup = (id) => {
    setOpenGroups((prev) => ({ ...prev, [id]: !prev[id] }))
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 px-5 py-5">
        <img src="/tutwuri.png" alt="" className="h-9 w-9 shrink-0 object-contain" />
        <div className="min-w-0">
          {loading ? <Skeleton className="h-4 w-28" /> : (
            <p className="truncate text-sm font-bold text-slate-900">{identitas?.nama_sekolah || "Sekolah"}</p>
          )}
          <p className="text-xs text-slate-500">{role === "admin" ? "Panel Admin" : "Panel Guru"}</p>
        </div>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 pb-4" aria-label="Menu utama">
        {groups.map((group) => {
          if (!group.items) {
            const active = isActive(group)
            return (
              <Link
                key={group.id}
                href={group.to}
                onClick={onNavigate}
                aria-current={active ? "page" : undefined}
                className={clsx(
                  "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition",
                  active
                    ? "bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-sm"
                    : "text-slate-700 hover:bg-slate-100 hover:text-slate-900"
                )}
              >
                <group.icon className="h-5 w-5 shrink-0" />
                <span className="flex-1">{group.label}</span>
              </Link>
            )
          }

          const hasActiveChild = group.items.some(isActive)
          const isOpen = !!openGroups[group.id]
          const groupNotif = group.items.some((i) => i.badge) ? notif : 0
          const groupIzin = group.items.some((i) => i.izinBadge) ? izinCount : 0
          const groupSubWarn = group.items.some((i) => i.subBadge) && langganan?.pengingat_aktif
          const panelId = `submenu-${group.id}`

          return (
            <div key={group.id} className="pt-0.5">
              <button
                type="button"
                onClick={() => toggleGroup(group.id)}
                aria-expanded={isOpen}
                aria-controls={panelId}
                className={clsx(
                  "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition",
                  hasActiveChild
                    ? "bg-blue-50 text-blue-700"
                    : "text-slate-700 hover:bg-slate-100 hover:text-slate-900"
                )}
              >
                <group.icon className={clsx("h-5 w-5 shrink-0", hasActiveChild ? "text-blue-600" : "text-slate-500")} />
                <span className="flex-1 truncate">{group.label}</span>
                {!isOpen && groupIzin > 0 && (
                  <span className="min-w-[1.25rem] rounded-full bg-amber-500 px-1.5 text-center text-[11px] font-bold leading-5 text-white">
                    {groupIzin > 99 ? "99+" : groupIzin}
                  </span>
                )}
                {!isOpen && groupNotif > 0 && (
                  <span className="min-w-[1.25rem] rounded-full bg-red-500 px-1.5 text-center text-[11px] font-bold leading-5 text-white">
                    {groupNotif > 99 ? "99+" : groupNotif}
                  </span>
                )}
                {!isOpen && groupSubWarn && (
                  <span
                    className={clsx(
                      "h-2.5 w-2.5 shrink-0 rounded-full",
                      langganan?.terkunci || langganan?.status_efektif === "masa_tenggang" ? "bg-red-500" : "bg-amber-500"
                    )}
                    title="Pengingat masa aktif langganan"
                  />
                )}
                <HiOutlineChevronDown
                  className={clsx(
                    "h-4 w-4 shrink-0 text-slate-400 transition-transform duration-200",
                    isOpen && "rotate-180",
                    hasActiveChild && "text-blue-600"
                  )}
                />
              </button>

              <AnimatePresence initial={false}>
                {isOpen && (
                  <motion.ul
                    id={panelId}
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.18, ease: "easeInOut" }}
                    className="ml-[1.35rem] mt-1 space-y-0.5 overflow-hidden border-l border-slate-200 pl-3"
                  >
                    {group.items.map((item) => {
                      const active = isActive(item)
                      return (
                        <li key={item.to}>
                          <Link
                            href={item.to}
                            onClick={() => {
                              if (item.to === "/absensi?tab=izin" || item.to === "/absensi") {
                                setTimeout(() => window.dispatchEvent(new Event("absensi:tab")), 0)
                              }
                              onNavigate?.()
                            }}
                            aria-current={active ? "page" : undefined}
                            className={clsx(
                              "flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13px] font-medium transition",
                              active
                                ? "bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-sm"
                                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                            )}
                          >
                            <item.icon className="h-4 w-4 shrink-0" />
                            <span className="flex-1 truncate">{item.label}</span>
                            {item.badge && notif > 0 && (
                              <span
                                className={clsx(
                                  "min-w-[1.2rem] rounded-full px-1.5 text-center text-[11px] font-bold leading-5",
                                  active ? "bg-white text-blue-700" : "bg-red-500 text-white"
                                )}
                              >
                                {notif > 99 ? "99+" : notif}
                              </span>
                            )}
                            {item.izinBadge && izinCount > 0 && (
                              <span
                                className={clsx(
                                  "min-w-[1.2rem] rounded-full px-1.5 text-center text-[11px] font-bold leading-5",
                                  active ? "bg-white text-blue-700" : "bg-amber-500 text-white"
                                )}
                              >
                                {izinCount > 99 ? "99+" : izinCount}
                              </span>
                            )}
                            {item.subBadge && langganan?.pengingat_aktif && (
                              <span
                                className={clsx(
                                  "rounded-full px-1.5 text-[10px] font-bold leading-5",
                                  active
                                    ? "bg-white text-blue-700"
                                    : langganan?.terkunci || langganan?.status_efektif === "masa_tenggang"
                                      ? "bg-red-500 text-white"
                                      : "bg-amber-500 text-white"
                                )}
                              >
                                {langganan.terkunci ? "Habis" : langganan.sisa_hari >= 0 ? `H-${langganan.sisa_hari}` : "Tenggang"}
                              </span>
                            )}
                          </Link>
                        </li>
                      )
                    })}
                  </motion.ul>
                )}
              </AnimatePresence>
            </div>
          )
        })}
      </nav>

      <div className="space-y-1 border-t border-slate-100 p-3">
        <Link href="/" onClick={onNavigate} className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-100">
          <HiOutlineExternalLink className="h-5 w-5" /> Lihat Website
        </Link>
        <div className="flex items-center gap-3 rounded-xl px-3 py-2">
          <Avatar name={name} src={user?.foto_url} size="h-9 w-9" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-slate-800">{name}</p>
            <p className="text-xs capitalize text-slate-500">{role}</p>
          </div>
          <ThemeToggle className="h-9 w-9" />
          <button onClick={logout} aria-label="Keluar" title="Keluar"
            className="rounded-lg p-2 text-slate-400 transition hover:bg-red-50 hover:text-red-600">
            <HiOutlineLogout className="h-5 w-5" />
          </button>
        </div>
      </div>
    </div>
  )
}
export default function AdminLayout({ children }) {
  const { role } = useAuth()
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const [notif, setNotif] = useState(0)
  const [izinCount, setIzinCount] = useState(0)
  const [langganan, setLangganan] = useState(null)
  const [checkingSub, setCheckingSub] = useState(false)
  const [currentTab, setCurrentTab] = useState("")
  const burgerRef = useRef(null)
  const closeRef = useRef(null)

  useEffect(() => {
    const sync = () => setCurrentTab(new URLSearchParams(window.location.search).get("tab") || "")
    sync()
    window.addEventListener("popstate", sync)
    window.addEventListener("absensi:tab", sync)
    return () => {
      window.removeEventListener("popstate", sync)
      window.removeEventListener("absensi:tab", sync)
    }
  }, [pathname])

  useEffect(() => {
    if (role !== "admin" && role !== "guru") return
    let alive = true
    const load = () => {
      if (role === "admin") {
        getJumlahNotifikasi().then((r) => alive && setNotif(r?.jumlah || 0)).catch(() => {})
      }
      getIzinList({ status: "menunggu" })
        .then((r) => alive && setIzinCount(Array.isArray(r) ? r.length : 0))
        .catch(() => {})
      getLangganan()
        .then((r) => alive && setLangganan(r?.data || null))
        .catch(() => {})
    }
    load()
    const timer = setInterval(load, 20000)
    window.addEventListener("notif:refresh", load)
    window.addEventListener("izin:refresh", load)
    window.addEventListener("langganan:refresh", load)
    return () => {
      alive = false
      clearInterval(timer)
      window.removeEventListener("notif:refresh", load)
      window.removeEventListener("izin:refresh", load)
      window.removeEventListener("langganan:refresh", load)
    }
  }, [role, pathname])

  const cekUlangLangganan = async () => {
    setCheckingSub(true)
    try {
      const r = await getLangganan()
      setLangganan(r?.data || null)
    } catch {
      /* abaikan */
    } finally {
      setCheckingSub(false)
    }
  }

  useScrollLock(open)
  useEscape(() => setOpen(false), open)
  useEffect(() => {
    setOpen(false)
    window.scrollTo({ top: 0 })
  }, [pathname])
  useEffect(() => {
    if (open) closeRef.current?.focus()
  }, [open])
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)")
    const onChange = (e) => e.matches && setOpen(false)
    mq.addEventListener("change", onChange)
    return () => mq.removeEventListener("change", onChange)
  }, [])

  const kontakDigits = String(langganan?.kontak_host || "").replace(/[^0-9]/g, "")
  const waHost = kontakDigits ? `https://wa.me/${kontakDigits.startsWith("0") ? `62${kontakDigits.slice(1)}` : kontakDigits}` : ""
  const lockedView = Boolean(langganan?.terkunci && pathname !== "/langganan")

  return (
    <div className="min-h-dvh bg-slate-50">
      <a href="#konten" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:shadow-lift">
        Lewati ke konten
      </a>
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 border-r border-slate-200 bg-white lg:block">
        <SidebarContent notif={notif} izinCount={izinCount} langganan={langganan} currentTab={currentTab} />
      </aside>
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/85 pt-[env(safe-area-inset-top)] backdrop-blur-xl lg:hidden">
        <div className="flex h-14 items-center gap-3 px-4">
          <button
            ref={burgerRef}
            onClick={() => setOpen(true)}
            aria-label="Buka menu"
            aria-expanded={open}
            aria-controls="drawer-menu"
            className="relative flex h-11 w-11 items-center justify-center rounded-xl text-slate-700 hover:bg-slate-100 active:scale-95"
          >
            <HiOutlineMenu className="h-6 w-6" />
            {(notif > 0 || izinCount > 0 || langganan?.pengingat_aktif) && <span className="absolute right-2 top-2 h-2.5 w-2.5 rounded-full bg-red-500 ring-2 ring-white" />}
          </button>
          <div className="flex min-w-0 items-center gap-2">
            <img src="/tutwuri.png" alt="" className="h-7 w-7 object-contain" />
            <span className="gradient-text truncate text-base font-bold">{role === "admin" ? "Panel Admin" : "Panel Guru"}</span>
          </div>
        </div>
      </header>
      <AnimatePresence onExitComplete={() => burgerRef.current?.focus()}>
        {open && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <motion.div className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={() => setOpen(false)}
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
            <motion.aside
              id="drawer-menu" role="dialog" aria-modal="true" aria-label="Menu"
              className="absolute inset-y-0 left-0 flex w-[85%] max-w-xs flex-col bg-white pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)] shadow-lift"
              initial={{ x: "-100%" }} animate={{ x: 0 }} exit={{ x: "-100%" }}
              transition={{ type: "tween", duration: 0.22, ease: "easeOut" }}
            >
              <button ref={closeRef} onClick={() => setOpen(false)} aria-label="Tutup menu"
                className="absolute right-3 top-3 z-10 flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100">
                <HiOutlineX className="h-6 w-6" />
              </button>
              <SidebarContent notif={notif} izinCount={izinCount} langganan={langganan} currentTab={currentTab} onNavigate={() => setOpen(false)} />
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      <main id="konten" className="lg:pl-64">
        <div className="mx-auto w-full max-w-7xl px-4 py-5 sm:px-6 sm:py-8 lg:px-8">
          {langganan?.pengingat_aktif && !langganan?.terkunci && (
            <div
              role="status"
              className={clsx(
                "mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm",
                langganan.status_efektif === "masa_tenggang"
                  ? "border-red-200 bg-red-50 text-red-900"
                  : "border-amber-200 bg-amber-50 text-amber-900"
              )}
            >
              <div className="flex items-start gap-2.5">
                <HiOutlineExclamation className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                <span>
                  {langganan.status_efektif === "masa_tenggang" ? (
                    <>
                      <b>Masa aktif langganan telah lewat</b> ({tanggal(langganan.tanggal_berakhir)}). Tersisa{" "}
                      <b>{langganan.sisa_tenggang_hari} hari</b> masa tenggang sebelum akses dikunci.
                    </>
                  ) : (
                    <>
                      <b>Pengingat perpanjangan:</b> Masa aktif langganan sekolah berakhir dalam{" "}
                      <b>{langganan.sisa_hari} hari</b> ({tanggal(langganan.tanggal_berakhir)}).
                    </>
                  )}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {role === "admin" && (
                  <Link href="/langganan" className="rounded-lg bg-white/90 px-3 py-1.5 text-xs font-semibold text-slate-800 shadow-xs ring-1 ring-slate-200 hover:bg-white">
                    Detail Langganan
                  </Link>
                )}
                {waHost && (
                  <a href={waHost} target="_blank" rel="noopener noreferrer" className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800">
                    Hubungi Pengelola
                  </a>
                )}
              </div>
            </div>
          )}

          {lockedView ? (
            <div className="mx-auto max-w-xl py-10">
              <div className="card p-6 text-center sm:p-8">
                <span className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-red-600">
                  <HiOutlineLockClosed className="h-7 w-7" />
                </span>
                <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">
                  Masa Aktif Langganan Berakhir
                </h1>
                <p className="mt-2 text-sm text-slate-600">
                  Akses panel {role === "admin" ? "admin" : "guru"} sementara dikunci karena masa aktif berakhir pada{" "}
                  <b>{tanggal(langganan.tanggal_berakhir)}</b>. Data sekolah tetap aman tersimpan.
                </p>
                <div className="mt-5 rounded-xl border border-slate-100 bg-slate-50 p-4 text-left text-xs text-slate-600">
                  <p>Kode Lisensi: <b className="text-slate-900">{langganan.kode_lisensi}</b></p>
                  <p className="mt-1">Paket: <b className="text-slate-900">{langganan.paket}</b></p>
                  {langganan.kontak_host && <p className="mt-1">Kontak Pengelola: <b className="text-slate-900">{langganan.kontak_host}</b></p>}
                </div>
                <div className="mt-6 flex flex-wrap justify-center gap-2">
                  {waHost && (
                    <a href={waHost} target="_blank" rel="noopener noreferrer" className="btn btn-primary btn-sm">
                      Perpanjang via WhatsApp
                    </a>
                  )}
                  {role === "admin" && (
                    <Link href="/langganan" className="btn btn-secondary btn-sm">
                      Lihat Rincian Lisensi
                    </Link>
                  )}
                  <button type="button" onClick={cekUlangLangganan} disabled={checkingSub} className="btn btn-secondary btn-sm">
                    {checkingSub ? "Memeriksa..." : "Cek Status Ulang"}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            children
          )}
        </div>
      </main>
    </div>
  )
}
