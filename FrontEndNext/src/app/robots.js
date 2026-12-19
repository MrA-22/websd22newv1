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

export default function robots() {
  const base = getSiteUrl()
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/adminhome",
          "/guru",
          "/orangtua",
          "/siswapanel",
          "/gurupanel",
          "/absensi",
          "/nilaipanel",
          "/nilaispanel",
          "/ppdbpanel",
          "/akun",
          "/logaktivitas",
          "/statuspanel",
          "/cadangan",
          "/notifikasi",
          "/catatanwali",
          "/rapor",
          "/eksporan",
          "/whatsappanel",
          "/api/",
        ],
      },
    ],
    sitemap: `${base}/sitemap.xml`,
  }
}
