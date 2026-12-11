import ArtikelHome from "../../../views/ArtikelHome"
import { serverGet } from "../../../lib/server"

export const metadata = { title: "Artikel" }
export const revalidate = 60

export default async function Page() {
  const data = await serverGet("/artikel", 60)
  return <ArtikelHome initial={data} />
}
