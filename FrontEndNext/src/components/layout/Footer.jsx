"use client"

import Link from "next/link"
import { FaClock, FaEnvelope, FaFacebookF, FaInstagram, FaMapMarkerAlt, FaPhone, FaTiktok, FaWhatsapp, FaYoutube } from "react-icons/fa"
import { getIdentitas, getProfil } from "../../lib/api"
import { logoSekolah, waLink } from "../../lib/format"
import { useQuery } from "../../lib/hooks"
import { barisMisi } from "../../lib/profil"
import PasangAplikasi from "../PasangAplikasi"

const KOLOM = { 1: "md:grid-cols-1", 2: "md:grid-cols-2", 3: "md:grid-cols-3" }

function safeHttpUrl(val) {
  const s = String(val || "").trim()
  if (!s) return ""
  try {
    const u = new URL(s)
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : ""
  } catch {
    return ""
  }
}

export default function Footer({ initialIdentitas = null, initialProfil = null }) {
  const { data } = useQuery("/identitas", getIdentitas, { persist: true, initialData: initialIdentitas })
  const profil = useQuery("/profil", getProfil, { persist: true, initialData: initialProfil })
  const sejarah = (profil.data?.sejarah || "").trim()
  const visi = (profil.data?.visi || "").trim()
  const misi = barisMisi(profil.data?.misi)
  const adaVisiMisi = visi !== "" || misi.length > 0
  const wa = waLink(data?.noponsel)
  const logo = logoSekolah(data)

  // ---- format awal (tidak diubah) ----
  const merek = (
    <div>
      <div className="flex items-center gap-2.5">
        <img src={logo} alt="" className="h-9 w-9 rounded-lg object-contain" loading="lazy" onError={(e) => { e.currentTarget.src = "/tutwuri.png" }} />
        <p className="gradient-text text-lg font-bold">{data?.nama_sekolah || "Sekolah"}</p>
      </div>
      <p className="mt-3 text-sm leading-relaxed text-slate-500">
        Mewujudkan generasi cerdas, berkarakter, dan berprestasi.
      </p>
    </div>
  )

  const sosmed = [
    { label: "Instagram", href: safeHttpUrl(data?.instagram), icon: FaInstagram, tone: "hover:bg-pink-50 hover:text-pink-600" },
    { label: "YouTube", href: safeHttpUrl(data?.youtube), icon: FaYoutube, tone: "hover:bg-red-50 hover:text-red-600" },
    { label: "Facebook", href: safeHttpUrl(data?.facebook), icon: FaFacebookF, tone: "hover:bg-blue-50 hover:text-blue-600" },
    { label: "TikTok", href: safeHttpUrl(data?.tiktok), icon: FaTiktok, tone: "hover:bg-slate-200 hover:text-slate-900" },
  ].filter((s) => s.href)

  const hubungi = (
    <div>
      <p className="mb-3 text-sm font-semibold text-slate-900">Hubungi Kami</p>
      <ul className="space-y-2.5 text-sm text-slate-600">
        {data?.alamat_sekolah && <li className="flex gap-2.5"><FaMapMarkerAlt className="mt-0.5 shrink-0 text-blue-600" />{data.alamat_sekolah}</li>}
        {data?.jam_operasional && <li className="flex gap-2.5"><FaClock className="mt-0.5 shrink-0 text-blue-600" />{data.jam_operasional}</li>}
        {data?.email && <li className="flex gap-2.5"><FaEnvelope className="mt-0.5 shrink-0 text-blue-600" /><a className="break-all hover:text-blue-600" href={`mailto:${data.email}`}>{data.email}</a></li>}
        {data?.noponsel && <li className="flex gap-2.5"><FaPhone className="mt-0.5 shrink-0 text-blue-600" />{data.noponsel}</li>}
      </ul>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {wa && (
          <a href={wa} target="_blank" rel="noopener noreferrer" className="btn btn-success btn-sm"><FaWhatsapp /> Chat WhatsApp</a>
        )}
        {sosmed.map((s) => (
          <a
            key={s.label}
            href={s.href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={s.label}
            title={s.label}
            className={`flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-600 transition ${s.tone}`}
          >
            <s.icon className="h-4 w-4" aria-hidden="true" />
          </a>
        ))}
      </div>
      <div className="mt-5 border-t border-slate-100 pt-4">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Tautan Cepat</p>
        <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-sm">
          <Link href="/ekstrakurikuler" className="text-slate-600 transition hover:text-blue-600">Ekstrakurikuler</Link>
          <Link href="/ekstrakurikuler#unduhan" className="text-slate-600 transition hover:text-blue-600">Unduhan PDF</Link>
          <Link href="/profil" className="text-slate-600 transition hover:text-blue-600">Profil &amp; Fasilitas</Link>
          <Link href="/ppdb" className="text-slate-600 transition hover:text-blue-600">PPDB Online</Link>
          <Link href="/privasi" className="text-slate-600 transition hover:text-blue-600">Kebijakan Privasi</Link>
        </div>
      </div>
    </div>
  )

  // ---- bagian baru ----
  const bagianSejarah = sejarah !== "" && (
    <section aria-labelledby="footer-sejarah">
      <div className="mb-3 flex items-center gap-2.5">
        <img src={logo} alt="" className="h-9 w-9 rounded-lg object-contain" loading="lazy" onError={(e) => { e.currentTarget.src = "/tutwuri.png" }} />
        <div>
          <p className="gradient-text text-lg font-bold leading-tight">{data?.nama_sekolah || "Sekolah"}</p>
          <h2 id="footer-sejarah" className="text-xs font-semibold text-slate-500">Sejarah Sekolah</h2>
        </div>
      </div>
      <p className="line-clamp-6 whitespace-pre-line text-sm leading-relaxed text-slate-600">{sejarah}</p>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <Link href="/profil" className="text-sm font-semibold text-blue-600 hover:underline">Baca selengkapnya →</Link>
        <PasangAplikasi />
      </div>
    </section>
  )

  const bagianVisiMisi = adaVisiMisi && (
    <section aria-labelledby="footer-visimisi" className="space-y-4 text-sm leading-relaxed text-slate-600">
      <h2 id="footer-visimisi" className="text-sm font-semibold text-slate-900">Visi &amp; Misi</h2>
      {visi && (
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Visi</p>
          <p className="mt-1 whitespace-pre-line">{visi}</p>
        </div>
      )}
      {misi.length > 0 && (
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Misi</p>
          <ol className="mt-1 list-decimal space-y-1 pl-5">{misi.map((m, i) => <li key={i}>{m}</li>)}</ol>
        </div>
      )}
    </section>
  )

  const tigaBagian = Boolean(bagianSejarah || bagianVisiMisi)
  const jumlahKolom = tigaBagian ? 1 + (bagianSejarah ? 1 : 0) + (bagianVisiMisi ? 1 : 0) : 2

  return (
    <footer className="mt-16 border-t border-slate-200 bg-white">
      <div className={`mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:px-6 ${KOLOM[jumlahKolom]}`}>
        {tigaBagian ? (
          <>
            {bagianSejarah}
            {bagianVisiMisi}
            <div className="space-y-8">
              {!bagianSejarah && merek}
              {hubungi}
              {!bagianSejarah && <PasangAplikasi />}
            </div>
          </>
        ) : (
          <>
            {merek}
            {hubungi}
          </>
        )}
      </div>
      <div className="border-t border-slate-100 py-4 text-center text-xs text-slate-400">
        © {new Date().getFullYear()} {data?.nama_sekolah || "Sekolah"}. Hak cipta dilindungi.
      </div>
    </footer>
  )
}