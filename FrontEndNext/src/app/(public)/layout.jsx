import Navbar from "../../components/layout/Navbar"
import Footer from "../../components/layout/Footer"
import { serverGet } from "../../lib/server"

export default async function PublicLayout({ children }) {
  // Identitas dan profil diambil di server (di-cache) → navigasi & footer langsung terisi
  const [identitas, profil] = await Promise.all([serverGet("/identitas", 300), serverGet("/profil", 60)])
  return (
    <>
      <a href="#konten" className="sr-only z-[100] rounded-lg bg-blue-600 px-4 py-2 text-white focus:not-sr-only focus:fixed focus:left-4 focus:top-4">Lewati ke konten</a>
      <Navbar initialIdentitas={identitas} />
      {/* pb-28: ruang agar dock navigasi yang melayang di bawah tidak menutupi bagian akhir halaman */}
      <div className="flex min-h-dvh flex-col bg-white pb-28">
        <main id="konten" className="flex-1 pt-[env(safe-area-inset-top)]">{children}</main>
        <Footer initialIdentitas={identitas} initialProfil={profil} />
      </div>
    </>
  )
}
