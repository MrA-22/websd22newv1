import test from "node:test"
import assert from "node:assert/strict"
import { parseCSV, petakanSiswa } from "../src/lib/csv.js"
import { hitungAkhir, tanggal, waLink, hhmm } from "../src/lib/format.js"
import { generateSlots } from "../src/lib/jadwalSlots.js"

test("parseCSV: kutip, koma di dalam sel, BOM, pemisah titik koma", () => {
  assert.deepEqual(parseCSV('\uFEFFa,b\n"x, y","say ""hi"""\n'), [["a", "b"], ["x, y", 'say "hi"']])
  assert.deepEqual(parseCSV("a;b\n1;2\n"), [["a", "b"], ["1", "2"]])
  assert.deepEqual(parseCSV("a\tb\r\n1\t2"), [["a", "b"], ["1", "2"]])
})

test("petakanSiswa: judul kolom dikenali walau urutan/nama berbeda", () => {
  const rows = parseCSV("Nama Siswa;NISN;Kelas;Tgl Lahir;No HP\nAni;0123;1A;21/05/2017;0812\n")
  assert.deepEqual(petakanSiswa(rows), [{ nisn: "0123", nama: "Ani", tanggal_lahir: "21/05/2017", kelas: "1A", alamat: "", nohp: "0812" }])
})

test("petakanSiswa: tanpa judul → urutan template", () => {
  const out = petakanSiswa(parseCSV("0123,Budi,2017-01-02,2B,Jl. A,0811"))
  assert.equal(out.length, 1)
  assert.equal(out[0].nama, "Budi")
  assert.equal(out[0].kelas, "2B")
})

test("hitungAkhir: berbobot, komponen kosong diabaikan", () => {
  const b = { tugas: 30, uts: 30, uas: 40 }
  assert.equal(hitungAkhir(b, 80, 70, 90), 81)
  assert.equal(hitungAkhir(b, "", "", 90), 90)
  assert.equal(hitungAkhir(b, 100, 50, ""), 75)
  assert.equal(hitungAkhir(b, "", "", ""), null)
})

test("tanggal: tanggal murni tidak bergeser hari", () => {
  assert.match(tanggal("2026-03-01", { day: "numeric", month: "numeric", year: "numeric" }), /^1\/3\/2026$/)
  assert.equal(tanggal(null), "-")
})

test("waLink & hhmm", () => {
  assert.equal(waLink("0813-4419"), "https://wa.me/628134419")
  assert.equal(hhmm("07:30:00"), "07:30")
})

test("generateSlots: berurutan tanpa celah/tumpang tindih dan memuat istirahat", () => {
  for (const n of [0, 1, 2, 3]) {
    const s = generateSlots(n)
    const mnt = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3))
    assert.equal(s.filter((x) => x.type === "istirahat").length, n, `istirahat ${n}`)
    for (let i = 1; i < s.length; i++) assert.equal(mnt(s[i].jamMulai), mnt(s[i - 1].jamSelesai), `tanpa celah (n=${n}, i=${i})`)
    assert.equal(s[0].jamMulai, "07:30")
    assert.equal(s.at(-1).jamSelesai, "15:00")
  }
})
