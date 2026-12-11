"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { cacheGet, invalidate } from "./http"

const PERSIST = "sd22:q:"

function readPersist(key) {
  try {
    const raw = localStorage.getItem(PERSIST + key)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

/**
 * Ambil data dengan pola "stale-while-revalidate":
 * data lama (memori / localStorage bila persist) tampil seketika, lalu diperbarui di latar belakang.
 */
export function useQuery(key, fetcher, { enabled = true, persist = false, initialData = null } = {}) {
  const fetchRef = useRef(fetcher)
  fetchRef.current = fetcher

  // Data awal dari server (SSR/ISR) atau cache memori. localStorage dibaca setelah mount
  // agar HTML server dan klien selalu sama (tidak ada hydration mismatch).
  const [data, setData] = useState(() => initialData ?? cacheGet(key)?.data ?? null)
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(enabled && data == null)
  const alive = useRef(true)
  const hadInitial = useRef(initialData != null)

  const load = useCallback(async () => {
    try {
      const res = await fetchRef.current()
      if (!alive.current) return
      setData(res)
      setError(null)
      if (persist) {
        try { localStorage.setItem(PERSIST + key, JSON.stringify({ ts: Date.now(), data: res })) } catch { /* penuh */ }
      }
    } catch (err) {
      if (alive.current) setError(err)
    } finally {
      if (alive.current) setLoading(false)
    }
  }, [key, persist])

  useEffect(() => {
    alive.current = true
    if (persist && data == null) {
      const saved = readPersist(key)
      if (saved?.data != null) { setData(saved.data); setLoading(false) }
    }
    // Data dari server masih segar → tidak perlu mengambil ulang saat pertama tampil
    if (enabled && !hadInitial.current) load()
    hadInitial.current = false
    return () => { alive.current = false }
  }, [load, enabled]) // eslint-disable-line react-hooks/exhaustive-deps

  const refetch = useCallback(async () => {
    invalidate(key)
    return load()
  }, [key, load])

  return { data, error, loading, refetch, setData }
}

export function useDebounce(value, delay = 250) {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), delay)
    return () => clearTimeout(t)
  }, [value, delay])
  return v
}

export function usePagination(items, pageSize = 10) {
  const [page, setPage] = useState(1)
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize))

  useEffect(() => {
    if (page > totalPages) setPage(totalPages)
  }, [page, totalPages])

  const slice = useMemo(() => items.slice((page - 1) * pageSize, page * pageSize), [items, page, pageSize])

  return { page, setPage, totalPages, slice, total: items.length, from: items.length ? (page - 1) * pageSize + 1 : 0, to: Math.min(page * pageSize, items.length) }
}

/** Kunci body scroll saat modal/drawer terbuka. */
export function useScrollLock(locked) {
  useEffect(() => {
    if (!locked) return
    const prev = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => { document.body.style.overflow = prev }
  }, [locked])
}

export function useEscape(handler, active = true) {
  useEffect(() => {
    if (!active) return
    const onKey = (e) => e.key === "Escape" && handler()
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [handler, active])
}
