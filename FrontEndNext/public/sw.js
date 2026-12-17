/* Service worker sederhana: membuat situs bisa dipasang sebagai aplikasi dan menampilkan halaman offline.
   TIDAK menyimpan data API maupun halaman dashboard (data pribadi); hanya aset statis dan halaman offline. */
const CACHE = "sd22-v1"
const OFFLINE_URL = "/offline.html"
const MAKS_ASET = 120

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll([OFFLINE_URL, "/tutwuri.png", "/icons/icon-192.png"])).then(() => self.skipWaiting()))
})

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => k.startsWith("sd22-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  )
})

async function batasi(cache) {
  const ks = await cache.keys()
  if (ks.length > MAKS_ASET) await Promise.all(ks.slice(0, ks.length - MAKS_ASET).map((k) => cache.delete(k)))
}

self.addEventListener("fetch", (e) => {
  const req = e.request
  if (req.method !== "GET") return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return // API berada di origin lain: tidak disentuh
  if (url.pathname.startsWith("/api")) return

  // Halaman: selalu dari jaringan; bila offline tampilkan halaman offline (halaman pribadi tidak pernah disimpan)
  if (req.mode === "navigate") {
    e.respondWith(fetch(req).catch(() => caches.match(OFFLINE_URL)))
    return
  }

  // Aset statis bernama-hash dan gambar: cache dulu agar cepat
  if (url.pathname.startsWith("/_next/static/") || /\.(?:png|ico|svg|woff2?)$/.test(url.pathname)) {
    e.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        if (res.ok) {
          const salinan = res.clone()
          caches.open(CACHE).then((c) => c.put(req, salinan).then(() => batasi(c)))
        }
        return res
      }))
    )
  }
})
