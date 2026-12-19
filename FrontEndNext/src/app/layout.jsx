import { Inter } from "next/font/google"
import Providers from "./providers"
import "./globals.css"
import "./dark.css"
import "./dock.css"
import { SKRIP_TEMA } from "../lib/tema"
import { serverGet } from "../lib/server"

const inter = Inter({ subsets: ["latin"], display: "swap", variable: "--font-inter" })

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://websisdemo.mrapro.site").trim().replace(/\/+$/, "")
const SAFE_SITE_URL = /^https?:\/\//i.test(SITE_URL) ? SITE_URL : "https://websisdemo.mrapro.site"

export async function generateMetadata() {
  const identitas = await serverGet("/identitas", 30)
  const nama = (identitas?.nama_sekolah || "").trim() || "Sekolah Demo R1"
  const logo = (identitas?.logo_url || "").trim() || "/tutwuri.png"
  const deskripsi = `Website resmi ${nama}: profil sekolah, artikel, galeri, PPDB online, ekstrakurikuler, dan informasi akademik.`

  return {
    metadataBase: new URL(SAFE_SITE_URL),
    title: { default: nama, template: `%s · ${nama}` },
    description: deskripsi,
    openGraph: {
      type: "website",
      locale: "id_ID",
      siteName: nama,
      title: nama,
      description: deskripsi,
      images: [{ url: logo, width: 512, height: 512, alt: `Logo ${nama}` }],
    },
    twitter: {
      card: "summary",
      title: nama,
      description: deskripsi,
      images: [logo],
    },
    icons: {
      icon: identitas?.logo_url ? logo : "/tutwuri.ico",
      apple: identitas?.logo_url ? logo : "/icons/apple-touch-icon.png",
    },
    appleWebApp: {
      capable: true,
      title: nama.slice(0, 16),
      statusBarStyle: "default",
    },
  }
}

export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0d1424" },
  ],
}

export default function RootLayout({ children }) {
  return (
    <html lang="id" className={inter.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: SKRIP_TEMA }} />
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}
