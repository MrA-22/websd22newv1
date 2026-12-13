// Dimuat hanya saat tombol "Unduh Rapor" ditekan (import dinamis).
import jsPDF from "jspdf"
import autoTable from "jspdf-autotable"

const predikat = (n) => (n >= 90 ? "A" : n >= 80 ? "B" : n >= 70 ? "C" : "D")

function loadLogo(url) {
  return new Promise((resolve) => {
    const img = new Image()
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

/** data: { siswa, nilai[], rata_rata, peringkat, jumlah_dinilai }, absensi: { ringkasan }, identitas */
export async function exportRaporPDF({ data, absensi, identitas }) {
  const pdf = new jsPDF("p", "mm", "a4")
  const W = pdf.internal.pageSize.getWidth()
  const s = data.siswa
  const logo = await loadLogo("/tutwuri.png")

  if (logo) pdf.addImage(logo, "PNG", 15, 10, 18, 18)
  pdf.setFont(undefined, "bold")
  pdf.setFontSize(15)
  pdf.text((identitas?.nama_sekolah || "SEKOLAH").toUpperCase(), W / 2, 16, { align: "center" })
  pdf.setFont(undefined, "normal")
  pdf.setFontSize(9)
  pdf.text(identitas?.alamat_sekolah || "", W / 2, 22, { align: "center", maxWidth: W - 70 })
  pdf.setLineWidth(0.6)
  pdf.line(15, 31, W - 15, 31)

  pdf.setFont(undefined, "bold")
  pdf.setFontSize(13)
  pdf.text("LAPORAN HASIL BELAJAR", W / 2, 40, { align: "center" })

  pdf.setFontSize(10)
  const info = [
    ["Nama", s.nama_siswa], ["NISN", s.nisn], ["Kelas", s.kelas?.nama_kelas || "-"],
    ["Tahun Ajaran", identitas?.tahun_ajaran || "-"], ["Semester", identitas?.semester || "-"],
  ]
  pdf.setFont(undefined, "normal")
  info.forEach(([k, v], i) => {
    pdf.text(k, 15, 50 + i * 6)
    pdf.text(`: ${v}`, 45, 50 + i * 6)
  })

  const rinci = data.nilai.some((n) => n.tugas != null || n.uts != null || n.uas != null)
  const v = (x) => (x == null ? "-" : x)
  autoTable(pdf, {
    startY: 50 + info.length * 6 + 4,
    head: [rinci ? ["No", "Mata Pelajaran", "Tugas", "UTS", "UAS", "Nilai Akhir", "Predikat"] : ["No", "Mata Pelajaran", "Nilai", "Predikat"]],
    body: data.nilai.map((n, i) => (rinci
      ? [i + 1, n.mata_pelajaran, v(n.tugas), v(n.uts), v(n.uas), n.nilai, predikat(n.nilai)]
      : [i + 1, n.mata_pelajaran, n.nilai, predikat(n.nilai)])),
    foot: [rinci
      ? ["", "Rata-rata", "", "", "", data.rata_rata ?? "-", data.rata_rata != null ? predikat(data.rata_rata) : "-"]
      : ["", "Rata-rata", data.rata_rata ?? "-", data.rata_rata != null ? predikat(data.rata_rata) : "-"]],
    styles: { fontSize: 10, halign: "center", valign: "middle" },
    columnStyles: { 1: { halign: "left" } },
    headStyles: { fillColor: [37, 99, 235], textColor: 255 },
    footStyles: { fillColor: [241, 245, 249], textColor: 0, fontStyle: "bold" },
    margin: { left: 15, right: 15 },
  })

  let y = pdf.lastAutoTable.finalY + 8
  pdf.setFont(undefined, "bold")
  pdf.text("Peringkat Kelas", 15, y)
  pdf.setFont(undefined, "normal")
  pdf.text(`: ${data.peringkat ?? "-"}${data.jumlah_dinilai ? ` dari ${data.jumlah_dinilai} siswa` : ""}`, 55, y)

  const r = absensi?.ringkasan || {}
  y += 10
  autoTable(pdf, {
    startY: y,
    head: [["Kehadiran bulan ini", "Hadir", "Izin", "Sakit", "Alfa"]],
    body: [["", r.hadir ?? 0, r.izin ?? 0, r.sakit ?? 0, r.alfa ?? 0]],
    styles: { fontSize: 10, halign: "center" },
    headStyles: { fillColor: [100, 116, 139], textColor: 255 },
    margin: { left: 15, right: 15 },
  })

  y = pdf.lastAutoTable.finalY + 18
  const tgl = new Date().toLocaleDateString("id-ID", { day: "2-digit", month: "long", year: "numeric" })
  pdf.setFontSize(10)
  pdf.text("Orang Tua / Wali", 35, y, { align: "center" })
  pdf.text(`Wali Kelas`, W - 45, y, { align: "center" })
  pdf.text(s.kelas?.wali_kelas || "(.....................)", W - 45, y + 24, { align: "center" })
  pdf.text("(.....................)", 35, y + 24, { align: "center" })
  pdf.setFontSize(8)
  pdf.setTextColor(120)
  pdf.text(`Dicetak ${tgl} dari portal orang tua`, W / 2, 287, { align: "center" })

  pdf.save(`Rapor_${String(s.nama_siswa).replace(/[^\w]+/g, "_")}.pdf`)
}
