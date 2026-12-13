import { saveAs } from "file-saver"
import jsPDF from "jspdf"
import autoTable from "jspdf-autotable"

const namaBulan = (ym) => {
  const [y, m] = String(ym).split("-").map(Number)
  return y && m ? new Date(y, m - 1, 1).toLocaleDateString("id-ID", { month: "long", year: "numeric" }) : ym
}

const fileBase = (kelas, bulan) => `absensi_${String(kelas).replace(/[^\w-]+/g, "_")}_${bulan}`

/** rekap: { bulan, hari_tercatat, data: [{ nama_siswa, hadir, izin, sakit, alfa, persen_hadir }] } */
export async function exportAbsensiPDF({ namaKelas, rekap }) {
  const pdf = new jsPDF()
  const w = pdf.internal.pageSize.getWidth()
  pdf.setFontSize(15)
  pdf.text(`Rekap Absensi Kelas ${namaKelas}`, w / 2, 15, { align: "center" })
  pdf.setFontSize(11)
  pdf.text(`${namaBulan(rekap.bulan)} · ${rekap.hari_tercatat} hari tercatat`, w / 2, 22, { align: "center" })

  autoTable(pdf, {
    startY: 28,
    head: [["No", "Nama", "Hadir", "Izin", "Sakit", "Alfa", "Kehadiran"]],
    body: rekap.data.map((r, i) => {
      const total = r.hadir + r.izin + r.sakit + r.alfa
      return [i + 1, r.nama_siswa, r.hadir, r.izin, r.sakit, r.alfa, total ? `${r.persen_hadir}%` : "-"]
    }),
    styles: { fontSize: 10, halign: "center", lineWidth: 0.3, lineColor: [0, 0, 0] },
    headStyles: { fillColor: [59, 130, 246], textColor: 255, lineWidth: 0.5, lineColor: [0, 0, 0] },
    columnStyles: { 1: { halign: "left" } },
    alternateRowStyles: { fillColor: [245, 245, 245] },
    margin: { left: 14, right: 14 },
  })
  pdf.save(`${fileBase(namaKelas, rekap.bulan)}.pdf`)
}

// CSV dengan pemisah titik koma + BOM UTF-8: terbuka rapi di Excel (pengaturan Indonesia) dan Google Sheets.
export function exportAbsensiCSV({ namaKelas, rekap }) {
  const esc = (v) => {
    let t = String(v ?? "")
    if (/^[=+\-@]/.test(t)) t = "'" + t // cegah rumus dari nama yang diawali = + - @
    return /[;"\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t
  }
  const lines = [
    [`Rekap Absensi Kelas ${namaKelas}`, namaBulan(rekap.bulan)],
    [],
    ["No", "Nama", "Hadir", "Izin", "Sakit", "Alfa", "Kehadiran (%)"],
    ...rekap.data.map((r, i) => {
      const total = r.hadir + r.izin + r.sakit + r.alfa
      return [i + 1, r.nama_siswa, r.hadir, r.izin, r.sakit, r.alfa, total ? String(r.persen_hadir).replace(".", ",") : ""]
    }),
  ]
  const csv = "\uFEFF" + lines.map((l) => l.map(esc).join(";")).join("\r\n")
  saveAs(new Blob([csv], { type: "text/csv;charset=utf-8" }), `${fileBase(namaKelas, rekap.bulan)}.csv`)
}
