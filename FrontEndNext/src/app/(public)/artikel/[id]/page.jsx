import DetailArtikel from "../../../../views/DetailArtikel"
import { serverGet } from "../../../../lib/server"

export const revalidate = 60

export async function generateMetadata({ params }) {
  const a = await serverGet(`/artikel/${params.id}`, 60)
  if (!a) return { title: "Artikel" }
  const desc = String(a.isi || "").replace(/\s+/g, " ").slice(0, 160)
  return {
    title: a.judul,
    description: desc,
    openGraph: { title: a.judul, description: desc, images: a.foto_url ? [a.foto_url] : [] },
  }
}

export default async function Page({ params }) {
  const data = await serverGet(`/artikel/${params.id}`, 60)
  return <DetailArtikel id={params.id} initial={data} />
}
