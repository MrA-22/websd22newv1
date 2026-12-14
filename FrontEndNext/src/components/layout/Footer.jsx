"use client"

import Link from "next/link"
import { FaEnvelope, FaMapMarkerAlt, FaPhone, FaWhatsapp } from "react-icons/fa"
import { getIdentitas } from "../../lib/api"
import { waLink } from "../../lib/format"
import { useQuery } from "../../lib/hooks"

export default function Footer({ initialIdentitas = null }) {
  const { data } = useQuery("/identitas", getIdentitas, { persist: true, initialData: initialIdentitas })
  const wa = waLink(data?.noponsel)

  return (
    <footer className="mt-16 border-t border-slate-200 bg-white">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-3">
        <div>
          <div className="flex items-center gap-2.5">
            <img src="/tutwuri.png" alt="" className="h-9 w-9 object-contain" loading="lazy" />
            <p className="gradient-text text-lg font-bold">{data?.nama_sekolah || "Sekolah"}</p>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-slate-500">
            Mewujudkan generasi cerdas, berkarakter, dan berprestasi.
          </p>
        </div>

        <div>
          <p className="mb-3 text-sm font-semibold text-slate-900">Tautan</p>
          <ul className="space-y-2 text-sm text-slate-600">
            <li><Link className="hover:text-blue-600" href="/profil">Profil Sekolah</Link></li>
            <li><Link className="hover:text-blue-600" href="/kalender">Kalender Kegiatan</Link></li>
            <li><Link className="hover:text-blue-600" href="/ppdb">PPDB Online</Link></li>
            <li><Link className="hover:text-blue-600" href="/artikel">Artikel</Link></li>
            <li><Link className="hover:text-blue-600" href="/galery">Galeri</Link></li>
            <li><Link className="hover:text-blue-600" href="/contact">Kontak</Link></li>
            <li><Link className="hover:text-blue-600" href="/loginorangtua">Portal Orang Tua</Link></li>
          </ul>
        </div>

        <div>
          <p className="mb-3 text-sm font-semibold text-slate-900">Hubungi Kami</p>
          <ul className="space-y-2.5 text-sm text-slate-600">
            {data?.alamat_sekolah && <li className="flex gap-2.5"><FaMapMarkerAlt className="mt-0.5 shrink-0 text-blue-600" />{data.alamat_sekolah}</li>}
            {data?.email && <li className="flex gap-2.5"><FaEnvelope className="mt-0.5 shrink-0 text-blue-600" /><a className="break-all hover:text-blue-600" href={`mailto:${data.email}`}>{data.email}</a></li>}
            {data?.noponsel && <li className="flex gap-2.5"><FaPhone className="mt-0.5 shrink-0 text-blue-600" />{data.noponsel}</li>}
          </ul>
          {wa && (
            <a href={wa} target="_blank" rel="noreferrer" className="btn btn-success btn-sm mt-4"><FaWhatsapp /> Chat WhatsApp</a>
          )}
        </div>
      </div>
      <div className="border-t border-slate-100 py-4 text-center text-xs text-slate-400">
        © {new Date().getFullYear()} {data?.nama_sekolah || "Sekolah"}. Hak cipta dilindungi.
      </div>
    </footer>
  )
}
