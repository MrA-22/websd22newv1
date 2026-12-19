// Pembaca CSV sederhana (mendukung tanda kutip, pemisah , ; atau tab, BOM dari Excel).
export function parseCSV(text) {
  text = String(text).replace(/^\uFEFF/, "")
  const first = text.split(/\r?\n/, 1)[0] || ""
  const hitung = (ch) => first.split(ch).length - 1
  const kandidat = [",", ";", "\t"].map((d) => [d, hitung(d)]).sort((a, b) => b[1] - a[1])
  const delim = kandidat[0][1] > 0 ? kandidat[0][0] : ","

  const rows = []
  let row = []
  let cell = ""
  let kutip = false
  const tutupBaris = () => {
    row.push(cell)
    cell = ""
    if (row.some((x) => x.trim() !== "")) rows.push(row)
    row = []
  }
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (kutip) {
      if (c === '"') {
        if (text[i + 1] === '"') { cell += '"'; i++ } else kutip = false
      } else cell += c
    } else if (c === '"') kutip = true
    else if (c === delim) { row.push(cell); cell = "" }
    else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; tutupBaris() }
    else cell += c
  }
  if (cell !== "" || row.length) tutupBaris()
  return rows
}

const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]/g, "")
const ALIAS = {
  nisn: ["nisn"],
  nama: ["nama", "namasiswa", "namalengkap"],
  tanggal_lahir: ["tanggallahir", "tgllahir", "tgllsiswa", "lahir", "ttl", "tanggal"],
  kelas: ["kelas", "namakelas"],
  alamat: ["alamat"],
  nohp: ["nohp", "hp", "telepon", "notelp", "nohportu", "nohportu", "nohporangtua", "nomorhp", "nomorponsel"],
}
export const KOLOM_SISWA = ["nisn", "nama", "tanggal_lahir", "kelas", "alamat", "nohp"]

/** Ubah hasil parseCSV menjadi daftar objek siswa. Bila tidak ada judul kolom dikenali, urutan kolom dianggap sesuai template. */
export function petakanSiswa(rows) {
  if (!rows.length) return []
  const head = rows[0].map(norm)
  const idx = {}
  KOLOM_SISWA.forEach((k) => { idx[k] = head.findIndex((h) => ALIAS[k].includes(h)) })
  const adaJudul = idx.nisn >= 0 || idx.nama >= 0
  const body = adaJudul ? rows.slice(1) : rows
  if (!adaJudul) KOLOM_SISWA.forEach((k, i) => { idx[k] = i })
  return body.map((r) => {
    const o = {}
    KOLOM_SISWA.forEach((k) => { o[k] = idx[k] >= 0 ? String(r[idx[k]] ?? "").trim() : "" })
    return o
  })
}

const ALIAS_GURU = {
  nuptk: ["nuptk", "nip"],
  nama: ["nama", "namaguru", "namalengkap"],
  tanggal_lahir: ["tanggallahir", "tgllahir", "tgllguru", "lahir", "tanggal"],
  mengajar: ["mengajar", "mapel", "matapelajaran", "bidang"],
  jabatan: ["jabatan", "peran", "posisi"],
  alamat: ["alamat", "alamatguru"],
  nohp: ["nohp", "hp", "telepon", "notelp", "nohpguru", "nomorhp", "nomorponsel"],
}
export const KOLOM_GURU = ["nuptk", "nama", "tanggal_lahir", "mengajar", "jabatan", "alamat", "nohp"]

export function petakanGuru(rows) {
  if (!rows.length) return []
  const head = rows[0].map(norm)
  const idx = {}
  KOLOM_GURU.forEach((k) => { idx[k] = head.findIndex((h) => ALIAS_GURU[k].includes(h)) })
  const adaJudul = idx.nuptk >= 0 || idx.nama >= 0
  const body = adaJudul ? rows.slice(1) : rows
  if (!adaJudul) KOLOM_GURU.forEach((k, i) => { idx[k] = i })
  return body.map((r) => {
    const o = {}
    KOLOM_GURU.forEach((k) => { o[k] = idx[k] >= 0 ? String(r[idx[k]] ?? "").trim() : "" })
    return o
  })
}

const ALIAS_NILAI = {
  nisn: ["nisn"],
  mapel: ["mapel", "matapelajaran", "namamapel"],
  tugas: ["tugas", "nilaitugas"],
  uts: ["uts", "nilaiuts"],
  uas: ["uas", "nilaiuas"],
  nilai: ["nilai", "nilaiakhir", "akhir"],
}
export const KOLOM_NILAI = ["nisn", "mapel", "tugas", "uts", "uas", "nilai"]

export function petakanNilai(rows) {
  if (!rows.length) return []
  const head = rows[0].map(norm)
  const idx = {}
  KOLOM_NILAI.forEach((k) => { idx[k] = head.findIndex((h) => ALIAS_NILAI[k].includes(h)) })
  const adaJudul = idx.nisn >= 0 || idx.mapel >= 0
  const body = adaJudul ? rows.slice(1) : rows
  if (!adaJudul) KOLOM_NILAI.forEach((k, i) => { idx[k] = i })
  return body.map((r) => {
    const o = {}
    KOLOM_NILAI.forEach((k) => { o[k] = idx[k] >= 0 ? String(r[idx[k]] ?? "").trim() : "" })
    return o
  })
}

export const TEMPLATE_SISWA = "nisn,nama,tanggal_lahir,kelas,alamat,nohp\n0123456789,Contoh Siswa Satu,2017-05-21,1A,Jl. Contoh No. 1 Parepare,081234567890\n0123456790,Contoh Siswa Dua,21/08/2016,2A,Jl. Contoh No. 2 Parepare,081234567891\n"
export const TEMPLATE_GURU = "nuptk,nama,tanggal_lahir,mengajar,jabatan,alamat,nohp\n1234567890123456,Budi Santoso S.Pd,1988-04-12,Matematika,Guru,Jl. Pendidikan No. 5,081234567801\n1234567890123457,Siti Aminah S.Pd,1992-09-23,Bahasa Indonesia,Guru,Jl. Merdeka No. 10,081234567802\n"
export const TEMPLATE_NILAI = "nisn,mapel,tugas,uts,uas,nilai\n0123456789,Matematika,85,80,90,\n0123456789,Bahasa Indonesia,,,,88\n"

export function unduhTeks(nama, isi, mime = "text/csv;charset=utf-8") {
  const blob = new Blob(["\uFEFF" + isi], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = nama
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
