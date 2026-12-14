import AlbumDetail from "../../../../views/AlbumDetail"
import { serverGet } from "../../../../lib/server"

export const revalidate = 60

export async function generateMetadata({ params }) {
  const a = await serverGet(`/album/${params.id}`, 60)
  return { title: a?.judul || "Album" }
}

export default async function Page({ params }) {
  const data = await serverGet(`/album/${params.id}`, 60)
  return <AlbumDetail id={params.id} initial={data} />
}
