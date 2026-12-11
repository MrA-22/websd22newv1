import Navbar from "../../components/layout/Navbar"
import Footer from "../../components/layout/Footer"
import { serverGet } from "../../lib/server"

export default async function PublicLayout({ children }) {
  // Identitas sekolah diambil di server (di-cache 5 menit) → navbar & footer langsung terisi
  const identitas = await serverGet("/identitas", 300)

  return (
    <div className="flex min-h-dvh flex-col bg-white">
      <Navbar initialIdentitas={identitas} />
      <main className="flex-1 pt-16">{children}</main>
      <Footer initialIdentitas={identitas} />
    </div>
  )
}
