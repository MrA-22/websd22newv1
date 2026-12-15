/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  compress: true,
  productionBrowserSourceMaps: false,
  // Hasil build mandiri (image Docker kecil)
  output: "standalone",
  rewrites: async () => [
    {
      source: "/r/ppdb-8x9k2m",
      destination: "/ppdbpanel",
    },
    // Tambahkan mapping path acak lain sesuai kebutuhan
  ],
  headers: async () => [
    {
      source: "/:all*(svg|png|ico|webp|jpg|jpeg)",
      headers: [{ key: "Cache-Control", value: "public, max-age=2592000, immutable" }],
    },
  ],
}

export default nextConfig