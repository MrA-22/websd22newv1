"use client"

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react"
import { usePathname, useRouter } from "next/navigation"
import { clearSession, getSession, saveSession } from "./http"
import { loginUser } from "./api"

const AuthContext = createContext(null)

export const homeFor = (role) => ({ admin: "/adminhome", guru: "/guru", siswa: "/orangtua" }[role] || "/")

export function AuthProvider({ children }) {
  // Sesi hanya ada di browser (localStorage) → dibaca setelah mount, bukan saat render server
  const [session, setSession] = useState(null)
  const [ready, setReady] = useState(false)
  const router = useRouter()

  useEffect(() => {
    setSession(getSession())
    setReady(true)
  }, [])

  const login = useCallback(async (credentials) => {
    const res = await loginUser(credentials)
    const next = {
      token: res.token,
      role: res.role,
      user: res.data,
      exp: Date.now() + (res.expires_in || 43200) * 1000,
    }
    saveSession(next)
    setSession(next)
    return next
  }, [])

  const logout = useCallback(() => {
    clearSession()
    setSession(null)
    router.replace("/")
  }, [router])

  useEffect(() => {
    const onExpired = () => {
      setSession(null)
      router.replace("/loginadmin?expired=1")
    }
    window.addEventListener("auth:expired", onExpired)
    return () => window.removeEventListener("auth:expired", onExpired)
  }, [router])

  const value = useMemo(
    () => ({ session, ready, role: session?.role ?? null, user: session?.user ?? null, login, logout }),
    [session, ready, login, logout]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)

/** Halaman hanya untuk role tertentu. Tanpa sesi → ke halaman login. */
export function RequireAuth({ roles, loginPath = "/loginadmin", children }) {
  const { role, ready } = useAuth()
  const router = useRouter()
  const pathname = usePathname()
  const allowed = !!role && (!roles || roles.includes(role))

  useEffect(() => {
    if (!ready) return
    if (!role) router.replace(`${loginPath}?from=${encodeURIComponent(pathname)}`)
    else if (!allowed) router.replace(homeFor(role))
  }, [ready, role, allowed, router, pathname, loginPath])

  if (!ready || !allowed) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center" aria-busy="true">
        <span className="h-8 w-8 animate-spin rounded-full border-4 border-blue-200 border-t-blue-600" />
      </div>
    )
  }

  return children
}
