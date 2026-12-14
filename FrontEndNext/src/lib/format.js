export const HARI = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"]

export function tanggal(value, opts = { day: "2-digit", month: "long", year: "numeric" }) {
  if (!value) return "-"
  const v = String(value)
  // Tanggal murni (YYYY-MM-DD) dibaca sebagai tanggal lokal agar tidak bergeser sehari di zona waktu lain
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v)
  const d = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(v.replace(" ", "T"))
  return isNaN(d) ? "-" : d.toLocaleDateString("id-ID", opts)
}

export function toDateInput(value) {
  if (!value) return ""
  return String(value).slice(0, 10)
}

export function hhmm(time) {
  return time ? String(time).slice(0, 5) : ""
}

export function initials(name = "") {
  return name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || "?"
}

export function nilaiColor(n) {
  if (n >= 85) return "text-emerald-600"
  if (n >= 70) return "text-blue-600"
  if (n >= 60) return "text-amber-500"
  return "text-red-600"
}

export function waLink(phone) {
  const digits = String(phone || "").replace(/\D/g, "")
  if (!digits) return ""
  const normalized = digits.startsWith("0") ? "62" + digits.slice(1) : digits
  return `https://wa.me/${normalized}`
}

export function errorMessage(err, fallback = "Terjadi kesalahan") {
  return err?.message || fallback
}

/** Ubah ApiError (422) menjadi { field: "pesan pertama" } untuk ditampilkan di form. */
export function fieldErrors(err) {
  const out = {}
  Object.entries(err?.errors || {}).forEach(([k, v]) => { out[k] = Array.isArray(v) ? v[0] : v })
  return out
}

/** Nilai akhir berbobot (sama dengan perhitungan di server). Komponen kosong diabaikan. */
export function hitungAkhir(bobot, tugas, uts, uas) {
  const ada = (v) => v !== "" && v != null && !Number.isNaN(Number(v))
  const komp = [[tugas, bobot.tugas], [uts, bobot.uts], [uas, bobot.uas]].filter(([v]) => ada(v))
  if (!komp.length) return null
  const w = komp.reduce((s, [, b]) => s + b, 0)
  if (w === 0) return Math.round(komp.reduce((s, [v]) => s + Number(v), 0) / komp.length)
  return Math.round(komp.reduce((s, [v, b]) => s + Number(v) * b, 0) / w)
}
