// Helper Excel (.xlsx) di browser memakai ExcelJS (aman, tanpa stripping angka 0 di depan NISN/NUPTK/No.HP).

const pad = (n) => String(n).padStart(2, "0")

function cellToString(val) {
  if (val == null) return ""
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return `${val.getFullYear()}-${pad(val.getMonth() + 1)}-${pad(val.getDate())}`
  }
  if (typeof val === "object") {
    if ("text" in val && val.text != null) return String(val.text).trim()
    if (Array.isArray(val.richText)) return val.richText.map((t) => t.text || "").join("").trim()
    if ("result" in val && val.result != null) return cellToString(val.result)
    return ""
  }
  return String(val).trim()
}

/** Baca lembar pertama file .xlsx menjadi array baris 2D string (kompatibel dengan petakanSiswa/Guru/Nilai). */
export async function parseExcel(file) {
  const ExcelJS = (await import("exceljs")).default || (await import("exceljs"))
  const wb = new ExcelJS.Workbook()
  const buf = await file.arrayBuffer()
  await wb.xlsx.load(buf)
  const ws = wb.worksheets[0]
  if (!ws) return []
  const rows = []
  ws.eachRow({ includeEmpty: false }, (row) => {
    const arr = []
    const max = row.cellCount
    for (let c = 1; c <= max; c++) {
      arr.push(cellToString(row.getCell(c).value))
    }
    if (arr.some((x) => x !== "")) rows.push(arr)
  })
  return rows
}

/** Buat dan unduh file template .xlsx resmi dengan format teks untuk NISN/NUPTK/NoHP & lembar Panduan. */
export async function unduhTemplateExcel(jenis, { kelas = [], mapel = [] } = {}) {
  const ExcelJS = (await import("exceljs")).default || (await import("exceljs"))
  const wb = new ExcelJS.Workbook()
  wb.creator = "Portal Sekolah"
  wb.created = new Date()

  let sheetName = "Data"
  let filename = "template_siswa.xlsx"
  let columns = []
  let contoh = []
  let panduan = []

  const firstKelas = kelas[0]?.nama_kelas || "1A"
  const secondKelas = kelas[1]?.nama_kelas || firstKelas
  const firstMapel = mapel[0]?.mapel || "Matematika"
  const secondMapel = mapel[1]?.mapel || "Bahasa Indonesia"

  if (jenis === "siswa") {
    sheetName = "Data Siswa"
    filename = "template_import_siswa.xlsx"
    columns = [
      { header: "nisn", key: "nisn", width: 18, numFmt: "@" },
      { header: "nama", key: "nama", width: 28 },
      { header: "tanggal_lahir", key: "tanggal_lahir", width: 16, numFmt: "@" },
      { header: "kelas", key: "kelas", width: 12 },
      { header: "alamat", key: "alamat", width: 32 },
      { header: "nohp", key: "nohp", width: 18, numFmt: "@" },
    ]
    contoh = [
      { nisn: "0123456789", nama: "Contoh Siswa Satu", tanggal_lahir: "2017-05-21", kelas: firstKelas, alamat: "Jl. Contoh No. 1", nohp: "081234567890" },
      { nisn: "0123456790", nama: "Contoh Siswa Dua", tanggal_lahir: "2016-08-21", kelas: secondKelas, alamat: "Jl. Contoh No. 2", nohp: "081234567891" },
    ]
    panduan = [
      ["Kolom", "Wajib?", "Keterangan"],
      ["nisn", "Ya", "Unik, format sudah diset Teks agar angka 0 di depan tidak hilang."],
      ["nama", "Ya", "Nama lengkap siswa (maks. 100 karakter)."],
      ["tanggal_lahir", "Ya", "Format YYYY-MM-DD (mis. 2017-05-21) atau DD/MM/YYYY."],
      ["kelas", "Ya", `Harus sama dengan nama kelas di sistem. Tersedia: ${kelas.map((k) => k.nama_kelas).join(", ") || "1A, 2A, ..."}`],
      ["alamat", "Tidak", "Alamat domisili siswa."],
      ["nohp", "Tidak", "Nomor WhatsApp orang tua/wali (format Teks)."],
    ]
  } else if (jenis === "guru") {
    sheetName = "Data Guru"
    filename = "template_import_guru.xlsx"
    columns = [
      { header: "nuptk", key: "nuptk", width: 22, numFmt: "@" },
      { header: "nama", key: "nama", width: 28 },
      { header: "tanggal_lahir", key: "tanggal_lahir", width: 16, numFmt: "@" },
      { header: "mengajar", key: "mengajar", width: 22 },
      { header: "jabatan", key: "jabatan", width: 18 },
      { header: "alamat", key: "alamat", width: 32 },
      { header: "nohp", key: "nohp", width: 18, numFmt: "@" },
    ]
    contoh = [
      { nuptk: "1234567890123456", nama: "Budi Santoso, S.Pd", tanggal_lahir: "1988-04-12", mengajar: firstMapel, jabatan: "Guru", alamat: "Jl. Pendidikan No. 5", nohp: "081234567801" },
      { nuptk: "1234567890123457", nama: "Siti Aminah, S.Pd", tanggal_lahir: "1992-09-23", mengajar: secondMapel, jabatan: "Guru", alamat: "Jl. Merdeka No. 10", nohp: "081234567802" },
    ]
    panduan = [
      ["Kolom", "Wajib?", "Keterangan"],
      ["nuptk", "Ya", "Unik, format sudah diset Teks agar angka tidak berubah jadi notasi E+."],
      ["nama", "Ya", "Nama lengkap guru beserta gelar bila ada."],
      ["tanggal_lahir", "Tidak", "Format YYYY-MM-DD (mis. 1988-04-12) atau DD/MM/YYYY."],
      ["mengajar", "Tidak", "Mata pelajaran atau kelas yang diampu."],
      ["jabatan", "Tidak", "Default 'Guru' jika dikosongkan."],
      ["alamat", "Tidak", "Alamat guru."],
      ["nohp", "Tidak", "Nomor HP/WhatsApp guru (format Teks)."],
    ]
  } else {
    sheetName = "Data Nilai"
    filename = "template_import_nilai.xlsx"
    columns = [
      { header: "nisn", key: "nisn", width: 18, numFmt: "@" },
      { header: "mapel", key: "mapel", width: 24 },
      { header: "tugas", key: "tugas", width: 10 },
      { header: "uts", key: "uts", width: 10 },
      { header: "uas", key: "uas", width: 10 },
      { header: "nilai", key: "nilai", width: 14 },
    ]
    contoh = [
      { nisn: "0123456789", mapel: firstMapel, tugas: 85, uts: 80, uas: 90, nilai: "" },
      { nisn: "0123456789", mapel: secondMapel, tugas: "", uts: "", uas: "", nilai: 88 },
    ]
    panduan = [
      ["Kolom", "Wajib?", "Keterangan"],
      ["nisn", "Ya", "NISN siswa yang sudah terdaftar di sistem (format Teks)."],
      ["mapel", "Ya", `Nama mata pelajaran di sistem. Tersedia: ${mapel.map((m) => m.mapel).join(", ") || "Matematika, Bahasa Indonesia, ..."}`],
      ["tugas / uts / uas", "Opsional", "Bilangan bulat 0–100. Jika diisi, nilai akhir dihitung otomatis sesuai bobot sekolah."],
      ["nilai", "Opsional", "Nilai akhir langsung (0–100) bila kolom Tugas/UTS/UAS dikosongkan."],
    ]
  }

  const ws = wb.addWorksheet(sheetName, { views: [{ state: "frozen", ySplit: 1 }] })
  ws.columns = columns.map(({ header, key, width }) => ({ header, key, width }))

  // Styling header
  const head = ws.getRow(1)
  head.height = 24
  head.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 11 }
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF2563EB" } }
    cell.alignment = { vertical: "middle", horizontal: "center" }
  })

  // Terapkan format teks (@) ke kolom NISN/NUPTK/NoHP/tanggal agar angka 0 aman
  columns.forEach((col, i) => {
    if (col.numFmt) {
      ws.getColumn(i + 1).numFmt = col.numFmt
    }
  })

  contoh.forEach((row) => ws.addRow(row))

  // Tambahkan sheet Panduan
  const wp = wb.addWorksheet("Panduan")
  wp.columns = [{ width: 20 }, { width: 12 }, { width: 72 }]
  panduan.forEach((r, idx) => {
    const row = wp.addRow(r)
    if (idx === 0) {
      row.font = { bold: true, color: { argb: "FFFFFFFF" } }
      row.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF334155" } }
    }
    row.alignment = { vertical: "top", wrapText: true }
  })

  const buffer = await wb.xlsx.writeBuffer()
  const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" })
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
