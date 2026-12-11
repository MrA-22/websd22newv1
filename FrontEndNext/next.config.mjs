/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  compress: true,
  // Hasil build mandiri (image Docker kecil)
  output: "standalone",
  headers: async () => [
    {
      source: "/:all*(svg|png|ico|webp|jpg|jpeg)",
      headers: [{ key: "Cache-Control", value: "public, max-age=2592000, immutable" }],
    },
  ],
}

export default nextConfig
