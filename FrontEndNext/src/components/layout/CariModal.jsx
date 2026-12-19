"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { HiOutlineDocumentText, HiOutlineNewspaper, HiOutlineSearch } from "react-icons/hi"
import { getArtikel } from "../../lib/api"
import { useQuery } from "../../lib/hooks"
import { Modal } from "../ui"

const HALAMAN = [
  { label: "Beranda", to: "/", kata: "beranda utama home" },
  { label: "Artikel", to: "/artikel", kata: "artikel berita kabar" },
  { label: "Galeri", to: "/galery", kata: "galeri foto album dokumentasi" },
  { label: "Kalender Kegiatan", to: "/kalender", kata: "kalender kegiatan agenda ujian libur rapat" },
  { label: "Ekstrakurikuler & Unduhan", to: "/ekstrakurikuler", kata: "ekskul ekstrakurikuler unduhan dokumen pdf pramuka drumband silat" },
  { label: "PPDB Online", to: "/ppdb", kata: "ppdb pendaftaran siswa baru daftar status" },
  { label: "Profil Sekolah", to: "/profil", kata: "profil visi misi prestasi fasilitas sejarah" },
  { label: "Kontak", to: "/contact", kata: "kontak alamat telepon whatsapp hubungi" },
  { label: "Kebijakan Privasi", to: "/privasi", kata: "privasi kebijakan data ppdb keamanan akta kk" },
  { label: "Masuk Orang Tua", to: "/loginorangtua", kata: "login masuk orang tua portal nilai kehadiran rapor" },
  { label: "Masuk Admin / Guru", to: "/loginadmin", kata: "login masuk admin guru" },
]

/** Pencarian cepat: halaman situs dan artikel (dicocokkan di perangkat; tanpa permintaan ke server per ketikan). */
export default function CariModal({ open, onClose }) {
  const router = useRouter()
  const [q, setQ] = useState("")
  const inputRef = useRef(null)
  const { data } = useQuery("/artikel", getArtikel, { persist: true, enabled: open })

  useEffect(() => {
    if (!open) return
    setQ("")
    const t = setTimeout(() => inputRef.current?.focus(), 80)
    return () => clearTimeout(t)
  }, [open])

  const term = q.trim().toLowerCase()
  const halaman = useMemo(() => HALAMAN.filter((h) => !term || h.kata.includes(term) || h.label.toLowerCase().includes(term)).slice(0, 6), [term])
  const artikel = useMemo(() => {
    if (!term) return []
    const list = Array.isArray(data) ? data : Array.isArray(data?.data) ? data.data : []
    return list.filter((a) => `${a?.judul ?? ""} ${a?.penulis ?? ""}`.toLowerCase().includes(term)).slice(0, 6)
  }, [data, term])

  const pergi = (to) => { onClose(); router.push(to) }
  const idArtikel = (a) => a.id_artikel ?? a.id
  const pertama = halaman[0]?.to ?? (artikel[0] ? `/artikel/${idArtikel(artikel[0])}` : null)

  const Baris = ({ Ikon, judul, sub, to }) => (
    <li>
      <button type="button" onClick={() => pergi(to)} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-slate-100 focus-visible:bg-slate-100 focus-visible:outline-none">
        <Ikon className="h-5 w-5 shrink-0 text-slate-400" aria-hidden="true" />
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium text-slate-900">{judul}</span>
          {sub && <span className="block truncate text-xs text-slate-500">{sub}</span>}
        </span>
      </button>
    </li>
  )

  return (
    <Modal open={open} onClose={onClose} title="Cari">
      <form onSubmit={(e) => { e.preventDefault(); if (pertama) pergi(pertama) }} role="search" className="relative">
        <HiOutlineSearch className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" aria-hidden="true" />
        <input ref={inputRef} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ketik: PPDB, galeri, judul artikel…"
          aria-label="Kata kunci pencarian" className="input pl-10" autoComplete="off" enterKeyHint="search" />
      </form>

      <div className="mt-3 max-h-[50vh] overflow-y-auto">
        {halaman.length > 0 && (
          <>
            <p className="px-3 pb-1 pt-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Halaman</p>
            <ul>{halaman.map((h) => <Baris key={h.to} Ikon={HiOutlineDocumentText} judul={h.label} to={h.to} />)}</ul>
          </>
        )}
        {artikel.length > 0 && (
          <>
            <p className="px-3 pb-1 pt-3 text-xs font-semibold uppercase tracking-wide text-slate-400">Artikel</p>
            <ul>{artikel.map((a) => <Baris key={idArtikel(a)} Ikon={HiOutlineNewspaper} judul={a.judul} sub={a.penulis} to={`/artikel/${idArtikel(a)}`} />)}</ul>
          </>
        )}
        {term && halaman.length === 0 && artikel.length === 0 && (
          <p className="px-3 py-8 text-center text-sm text-slate-500">Tidak ada hasil untuk “{q.trim()}”.</p>
        )}
      </div>
    </Modal>
  )
}
