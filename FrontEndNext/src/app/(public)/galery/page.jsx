import GaleryHome from "../../../views/GaleryHome"
import { serverGet } from "../../../lib/server"

export const metadata = { title: "Galeri" }
export const revalidate = 60

export default async function Page() {
  const data = await serverGet("/artikel", 60)
  return <GaleryHome initial={data} />
}
