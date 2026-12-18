import { handleMockRequest } from "./mockDb"

// Pengambilan data di SERVER (Server Components). Jika NEXT_PUBLIC_API_URL tidak disetel,
// langsung membaca store in-memory agar SSR & build statis langsung terisi tanpa perlu server eksternal.
const API_URL = (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/$/, "")

export async function serverGet(path, revalidate = 60) {
  if (!API_URL) {
    try {
      const res = await handleMockRequest("GET", path)
      return res.status >= 200 && res.status < 300 ? res.data : null
    } catch {
      return null
    }
  }
  try {
    const res = await fetch(API_URL + path, { next: { revalidate }, headers: { Accept: "application/json" } })
    if (res.status === 404 && (path === "/ekskul" || path === "/dokumen")) {
      const local = await handleMockRequest("GET", path)
      return local.status >= 200 && local.status < 300 ? local.data : null
    }
    if (!res.ok) return null
    return await res.json()
  } catch {
    return null // API belum siap → klien akan mengambil sendiri
  }
}
