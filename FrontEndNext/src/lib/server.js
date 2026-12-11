// Pengambilan data di SERVER (Server Components). Hasil di-cache Next.js (ISR),
// sehingga pengunjung publik mendapat HTML siap pakai tanpa menunggu API.
const API_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080/api").replace(/\/$/, "")

export async function serverGet(path, revalidate = 60) {
  try {
    const res = await fetch(API_URL + path, { next: { revalidate }, headers: { Accept: "application/json" } })
    if (!res.ok) return null
    return await res.json()
  } catch {
    return null // API belum siap → klien akan mengambil sendiri
  }
}
