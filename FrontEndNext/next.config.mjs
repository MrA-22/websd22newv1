/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  compress: true,
  productionBrowserSourceMaps: false,
  output: "standalone",
  rewrites: async () => [
    {
      source: "/r/ppdb-8x9k2m",
      destination: "/ppdbpanel",
    },
  ],
  headers: async () => [
    {
      source: "/:all*(svg|png|ico|webp|jpg|jpeg)",
      headers: [{ key: "Cache-Control", value: "public, max-age=2592000, immutable" }],
    },
  ],
}

export default nextConfig