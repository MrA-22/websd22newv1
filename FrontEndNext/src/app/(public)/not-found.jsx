import Link from "next/link"

export default function NotFound() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center px-6 text-center">
      <p className="gradient-text text-7xl font-extrabold">404</p>
      <h1 className="mt-3 text-xl font-semibold text-slate-900">Halaman tidak ditemukan</h1>
      <p className="mt-1 text-slate-500">Alamat yang Anda buka tidak tersedia atau sudah dipindahkan.</p>
      <Link href="/" className="btn btn-primary mt-6">Kembali ke Beranda</Link>
    </div>
  )
}
