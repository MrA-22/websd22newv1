"use client"

import Link from "next/link"
import { FaEnvelope, FaMapMarkerAlt, FaPhone, FaWhatsapp } from "react-icons/fa"
import { getIdentitas, getProfil } from "../../lib/api"
import { waLink } from "../../lib/format"
import { useQuery } from "../../lib/hooks"
import { barisMisi } from "../../lib/profil"
import PasangAplikasi from "../PasangAplikasi"

// Tiga bagian footer: (1) Sejarah sekolah, (2) Visi & Misi, (3) format footer awal (logo, tautan, hubungi kami).
// Bila sejarah / visi-misi belum diisi di menu Halaman Profil, bagian itu disembunyikan; bila keduanya kosong,
// tampilan kembali persis footer awal (tiga kolom logo | tautan | hubungi kami).
const KOLOM = { 1: "md:grid-cols-1", 2: "md:grid-cols-2", 3: "md:grid-cols-3" }

export default function Footer({ initialIdentitas = null, initialProfil = null }) {
  const { data } = useQuery("/identitas", getIdentitas, { persist: true, initialData: initialIdentitas })
  const profil = useQuery("/profil", getProfil, { persist: true, initialData: initialProfil })
  const sejarah = (profil.data?.sejarah || "").trim()
  const visi = (profil.data?.visi || "").trim()
  const misi = barisMisi(profil.data?.misi)
  const adaVisiMisi = visi !== "" || misi.length > 0
  const wa = waLink(data?.noponsel)

  // ---- format awal (tidak diubah) ----
  const merek = (
    <div>
      <div className="flex items-center gap-2.5">
        <img src="/tutwuri.png" alt="" className="h-9 w-9 object-contain" loading="lazy" />
        <p className="gradient-text text-lg font-bold">{data?.nama_sekolah || "Sekolah"}</p>
      </div>
      <p className="mt-3 text-sm leading-relaxed text-slate-500">
        Mewujudkan generasi cerdas, berkarakter, dan berprestasi.
      </p>
    </div>
  )

  const tautan = (
    <div>
      <p className="mb-3 text-sm font-semibold text-slate-900">Tautan</p>
      <ul className="space-y-2 text-sm text-slate-600">
        <li><Link className="hover:text-blue-600" href="/artikel">Artikel</Link></li>
        <li><Link className="hover:text-blue-600" href="/galery">Galeri</Link></li>
        <li><Link className="hover:text-blue-600" href="/contact">Kontak</Link></li>
        <li><Link className="hover:text-blue-600" href="/loginorangtua">Portal Orang Tua</Link></li>
      </ul>
    </div>
  )

  const hubungi = (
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
  )

  // ---- bagian baru ----
  const bagianSejarah = sejarah !== "" && (
    <section aria-labelledby="footer-sejarah">
      <h2 id="footer-sejarah" className="mb-3 text-sm font-semibold text-slate-900">Sejarah Sekolah</h2>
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
  const jumlahKolom = tigaBagian ? 1 + (bagianSejarah ? 1 : 0) + (bagianVisiMisi ? 1 : 0) : 3

  return (
    <footer className="mt-16 border-t border-slate-200 bg-white">
      <div className={`mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:px-6 ${KOLOM[jumlahKolom]}`}>
        {tigaBagian ? (
          <>
            {bagianSejarah}
            {bagianVisiMisi}
            <div className="space-y-8">
              {merek}
              {tautan}
              {hubungi}
              {!bagianSejarah && <PasangAplikasi />}
            </div>
          </>
        ) : (
          <>
            {merek}
            {tautan}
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
