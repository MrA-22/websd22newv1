"use client"

import { useMemo, useState } from "react"
import clsx from "clsx"
import {
  HiOutlineClock,
  HiOutlineDocumentDownload,
  HiOutlineDocumentText,
  HiOutlineLocationMarker,
  HiOutlineSparkles,
  HiOutlineUser,
} from "react-icons/hi"
import { getDokumen, getEkskul, getIdentitas, unduhDokumenUrl } from "../lib/api"
import { useQuery } from "../lib/hooks"
import { tanggal } from "../lib/format"
import { Badge, Button, Card, EmptyState, ErrorState, Skeleton, useToast } from "../components/ui"

const WARNA_KATEGORI = {
  Kepanduan: "blue",
  Olahraga: "green",
  Seni: "indigo",
  Akademik: "amber",
  Keagamaan: "slate",
  PPDB: "blue",
  Kesiswaan: "indigo",
  Ekstrakurikuler: "green",
}

export default function EkskulUnduhan({
  initialEkskul = null,
  initialDokumen = null,
  initialIdentitas = null,
}) {
  const toast = useToast()
  const ekskul = useQuery("/ekskul", getEkskul, { persist: true, initialData: initialEkskul })
  const dokumen = useQuery("/dokumen", getDokumen, { persist: true, initialData: initialDokumen })
  const identitas = useQuery("/identitas", getIdentitas, { persist: true, initialData: initialIdentitas })

  const [kategori, setKategori] = useState("Semua")
  const [mengunduh, setMengunduh] = useState("")

  const daftarEkskul = useMemo(() => ekskul.data || [], [ekskul.data])
  const daftarKategori = useMemo(() => {
    const unik = [...new Set(daftarEkskul.map((e) => e.kategori).filter(Boolean))]
    return ["Semua", ...unik]
  }, [daftarEkskul])

  const ekskulTampil = useMemo(
    () => (kategori === "Semua" ? daftarEkskul : daftarEkskul.filter((e) => e.kategori === kategori)),
    [daftarEkskul, kategori]
  )

  const daftarDokumen = useMemo(() => {
    const list = dokumen.data || []
    const ta = identitas.data?.tahun_ajaran
    if (!ta) return list
    return list.map((d) =>
      d.id === "kalender-pendidikan" ? { ...d, judul: `Kalender Pendidikan TA ${ta}` } : d
    )
  }, [dokumen.data, identitas.data?.tahun_ajaran])

  const unduhDokumen = async (doc) => {
    setMengunduh(doc.id)
    try {
      if (doc.ada_file) {
        const res = await fetch(unduhDokumenUrl(doc.id))
        if (!res.ok) throw new Error(`Gagal mengunduh file (${res.status})`)
        const blob = await res.blob()
        const url = URL.createObjectURL(blob)
        const a = document.createElement("a")
        a.href = url
        a.download = doc.nama_file || `${doc.id}.${String(doc.format || "pdf").toLowerCase()}`
        document.body.appendChild(a)
        a.click()
        a.remove()
        URL.revokeObjectURL(url)
        toast.success(`${doc.judul} berhasil diunduh`)
        return
      }
      const { jsPDF } = await import("jspdf")
      const pdf = new jsPDF({ unit: "mm", format: "a4" })
      const id = identitas.data || {}
      const namaSekolah = id.nama_sekolah || "Website Resmi Sekolah"

      pdf.setFont("helvetica", "bold")
      pdf.setFontSize(14)
      pdf.text(namaSekolah.toUpperCase(), 20, 22)

      pdf.setFont("helvetica", "normal")
      pdf.setFontSize(9.5)
      if (id.alamat_sekolah) pdf.text(String(id.alamat_sekolah), 20, 28)
      const kontak = [id.email, id.noponsel].filter(Boolean).join(" · ")
      if (kontak) pdf.text(kontak, 20, 33)

      pdf.setDrawColor(203, 213, 225)
      pdf.line(20, 37, 190, 37)

      pdf.setFont("helvetica", "bold")
      pdf.setFontSize(15)
      pdf.text(doc.judul, 20, 48)

      pdf.setFont("helvetica", "normal")
      pdf.setFontSize(10)
      pdf.setTextColor(100, 116, 139)
      pdf.text(`Kategori: ${doc.kategori} · Diperbarui: ${tanggal(doc.diperbarui)}`, 20, 55)

      pdf.setTextColor(15, 23, 42)
      pdf.setFontSize(11)
      let y = 66
      const deskLines = pdf.splitTextToSize(doc.deskripsi || "", 170)
      pdf.text(deskLines, 20, y)
      y += deskLines.length * 6 + 6

      for (const baris of doc.isi || []) {
        const wrapped = pdf.splitTextToSize(String(baris), 166)
        if (y + wrapped.length * 6 > 270) {
          pdf.addPage()
          y = 24
        }
        pdf.text(wrapped, 22, y)
        y += wrapped.length * 6 + 3
      }

      if (id.namakp_sekolah) {
        y = Math.max(y + 12, 220)
        if (y > 265) {
          pdf.addPage()
          y = 30
        }
        pdf.setFontSize(10)
        pdf.text("Mengetahui,", 135, y)
        pdf.text("Kepala Sekolah", 135, y + 6)
        pdf.setFont("helvetica", "bold")
        pdf.text(id.namakp_sekolah, 135, y + 24)
      }

      pdf.save(`${doc.id}.pdf`)
      toast.success(`${doc.judul} berhasil diunduh`)
    } catch (err) {
      toast.error("Gagal membuat dokumen: " + (err?.message || "coba lagi"))
    } finally {
      setMengunduh("")
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-12 px-4 py-10 sm:px-6">
      <header>
        <h1 className="gradient-text text-3xl font-extrabold">Ekstrakurikuler &amp; Unduhan</h1>
        <p className="mt-1 text-sm text-slate-500">
          Program pengembangan minat bakat siswa serta dokumen resmi sekolah yang dapat diunduh.
        </p>
      </header>

      {/* ===== EKSTRAKURIKULER ===== */}
      <section aria-labelledby="judul-ekskul">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 id="judul-ekskul" className="flex items-center gap-2 text-xl font-bold text-slate-900">
            <HiOutlineSparkles className="h-6 w-6 text-blue-600" aria-hidden="true" /> Ekstrakurikuler Sekolah
          </h2>
          {daftarKategori.length > 1 && (
            <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filter kategori ekstrakurikuler">
              {daftarKategori.map((k) => (
                <button
                  key={k}
                  type="button"
                  role="tab"
                  aria-selected={kategori === k}
                  onClick={() => setKategori(k)}
                  className={clsx(
                    "rounded-lg px-3 py-1.5 text-xs font-semibold transition",
                    kategori === k
                      ? "bg-blue-600 text-white shadow-sm"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  )}
                >
                  {k}
                </button>
              ))}
            </div>
          )}
        </div>

        {ekskul.error && !ekskul.data ? (
          <Card><ErrorState error={ekskul.error} onRetry={ekskul.refetch} /></Card>
        ) : ekskul.loading && !ekskul.data ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-44 rounded-2xl" />)}
          </div>
        ) : ekskulTampil.length === 0 ? (
          <Card><EmptyState icon={HiOutlineSparkles} title="Belum ada ekstrakurikuler" /></Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {ekskulTampil.map((item) => (
              <Card key={item.id} className="flex h-full flex-col justify-between p-5 transition hover:-translate-y-0.5 hover:shadow-lift">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-base font-bold text-slate-900">{item.nama}</h3>
                    <Badge color={WARNA_KATEGORI[item.kategori] || "slate"}>{item.kategori}</Badge>
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.deskripsi}</p>
                </div>

                <dl className="mt-4 space-y-1.5 border-t border-slate-100 pt-3 text-xs text-slate-500">
                  <div className="flex items-center gap-2">
                    <HiOutlineClock className="h-4 w-4 shrink-0 text-blue-600" aria-hidden="true" />
                    <dd>{item.hari} · {item.jam}</dd>
                  </div>
                  {item.lokasi && (
                    <div className="flex items-center gap-2">
                      <HiOutlineLocationMarker className="h-4 w-4 shrink-0 text-blue-600" aria-hidden="true" />
                      <dd>{item.lokasi}</dd>
                    </div>
                  )}
                  {item.pembina && (
                    <div className="flex items-center gap-2">
                      <HiOutlineUser className="h-4 w-4 shrink-0 text-blue-600" aria-hidden="true" />
                      <dd>Pembina: {item.pembina}</dd>
                    </div>
                  )}
                </dl>
              </Card>
            ))}
          </div>
        )}
      </section>

      {/* ===== PUSAT UNDUHAN DOKUMEN ===== */}
      <section id="unduhan" aria-labelledby="judul-unduhan">
        <div className="mb-4">
          <h2 id="judul-unduhan" className="flex items-center gap-2 text-xl font-bold text-slate-900">
            <HiOutlineDocumentText className="h-6 w-6 text-blue-600" aria-hidden="true" /> Pusat Unduhan Dokumen
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Unduh dokumen resmi sekolah dalam format PDF.
          </p>
        </div>

        {dokumen.error && !dokumen.data ? (
          <Card><ErrorState error={dokumen.error} onRetry={dokumen.refetch} /></Card>
        ) : dokumen.loading && !dokumen.data ? (
          <div className="grid gap-4 sm:grid-cols-2">
            {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-36 rounded-2xl" />)}
          </div>
        ) : daftarDokumen.length === 0 ? (
          <Card><EmptyState icon={HiOutlineDocumentText} title="Belum ada dokumen tersedia" /></Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {daftarDokumen.map((doc) => (
              <Card key={doc.id} className="flex flex-col justify-between gap-4 p-5">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Badge color={WARNA_KATEGORI[doc.kategori] || "slate"}>{doc.kategori}</Badge>
                    <span className="text-xs text-slate-400">
                      {doc.format || "PDF"} · Diperbarui {tanggal(doc.diperbarui)}
                    </span>
                  </div>
                  <h3 className="mt-2.5 text-base font-bold text-slate-900">{doc.judul}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-slate-600">{doc.deskripsi}</p>
                </div>

                <div className="flex items-center justify-between border-t border-slate-100 pt-3">
                  <span className="text-xs font-medium text-slate-500">{doc.ukuran || "Dokumen Resmi"}</span>
                  <Button
                    size="sm"
                    variant="soft"
                    icon={HiOutlineDocumentDownload}
                    loading={mengunduh === doc.id}
                    onClick={() => unduhDokumen(doc)}
                  >
                    Unduh {doc.format || "PDF"}
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
