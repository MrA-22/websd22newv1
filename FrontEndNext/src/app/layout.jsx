import { Inter } from "next/font/google"
import Providers from "./providers"
import "./globals.css"

const inter = Inter({ subsets: ["latin"], display: "swap", variable: "--font-inter" })

export const metadata = {
  title: { default: "SD Negeri 22 Parepare", template: "%s · SD Negeri 22 Parepare" },
  description: "Website resmi SD Negeri 22 Parepare: profil sekolah, artikel, galeri, dan informasi akademik.",
  icons: { icon: "/tutwuri.ico" },
}

export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#ffffff",
}

export default function RootLayout({ children }) {
  return (
    <html lang="id" className={inter.variable}>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}
