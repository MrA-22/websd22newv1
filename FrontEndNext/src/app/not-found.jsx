import Link from "next/link"

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <p className="gradient-text text-7xl font-extrabold">404</p>
      <h1 className="mt-3 text-xl font-semibold text-slate-900">Halaman tidak ditemukan</h1>
      <Link href="/" className="btn btn-primary mt-6">Kembali ke Beranda</Link>
    </div>
  )
}
