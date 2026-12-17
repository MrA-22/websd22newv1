/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  compress: true,
  // Hasil build mandiri (image Docker kecil)
  output: "standalone",
  headers: async () => [
    {
      // Service worker tidak boleh di-cache lama agar pembaruan cepat sampai ke pengguna
      source: "/sw.js",
      headers: [
        { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
        { key: "Service-Worker-Allowed", value: "/" },
      ],
    },
    {
      source: "/:all*(svg|png|ico|webp|jpg|jpeg)",
      headers: [{ key: "Cache-Control", value: "public, max-age=2592000, immutable" }],
    },
  ],
}

export default nextConfig
