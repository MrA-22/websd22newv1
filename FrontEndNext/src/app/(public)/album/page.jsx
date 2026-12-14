import AlbumGrid from "../../../components/AlbumGrid"
import { serverGet } from "../../../lib/server"

export const metadata = { title: "Album Kegiatan" }
export const revalidate = 60

export default async function Page() {
  const data = await serverGet("/album", 60)
  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <h1 className="gradient-text text-3xl font-extrabold">Album Kegiatan</h1>
      <p className="mb-8 mt-1 text-sm text-slate-500">Dokumentasi foto kegiatan sekolah.</p>
      <AlbumGrid initial={data} />
    </div>
  )
}
