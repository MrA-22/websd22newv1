import Home from "../../views/Home"
import { serverGet } from "../../lib/server"

export const revalidate = 60

export default async function Page() {
  const [data, profil, album] = await Promise.all([
    serverGet("/beranda", 60),
    serverGet("/profil", 60),
    serverGet("/album", 60),
  ])

  const id = data?.identitas || {}
  const base = (process.env.NEXT_PUBLIC_SITE_URL || "https://websisdemo.mrapro.site").trim().replace(/\/+$/, "")
  const safeOrigin = /^https?:\/\//i.test(base) ? base : "https://websisdemo.mrapro.site"
  const sameAs = [id.instagram, id.youtube, id.facebook, id.tiktok].filter(
    (u) => typeof u === "string" && /^https?:\/\//i.test(u.trim())
  )
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "EducationalOrganization",
    name: id.nama_sekolah || "Website Sekolah",
    url: safeOrigin,
    logo: id.logo_url || `${safeOrigin}/tutwuri.png`,
    ...(id.email ? { email: id.email } : {}),
    ...(id.noponsel ? { telephone: id.noponsel } : {}),
    ...(id.alamat_sekolah ? { address: { "@type": "PostalAddress", streetAddress: id.alamat_sekolah, addressCountry: "ID" } } : {}),
    ...(sameAs.length > 0 ? { sameAs } : {}),
  }

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <Home initial={data} initialProfil={profil} initialAlbum={album} />
    </>
  )
}
