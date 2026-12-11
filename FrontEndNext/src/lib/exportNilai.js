import { AlignmentType, Document, Packer, Paragraph, Table, TableCell, TableRow, WidthType } from "docx"
import { saveAs } from "file-saver"
import jsPDF from "jspdf"
import autoTable from "jspdf-autotable"

/** Susun baris peringkat satu kelas. students: [{ nama, nilai: {mapel: angka}, rata }] */
function prepare(kelas, students, mapelList) {
  const rows = students.filter((s) => String(s.kelas_id) === String(kelas.id_kelas)).sort((a, b) => b.rata - a.rata)
  const mapel = mapelList.filter((m) => rows.some((s) => s.nilai[m] !== undefined))
  return { rows, mapel }
}

const fileName = (kelasList, ext) => (kelasList.length === 1 ? `nilai_${kelasList[0].nama_kelas}.${ext}` : `nilai_semua_kelas.${ext}`)

export async function exportNilaiPDF({ kelasList, students, mapelList }) {
  const pdf = new jsPDF()
  const pageWidth = pdf.internal.pageSize.getWidth()

  kelasList.forEach((kelas, idx) => {
    const { rows, mapel } = prepare(kelas, students, mapelList)
    if (idx > 0) pdf.addPage()

    pdf.setFontSize(16)
    pdf.setTextColor(0)
    pdf.text(`Daftar Nilai Siswa Kelas ${kelas.nama_kelas}`, pageWidth / 2, 15, { align: "center" })

    const blue = { fillColor: [59, 130, 246], textColor: 255 }
    const tint = [[252, 211, 77], [251, 191, 36], [253, 186, 116], [254, 202, 202], [186, 230, 253]]

    autoTable(pdf, {
      startY: 22,
      head: [
        [
          { content: "Rank", rowSpan: 2, styles: { ...blue, halign: "center", valign: "middle" } },
          { content: "Nama", rowSpan: 2, styles: { ...blue, halign: "left", valign: "middle" } },
          ...(mapel.length ? [{ content: "Mata Pelajaran", colSpan: mapel.length, styles: { ...blue, halign: "center" } }] : []),
          { content: "Rata-rata", rowSpan: 2, styles: { fillColor: [34, 197, 94], textColor: 255, halign: "center", valign: "middle" } },
        ],
        mapel.map((m, i) => ({ content: m, styles: { fillColor: tint[i % tint.length], textColor: 0, halign: "center" } })),
      ],
      body: rows.map((s, i) => [i + 1, s.nama, ...mapel.map((m) => s.nilai[m] ?? "-"), s.rata]),
      styles: { fontSize: 10, valign: "middle", halign: "center", lineWidth: 0.3, lineColor: [0, 0, 0] },
      headStyles: { lineWidth: 0.5, lineColor: [0, 0, 0] },
      columnStyles: { 1: { halign: "left" } },
      alternateRowStyles: { fillColor: [245, 245, 245] },
      margin: { left: 14, right: 14 },
    })
  })

  pdf.save(fileName(kelasList, "pdf"))
}

export async function exportNilaiWord({ kelasList, students, mapelList }) {
  const cell = (text, opts = {}) =>
    new TableCell({ children: [new Paragraph({ text: String(text), alignment: opts.left ? AlignmentType.LEFT : AlignmentType.CENTER })], shading: opts.fill ? { fill: opts.fill } : undefined })

  const sections = kelasList.map((kelas) => {
    const { rows, mapel } = prepare(kelas, students, mapelList)

    const table = new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({ tableHeader: true, children: [cell("Rank", { fill: "3B82F6" }), cell("Nama", { fill: "3B82F6", left: true }), ...mapel.map((m) => cell(m, { fill: "FCD34D" })), cell("Rata-rata", { fill: "22C55E" })] }),
        ...rows.map((s, i) => new TableRow({ children: [cell(i + 1), cell(s.nama, { left: true }), ...mapel.map((m) => cell(s.nilai[m] ?? "-")), cell(s.rata, { fill: "BBF7D0" })] })),
      ],
    })

    return {
      children: [new Paragraph({ text: `Daftar Nilai Kelas ${kelas.nama_kelas}`, heading: "Heading1", alignment: AlignmentType.CENTER, spacing: { after: 240 } }), table],
    }
  })

  saveAs(await Packer.toBlob(new Document({ sections })), fileName(kelasList, "docx"))
}
