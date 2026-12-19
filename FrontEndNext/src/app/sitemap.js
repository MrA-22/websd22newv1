import { serverGet } from "../lib/server"

export const revalidate = 3600

function getSiteUrl() {
  const raw = (process.env.NEXT_PUBLIC_SITE_URL || "https://websisdemo.mrapro.site").trim().replace(/\/+$/, "")
  try {
    const u = new URL(raw)
    if (u.protocol === "https:" || u.protocol === "http:") return u.origin
  } catch {
    // abaikan URL tidak valid
  }
  return "https://websisdemo.mrapro.site"
}

export default async function sitemap() {
  const base = getSiteUrl()
  const now = new Date()

  const staticRoutes = [
    { path: "/", priority: 1.0, changeFrequency: "daily" },
    { path: "/artikel", priority: 0.9, changeFrequency: "daily" },
    { path: "/galery", priority: 0.8, changeFrequency: "weekly" },
    { path: "/kalender", priority: 0.8, changeFrequency: "weekly" },
    { path: "/ekstrakurikuler", priority: 0.8, changeFrequency: "weekly" },
    { path: "/ppdb", priority: 0.9, changeFrequency: "weekly" },
    { path: "/profil", priority: 0.8, changeFrequency: "monthly" },
    { path: "/contact", priority: 0.7, changeFrequency: "monthly" },
    { path: "/privasi", priority: 0.5, changeFrequency: "yearly" },
  ].map((r) => ({
    url: `${base}${r.path}`,
    lastModified: now,
    changeFrequency: r.changeFrequency,
    priority: r.priority,
  }))

  let artikelRoutes = []
  let albumRoutes = []

  try {
    const [artikel, album] = await Promise.all([
      serverGet("/artikel", 3600),
      serverGet("/album", 3600),
    ])
    if (Array.isArray(artikel)) {
      artikelRoutes = artikel
        .filter((a) => a && (a.id_artikel ?? a.id) != null)
        .slice(0, 200)
        .map((a) => ({
          url: `${base}/artikel/${a.id_artikel ?? a.id}`,
          lastModified: a.tanggal_upload ? new Date(a.tanggal_upload) : now,
          changeFrequency: "monthly",
          priority: 0.7,
        }))
    }
    if (Array.isArray(album)) {
      albumRoutes = album
        .filter((al) => al && al.id != null)
        .slice(0, 100)
        .map((al) => ({
          url: `${base}/galery/${al.id}`,
          lastModified: now,
          changeFrequency: "monthly",
          priority: 0.6,
        }))
    }
  } catch {
    // fallback ke rute statis bila server API sedang tidak terjangkau
  }

  return [...staticRoutes, ...artikelRoutes, ...albumRoutes]
}
