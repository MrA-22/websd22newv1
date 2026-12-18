import { Inter } from "next/font/google"
import Providers from "./providers"
import "./globals.css"
import "./dark.css"
import "./dock.css"
import { SKRIP_TEMA } from "../lib/tema"

const inter = Inter({ subsets: ["latin"], display: "swap", variable: "--font-inter" })

export const metadata = {
  title: { default: "SD Negeri 22 Parepare", template: "%s · SD Negeri 22 Parepare" },
  description: "Website resmi SD Negeri 22 Parepare: profil sekolah, artikel, galeri, dan informasi akademik.",
  icons: { icon: "/tutwuri.ico", apple: "/icons/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "SD Negeri 22", statusBarStyle: "default" },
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
        {/* Pasang mode gelap sebelum halaman digambar agar tidak berkedip */}
        <script dangerouslySetInnerHTML={{ __html: SKRIP_TEMA }} />
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}
