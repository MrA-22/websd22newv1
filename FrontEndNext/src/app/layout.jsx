import { Inter } from "next/font/google"
import Providers from "./providers"
import "./globals.css"
import "./dark.css"
import "./dock.css"
import { SKRIP_TEMA } from "../lib/tema"

const inter = Inter({ subsets: ["latin"], display: "swap", variable: "--font-inter" })

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://websisdemo.mrapro.site").trim().replace(/\/+$/, "")

export const metadata = {
  metadataBase: new URL(/^https?:\/\//i.test(SITE_URL) ? SITE_URL : "https://websisdemo.mrapro.site"),
  title: { default: "Sekolah Demo R1", template: "%s · Sekolah Demo R1" },
  description: "Website resmi Sekolah Demo R1: profil sekolah, artikel, galeri, PPDB online, ekstrakurikuler, dan informasi akademik.",
  openGraph: {
    type: "website",
    locale: "id_ID",
    siteName: "Sekolah Demo R1",
    title: "Sekolah Demo R1",
    description: "Website resmi Sekolah Demo R1: profil sekolah, artikel, galeri, PPDB online, ekstrakurikuler, dan informasi akademik.",
    images: [{ url: "/tutwuri.png", width: 512, height: 512, alt: "Logo Sekolah" }],
  },
  twitter: {
    card: "summary",
    title: "Sekolah Demo R1",
    description: "Website resmi Sekolah Demo R1: profil sekolah, artikel, galeri, PPDB online, dan informasi akademik.",
    images: ["/tutwuri.png"],
  },
  icons: { icon: "/tutwuri.ico", apple: "/icons/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "Sekolah Dm R1", statusBarStyle: "default" },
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
