import Link from "next/link"
import { HiOutlineStar } from "react-icons/hi"
import { TINGKAT_WARNA } from "../lib/profil"
import { Badge, Card } from "./ui"

/** Prestasi terbaru di beranda (data dari /profil; API sudah mengurutkan tahun terbaru lebih dulu). Tersembunyi bila belum ada. */
export default function PrestasiBeranda({ prestasi }) {
  const semua = Array.isArray(prestasi) ? prestasi : []
  const list = semua.slice(0, 6)
  if (list.length === 0) return null
  return (
    <section aria-labelledby="judul-prestasi">
      <div className="mb-5 flex items-center justify-between gap-3">
        <h2 id="judul-prestasi" className="flex items-center gap-2 text-xl font-bold text-slate-900 sm:text-2xl">
          <HiOutlineStar className="h-6 w-6 text-amber-500" aria-hidden="true" /> Prestasi Sekolah
        </h2>
        <Link href="/profil#prestasi" className="shrink-0 text-sm font-semibold text-blue-600 hover:underline">
          {semua.length > list.length ? `Lihat semua (${semua.length})` : "Lihat detail"} →
        </Link>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {list.map((p) => (
          <li key={p.id}>
            <Card className="flex h-full gap-4 p-4">
              <span className="flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-2xl bg-amber-50 text-amber-700">
                <HiOutlineStar className="h-4 w-4" aria-hidden="true" />
                <span className="text-xs font-bold leading-tight">{p.tahun}</span>
              </span>
              <div className="min-w-0">
                <p className="font-semibold leading-snug text-slate-900">{p.judul}</p>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <Badge color={TINGKAT_WARNA[p.tingkat] || "slate"}>{p.tingkat}</Badge>
                  {p.peraih && <span className="truncate text-sm text-slate-500">{p.peraih}</span>}
                </div>
              </div>
            </Card>
          </li>
        ))}
      </ul>
    </section>
  )
}
