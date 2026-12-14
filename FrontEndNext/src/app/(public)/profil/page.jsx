import Profil from "../../../views/Profil"
import { serverGet } from "../../../lib/server"

export const metadata = { title: "Profil Sekolah" }
export const revalidate = 60

export default async function Page() {
  const data = await serverGet("/profil", 60)
  return <Profil initial={data} />
}
