import Home from "../../views/Home"
import { serverGet } from "../../lib/server"

export const revalidate = 60

export default async function Page() {
  const data = await serverGet("/beranda", 60)
  return <Home initial={data} />
}
