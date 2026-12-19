// Dimuat hanya saat tombol "Unduh Rapor" ditekan (import dinamis).
import jsPDF from "jspdf"
import autoTable from "jspdf-autotable"

const predikat = (n) => (n >= 90 ? "A" : n >= 80 ? "B" : n >= 70 ? "C" : "D")

function loadLogo(url) {
  return new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = "anonymous"
    img.onload = () => {
      try {
        const c = document.createElement("canvas")
        c.width = img.width
        c.height = img.height
        c.getContext("2d").drawImage(img, 0, 0)
        resolve(c.toDataURL("image/png"))
      } catch {
        resolve(null)
      }
    }
    img.onerror = () => resolve(null)
    img.src = url
  })
}

const fmtTgl = (iso) => (iso ? new Date(String(iso).slice(0, 10) + "T00:00:00").toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" }) : "")

/**
 * data: { siswa, nilai[{predikat,deskripsi}], rata_rata, rata_predikat, peringkat, jumlah_dinilai, skala, catatan_wali } (dari /siswa-saya)
 * absensi: { ringkasan, semester? } (dari /absensi-saya), identitas
 */
export async function exportRaporPDF({ data, absensi, identitas }) {
  const pdf = new jsPDF("p", "mm", "a4")
  const W = pdf.internal.pageSize.getWidth()
  const s = data.siswa
  const logo = (identitas?.logo_url ? await loadLogo(identitas.logo_url) : null) || (await loadLogo("/tutwuri.png"))
  const pred = (n) => data.nilai.find((x) => x.nilai === n)?.predikat || predikat(n)
  const adaDeskripsi = data.nilai.some((n) => n.deskripsi)

  // Pindah halaman bila sisa ruang tidak cukup
  let y = 0
  const ensure = (h) => {
    if (y + h > 280) {
      pdf.addPage()
      y = 20
    }
  }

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
  const head = ["No", "Mata Pelajaran", ...(rinci ? ["Tugas", "UTS", "UAS"] : []), rinci ? "Nilai Akhir" : "Nilai", "Predikat", ...(adaDeskripsi ? ["Deskripsi Capaian"] : [])]
  const rataPred = data.rata_predikat || (data.rata_rata != null ? predikat(data.rata_rata) : "-")
  const kolomNilai = 2 + (rinci ? 3 : 0)
  const colStyles = { 1: { halign: "left" } }
  if (adaDeskripsi) colStyles[head.length - 1] = { halign: "left", cellWidth: rinci ? 62 : 80, fontSize: 8 }
  autoTable(pdf, {
    startY: 50 + info.length * 6 + 4,
    head: [head],
    body: data.nilai.map((n, i) => [
      i + 1, n.mata_pelajaran, ...(rinci ? [v(n.tugas), v(n.uts), v(n.uas)] : []), n.nilai, n.predikat || pred(n.nilai), ...(adaDeskripsi ? [n.deskripsi || ""] : []),
    ]),
    foot: [["", "Rata-rata", ...Array(kolomNilai - 2).fill(""), data.rata_rata ?? "-", rataPred, ...(adaDeskripsi ? [""] : [])]],
    styles: { fontSize: 10, halign: "center", valign: "middle", overflow: "linebreak" },
    columnStyles: colStyles,
    headStyles: { fillColor: [37, 99, 235], textColor: 255 },
    footStyles: { fillColor: [241, 245, 249], textColor: 0, fontStyle: "bold" },
    margin: { left: 15, right: 15 },
  })

  y = pdf.lastAutoTable.finalY + 8
  ensure(60)
  pdf.setFont(undefined, "bold")
  pdf.setFontSize(10)
  pdf.text("Peringkat Kelas", 15, y)
  pdf.setFont(undefined, "normal")
  pdf.text(`: ${data.peringkat ?? "-"}${data.jumlah_dinilai ? ` dari ${data.jumlah_dinilai} siswa` : ""}`, 55, y)

  // Kehadiran: pakai satu semester bila tanggal semester sudah diatur, selain itu bulan ini
  const sem = absensi?.semester
  const r = (sem ? sem.ringkasan : absensi?.ringkasan) || {}
  const judulHadir = sem ? `Kehadiran semester (${fmtTgl(sem.dari)} – ${fmtTgl(sem.sampai)})` : "Kehadiran bulan ini"
  y += 10
  autoTable(pdf, {
    startY: y,
    head: [[judulHadir, "Hadir", "Izin", "Sakit", "Alfa", ...(sem ? ["% Hadir"] : [])]],
    body: [["", r.hadir ?? 0, r.izin ?? 0, r.sakit ?? 0, r.alfa ?? 0, ...(sem ? [sem.total ? `${sem.persen_hadir}%` : "-"] : [])]],
    styles: { fontSize: 10, halign: "center" },
    columnStyles: { 0: { halign: "left", cellWidth: sem ? 78 : "auto" } },
    headStyles: { fillColor: [100, 116, 139], textColor: 255 },
    margin: { left: 15, right: 15 },
  })
  y = pdf.lastAutoTable.finalY + 8

  // Catatan wali kelas
  if (data.catatan_wali) {
    const baris = pdf.splitTextToSize(data.catatan_wali, W - 36)
    const tinggi = baris.length * 4.8 + 9
    ensure(tinggi + 8)
    pdf.setFont(undefined, "bold")
    pdf.text("Catatan Wali Kelas", 15, y)
    pdf.setLineWidth(0.2)
    pdf.rect(15, y + 2, W - 30, tinggi)
    pdf.setFont(undefined, "normal")
    pdf.text(baris, 18, y + 8)
    y += tinggi + 10
  }

  // Tanda tangan
  ensure(46)
  y += 6
  const tgl = new Date().toLocaleDateString("id-ID", { day: "2-digit", month: "long", year: "numeric" })
  pdf.setFontSize(10)
  pdf.text("Orang Tua / Wali", 35, y, { align: "center" })
  pdf.text(`Wali Kelas`, W - 45, y, { align: "center" })
  pdf.text(s.kelas?.wali_kelas || "(.....................)", W - 45, y + 24, { align: "center" })
  pdf.text("(.....................)", 35, y + 24, { align: "center" })
  if (identitas?.namakp_sekolah) {
    pdf.text("Kepala Sekolah", W / 2, y, { align: "center" })
    pdf.text(identitas.namakp_sekolah, W / 2, y + 24, { align: "center" })
    if (identitas.nuptkkp) {
      pdf.setFontSize(8)
      pdf.text(`NUPTK ${identitas.nuptkkp}`, W / 2, y + 28, { align: "center" })
      pdf.setFontSize(10)
    }
  }
  pdf.setFontSize(8)
  pdf.setTextColor(120)
  pdf.text(`Dicetak ${tgl} dari portal orang tua`, W / 2, 287, { align: "center" })

  pdf.save(`Rapor_${String(s.nama_siswa).replace(/[^\w]+/g, "_")}.pdf`)
}
