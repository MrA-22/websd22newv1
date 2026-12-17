"use client"

import { AuthProvider } from "../lib/auth"
import { ToastProvider } from "../components/ui"
import PwaRegister from "../components/PwaRegister"

export default function Providers({ children }) {
  return (
    <ToastProvider>
      <AuthProvider>{children}</AuthProvider>
      <PwaRegister />
    </ToastProvider>
  )
}
