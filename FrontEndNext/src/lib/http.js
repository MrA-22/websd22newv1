// Klien HTTP: token otomatis, error seragam, cache GET (stale-while-revalidate), dedupe request.
export const API_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080/api").replace(/\/$/, "")

const AUTH_KEY = "sd22_auth"

export class ApiError extends Error {
  constructor(message, status = 0, errors = null) {
    super(message)
    this.name = "ApiError"
    this.status = status
    this.errors = errors
  }
}

// ---------- cache GET ----------
const cache = new Map() // key -> { data, ts }
const inflight = new Map() // key -> Promise

export function cacheGet(key) {
  return cache.get(key)
}

export function invalidate(...prefixes) {
  for (const key of [...cache.keys()]) {
    if (prefixes.some((p) => key.startsWith(p))) cache.delete(key)
  }
  try {
    for (const k of Object.keys(localStorage)) {
      if (k.startsWith("sd22:q:") && prefixes.some((p) => k.slice(7).startsWith(p))) localStorage.removeItem(k)
    }
  } catch { /* abaikan */ }
}

// ---------- sesi ----------
export function getSession() {
  try {
    const raw = localStorage.getItem(AUTH_KEY)
    if (!raw) return null
    const s = JSON.parse(raw)
    if (!s?.token || (s.exp && s.exp < Date.now())) {
      localStorage.removeItem(AUTH_KEY)
      return null
    }
    return s
  } catch {
    return null
  }
}

export function saveSession(session) {
  localStorage.setItem(AUTH_KEY, JSON.stringify(session))
  // Data publik yang ter-cache (mis. daftar guru ringkas) tidak boleh dipakai untuk sesi yang baru login
  cache.clear()
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith("sd22:q:")) localStorage.removeItem(k)
  } catch { /* abaikan */ }
}

export function clearSession() {
  localStorage.removeItem(AUTH_KEY)
  cache.clear()
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith("sd22:q:")) localStorage.removeItem(k)
  } catch { /* abaikan */ }
}

// ---------- request ----------
async function send(path, { method = "GET", body, query, signal, timeout = 25000 } = {}) {
  const url = new URL(API_URL + path)
  if (query) Object.entries(query).forEach(([k, v]) => v != null && v !== "" && url.searchParams.set(k, v))

  const headers = { Accept: "application/json" }
  const session = getSession()
  if (session?.token) headers.Authorization = `Bearer ${session.token}`

  let payload
  if (body instanceof FormData) {
    payload = body
  } else if (body !== undefined) {
    headers["Content-Type"] = "application/json"
    payload = JSON.stringify(body)
  }

  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), timeout)
  signal?.addEventListener("abort", () => ctrl.abort())

  let res
  try {
    res = await fetch(url, { method, headers, body: payload, signal: ctrl.signal })
  } catch (err) {
    if (signal?.aborted) throw err
    throw new ApiError(
      err.name === "AbortError" ? "Server terlalu lama merespon. Coba lagi." : "Tidak dapat terhubung ke server. Periksa koneksi internet.",
      0
    )
  } finally {
    clearTimeout(timer)
  }

  let json = null
  const text = await res.text()
  try {
    json = text ? JSON.parse(text) : null
  } catch {
    json = null
  }

  if (!res.ok) {
    if (res.status === 401 && session) {
      clearSession()
      window.dispatchEvent(new CustomEvent("auth:expired"))
    }
    throw new ApiError(json?.message || `Terjadi kesalahan (${res.status})`, res.status, json?.errors)
  }

  return json
}

/** GET dengan cache. ttl = lama data dianggap segar (ms). */
export function get(path, { query, ttl = 30000, force = false, signal } = {}) {
  const key = path + (query ? "?" + new URLSearchParams(query).toString() : "")
  const hit = cache.get(key)

  if (!force && hit && Date.now() - hit.ts < ttl) return Promise.resolve(hit.data)
  if (inflight.has(key)) return inflight.get(key)

  const p = send(path, { query, signal })
    .then((data) => {
      cache.set(key, { data, ts: Date.now() })
      return data
    })
    .finally(() => inflight.delete(key))

  inflight.set(key, p)
  return p
}

export const post = (path, body) => send(path, { method: "POST", body })
export const put = (path, body) => send(path, { method: "PUT", body })
export const del = (path) => send(path, { method: "DELETE" })

/** Unduh file (mis. CSV) dengan token login; nama file diambil dari header Content-Disposition. */
export async function unduh(path, query, namaDefault = "data.csv") {
  const url = new URL(API_URL + path)
  if (query) Object.entries(query).forEach(([k, v]) => v != null && v !== "" && url.searchParams.set(k, v))
  const headers = {}
  const session = getSession()
  if (session?.token) headers.Authorization = `Bearer ${session.token}`

  let res
  try {
    res = await fetch(url, { headers })
  } catch {
    throw new ApiError("Tidak dapat terhubung ke server. Periksa koneksi internet.", 0)
  }
  if (!res.ok) {
    let msg = `Gagal mengunduh (${res.status})`
    try { msg = (await res.json())?.message || msg } catch { /* bukan JSON */ }
    throw new ApiError(msg, res.status)
  }
  const blob = await res.blob()
  const nama = /filename="?([^";]+)"?/.exec(res.headers.get("Content-Disposition") || "")?.[1] || namaDefault
  const a = document.createElement("a")
  a.href = URL.createObjectURL(blob)
  a.download = nama
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 1500)
  return nama
}
