import { serverGet } from "../lib/server"

export default async function manifest() {
  const identitas = await serverGet("/identitas", 60)
  const nama = (identitas?.nama_sekolah || "").trim() || "Website Sekolah"
  const shortName = nama.length > 20 ? nama.slice(0, 20).trim() : nama
  const customLogo = (identitas?.logo_url || "").trim()

  const icons = customLogo
    ? [
        { src: customLogo, sizes: "512x512", type: "image/png", purpose: "any" },
        { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
        { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      ]
    : [
        { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
        { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
        { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      ]

  return {
    id: "/",
    name: nama,
    short_name: shortName,
    description: `Portal ${nama}: nilai, kehadiran, jadwal, pengumuman, dan PPDB.`,
    lang: "id",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#ffffff",
    theme_color: "#2563eb",
    icons,
    shortcuts: [
      { name: "Masuk Orang Tua", short_name: "Orang Tua", url: "/loginorangtua" },
      { name: "PPDB Online", short_name: "PPDB", url: "/ppdb" },
    ],
  }
}
