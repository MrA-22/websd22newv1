export default function manifest() {
  return {
    id: "/",
    name: "SEKOLAH NEGERI R4",
    short_name: "SEKOLAH NEGERI R4",
    description: "Portal sekolah dan orang tua: nilai, kehadiran, jadwal, pengumuman, dan PPDB.",
    lang: "id",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#ffffff",
    theme_color: "#2563eb",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Masuk Orang Tua", short_name: "Orang Tua", url: "/loginorangtua" },
      { name: "PPDB Online", short_name: "PPDB", url: "/ppdb" },
    ],
  }
}
