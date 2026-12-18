import EkskulUnduhan from "../../../views/EkskulUnduhan"
import { serverGet } from "../../../lib/server"

export const metadata = {
  title: "Ekstrakurikuler & Unduhan",
  description: "Daftar kegiatan ekstrakurikuler siswa dan pusat unduhan dokumen resmi sekolah.",
}
export const revalidate = 60

export default async function Page() {
  const [ekskul, dokumen, identitas] = await Promise.all([
    serverGet("/ekskul", 60),
    serverGet("/dokumen", 60),
    serverGet("/identitas", 300),
  ])
  return (
    <EkskulUnduhan
      initialEkskul={ekskul}
      initialDokumen={dokumen}
      initialIdentitas={identitas}
    />
  )
}
