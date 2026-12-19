// Dimuat hanya saat tombol Export ditekan (import dinamis) → tidak membebani halaman.
import { Document, Packer, Paragraph, Table, TableCell, TableRow, WidthType } from "docx"
import { saveAs } from "file-saver"
import jsPDF from "jspdf"
import autoTable from "jspdf-autotable"
import { hhmm } from "./format"

const norm = (h) => h?.trim().toLowerCase()

function cellText(jadwalKelas, hari, slot) {
  const j = jadwalKelas.find((x) => norm(x.hari) === norm(hari) && hhmm(x.jam_mulai) === slot.jamMulai)
  return j ? `${j.mapel?.mapel || "-"}\n${j.guru?.nama_guru || "-"}` : "-"
}

function loadLogo(url) {
  return new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = "anonymous"
    img.onload = () => {
      const c = document.createElement("canvas")
      c.width = img.width
      c.height = img.height
      c.getContext("2d").drawImage(img, 0, 0)
      resolve(c.toDataURL("image/png"))
    }
    img.onerror = () => resolve(null)
    img.src = url
  })
}

const fileName = (kelasList, ext) => (kelasList.length === 1 ? `Jadwal_Kelas_${kelasList[0].nama_kelas}.${ext}` : `Jadwal_Semua_Kelas.${ext}`)

export async function exportJadwalPDF({ kelasList, jadwal, slots, hariList, identitas }) {
  const pdf = new jsPDF("p", "mm", "a4")
  const pageWidth = pdf.internal.pageSize.getWidth()
  const logo = (identitas?.logo_url ? await loadLogo(identitas.logo_url) : null) || (await loadLogo("/tutwuri.png"))

  kelasList.forEach((kelas, index) => {
    const jadwalKelas = jadwal.filter((j) => String(j.kelas_id) === String(kelas.id_kelas))
    if (index > 0) pdf.addPage()
    if (logo) pdf.addImage(logo, "PNG", 15, 8, 15, 15)

    pdf.setFontSize(14)
    pdf.setFont(undefined, "bold")
    pdf.text(`JADWAL PELAJARAN KELAS ${kelas.nama_kelas}`, pageWidth / 2, 12, { align: "center" })

    autoTable(pdf, {
      head: [
        [{ content: "JAM KE", rowSpan: 2 }, { content: "WAKTU", rowSpan: 2 }, { content: "HARI", colSpan: hariList.length }],
        hariList.map((h) => ({ content: h.toUpperCase() })),
      ],
      body: slots.map((slot, i) => [
        i + 1,
        `${slot.jamMulai}-${slot.jamSelesai}`,
        ...hariList.map((h) => (slot.type === "mapel" ? cellText(jadwalKelas, h, slot) : "ISTIRAHAT")),
      ]),
      startY: 25,
      styles: { fontSize: 8, halign: "center", valign: "middle" },
      theme: "grid",
      margin: { left: 10, right: 10 },
      didParseCell: (d) => {
        if (d.section === "head" && d.row.index === 0) Object.assign(d.cell.styles, { fillColor: [0, 176, 240], textColor: 255, fontStyle: "bold" })
        if (d.section === "head" && d.row.index === 1) Object.assign(d.cell.styles, { fillColor: [255, 165, 0], textColor: 255, fontStyle: "bold" })
        if (d.section === "body") d.cell.styles.fillColor = [255, 255, 255]
        if (d.cell.raw === "ISTIRAHAT") Object.assign(d.cell.styles, { fillColor: [146, 208, 80], fontStyle: "bold" })
      },
    })

    pdf.setFontSize(9)
    pdf.setTextColor(100)
    pdf.text(`Halaman ${index + 1} / ${kelasList.length}`, pageWidth / 2, pdf.internal.pageSize.getHeight() - 8, { align: "center" })
    pdf.setTextColor(0)
  })

  pdf.save(fileName(kelasList, "pdf"))
}

export async function exportJadwalWord({ kelasList, jadwal, slots, hariList }) {
  const para = (text, opts = {}) => new Paragraph({ text, alignment: "center", ...opts })
  const sections = kelasList.map((kelas) => {
    const jadwalKelas = jadwal.filter((j) => String(j.kelas_id) === String(kelas.id_kelas))

    const rows = [
      new TableRow({ children: [
        new TableCell({ rowSpan: 2, children: [para("JAM KE", { bold: true })], shading: { fill: "f4cccc" } }),
        new TableCell({ rowSpan: 2, children: [para("WAKTU", { bold: true })], shading: { fill: "f4cccc" } }),
        new TableCell({ columnSpan: hariList.length, children: [para("HARI", { bold: true })], shading: { fill: "00b0f0" } }),
      ] }),
      new TableRow({ children: hariList.map((h) => new TableCell({ children: [para(h.toUpperCase(), { bold: true })], shading: { fill: "ffff00" } })) }),
      ...slots.map((slot, i) => new TableRow({ children: [
        new TableCell({ children: [para(String(i + 1))] }),
        new TableCell({ children: [para(`${slot.jamMulai}-${slot.jamSelesai}`)] }),
        ...hariList.map((h) => slot.type === "istirahat"
          ? new TableCell({ children: [para("ISTIRAHAT", { bold: true })], shading: { fill: "92d050" } })
          : new TableCell({ children: [para(cellText(jadwalKelas, h, slot))] })),
      ] })),
    ]

    return {
      properties: {},
      children: [
        new Paragraph({ text: `DAFTAR PELAJARAN KELAS ${kelas.nama_kelas}`, bold: true, size: 32, alignment: "center", spacing: { after: 300 } }),
        new Table({ rows, width: { size: 100, type: WidthType.PERCENTAGE } }),
      ],
    }
  })

  saveAs(await Packer.toBlob(new Document({ sections })), fileName(kelasList, "docx"))
}
