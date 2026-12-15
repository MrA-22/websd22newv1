// Manifest PWA: situs dapat dipasang ke layar utama HP ("Tambahkan ke layar utama").
export default function manifest() {
  return {
    name: "SD Negeri 22 Parepare",
    short_name: "SD 22",
    description: "Website resmi sekolah: informasi, absensi, nilai, dan portal orang tua.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#2563eb",
    lang: "id",
    icons: [
      { src: "/tutwuri.png", sizes: "950x950", type: "image/png", purpose: "any" },
      { src: "/tutwuri.png", sizes: "950x950", type: "image/png", purpose: "maskable" },
    ],
  }
}
