import jsPDF from "jspdf"
import autoTable from "jspdf-autotable"

const fmtTanggal = (v) => {
  const d = v ? new Date(String(v).slice(0, 10) + "T00:00:00") : null
  return d && !isNaN(d) ? d.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" }) : "-"
}

/** Gambar satu rapor (satu halaman A4) pada dokumen pdf. r = data dari /rapor atau /rapor-saya. */
function gambarRapor(pdf, r) {
  const W = pdf.internal.pageSize.getWidth()
  const H = pdf.internal.pageSize.getHeight()
  const L = 15
  const R = W - 15
  const s = r.sekolah || {}
  const sw = r.siswa || {}
  let y = 16

  const ensure = (h) => {
    if (y + h > H - 12) {
      pdf.addPage()
      y = 16
    }
  }

  // Kop
  pdf.setTextColor(0)
  pdf.setFont("helvetica", "bold")
  pdf.setFontSize(15)
  pdf.text(s.nama_sekolah || "Sekolah", W / 2, y, { align: "center" })
  y += 6
  if (s.alamat_sekolah) {
    pdf.setFont("helvetica", "normal")
    pdf.setFontSize(9)
    const lines = pdf.splitTextToSize(s.alamat_sekolah, R - L - 20)
    pdf.text(lines, W / 2, y, { align: "center" })
    y += lines.length * 4
  }
  y += 1
  pdf.setLineWidth(0.6)
  pdf.line(L, y, R, y)
  pdf.setLineWidth(0.2)
  pdf.line(L, y + 1, R, y + 1)
  y += 9

  pdf.setFont("helvetica", "bold")
  pdf.setFontSize(12)
  pdf.text("LAPORAN HASIL BELAJAR SISWA", W / 2, y, { align: "center" })
  y += 8

  // Identitas dua kolom
  const kiri = [["Nama Siswa", sw.nama_siswa], ["NISN", sw.nisn], ["Kelas", sw.nama_kelas]]
  const kanan = [["Tahun Ajaran", s.tahun_ajaran], ["Semester", s.semester], ["Wali Kelas", sw.wali_kelas]]
  pdf.setFontSize(10)
  kiri.forEach(([label, val], i) => {
    const yy = y + i * 6
    pdf.setFont("helvetica", "normal")
    pdf.text(label, L, yy)
    pdf.text(":", L + 27, yy)
    pdf.setFont("helvetica", "bold")
    pdf.text(pdf.splitTextToSize(String(val || "-"), 55)[0], L + 31, yy)
    const [l2, v2] = kanan[i]
    pdf.setFont("helvetica", "normal")
    pdf.text(l2, W / 2 + 5, yy)
    pdf.text(":", W / 2 + 32, yy)
    pdf.setFont("helvetica", "bold")
    pdf.text(pdf.splitTextToSize(String(v2 || "-"), 45)[0], W / 2 + 36, yy)
  })
  y += 22

  // Nilai
  const nilai = r.nilai || []
  autoTable(pdf, {
    startY: y,
    head: [["No", "Mata Pelajaran", "Nilai"]],
    body: nilai.length ? nilai.map((n, i) => [i + 1, n.mata_pelajaran, n.nilai]) : [[{ content: "Nilai belum diinput", colSpan: 3, styles: { halign: "center", textColor: 120 } }]],
    foot: nilai.length ? [
      [{ content: "Rata-rata", colSpan: 2, styles: { halign: "right" } }, r.rata_rata ?? "-"],
      [{ content: "Peringkat kelas", colSpan: 2, styles: { halign: "right" } }, r.peringkat ? `${r.peringkat} dari ${r.jumlah_dinilai}` : "-"],
    ] : undefined,
    styles: { fontSize: 10, halign: "center", lineWidth: 0.3, lineColor: [0, 0, 0] },
    headStyles: { fillColor: [59, 130, 246], textColor: 255, lineWidth: 0.4, lineColor: [0, 0, 0] },
    footStyles: { fillColor: [235, 245, 255], textColor: 0, fontStyle: "bold", lineWidth: 0.3, lineColor: [0, 0, 0] },
    columnStyles: { 0: { cellWidth: 14 }, 1: { halign: "left" }, 2: { cellWidth: 34 } },
    margin: { left: L, right: 15 },
  })
  y = pdf.lastAutoTable.finalY + 8

  // Kehadiran
  const ab = r.absensi || {}
  ensure(30)
  pdf.setFont("helvetica", "bold")
  pdf.setFontSize(10)
  pdf.text("Rekap Kehadiran", L, y)
  autoTable(pdf, {
    startY: y + 2,
    head: [["Hadir", "Izin", "Sakit", "Alfa", "Persentase Hadir"]],
    body: [[ab.hadir ?? 0, ab.izin ?? 0, ab.sakit ?? 0, ab.alfa ?? 0, ab.total ? `${ab.persen_hadir}%` : "-"]],
    styles: { fontSize: 10, halign: "center", lineWidth: 0.3, lineColor: [0, 0, 0] },
    headStyles: { fillColor: [59, 130, 246], textColor: 255, lineWidth: 0.4, lineColor: [0, 0, 0] },
    margin: { left: L, right: 15 },
  })
  y = pdf.lastAutoTable.finalY + 8

  // Catatan wali kelas
  const cat = pdf.splitTextToSize(r.catatan_wali || "-", R - L - 6)
  const boxH = Math.max(18, cat.length * 4.6 + 8)
  ensure(boxH + 8)
  pdf.setFont("helvetica", "bold")
  pdf.text("Catatan Wali Kelas", L, y)
  pdf.setDrawColor(0)
  pdf.rect(L, y + 2, R - L, boxH)
  pdf.setFont("helvetica", "normal")
  pdf.text(cat, L + 3, y + 8)
  y += boxH + 12

  // Tanda tangan
  ensure(48)
  pdf.setFont("helvetica", "normal")
  pdf.text(`Dicetak ${fmtTanggal(new Date().toISOString())}`, R, y, { align: "right" })
  y += 7
  const kolom = [
    { x: L + 28, jabatan: "Orang Tua/Wali", nama: "" },
    { x: W / 2, jabatan: "Wali Kelas", nama: sw.wali_kelas || "" },
    { x: R - 28, jabatan: "Kepala Sekolah", nama: s.kepala_sekolah || "", sub: s.nuptk_kepala ? `NUPTK ${s.nuptk_kepala}` : "" },
  ]
  kolom.forEach((k) => {
    pdf.setFont("helvetica", "normal")
    pdf.text(k.jabatan, k.x, y, { align: "center" })
    pdf.setFont("helvetica", "bold")
    const nama = k.nama || "(                              )"
    pdf.text(nama, k.x, y + 24, { align: "center" })
    if (k.sub) {
      pdf.setFont("helvetica", "normal")
      pdf.setFontSize(8)
      pdf.text(k.sub, k.x, y + 28, { align: "center" })
      pdf.setFontSize(10)
    }
  })
}

/** list: array rapor. Satu halaman per siswa. */
export function exportRaporPDF(list, filename) {
  const pdf = new jsPDF()
  list.forEach((r, i) => {
    if (i > 0) pdf.addPage()
    gambarRapor(pdf, r)
  })
  pdf.save(filename)
}

export const namaFileRapor = (r) => `rapor_${String(r?.siswa?.nama_siswa || "siswa").replace(/[^\w-]+/g, "_")}.pdf`
export const namaFileRaporKelas = (nama) => `rapor_kelas_${String(nama || "kelas").replace(/[^\w-]+/g, "_")}.pdf`
