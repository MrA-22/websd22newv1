export const JAM_BELAJAR = 40 // menit per pelajaran
export const JAM_ISTIRAHAT = 30 // menit per istirahat
export const MULAI = 7 * 60 + 30 // 07:30
export const SELESAI = 15 * 60 // 15:00

const pad = (n) => String(n).padStart(2, "0")
const fmt = (min) => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`

/** Susun slot pelajaran & istirahat dalam satu hari. */
export function generateSlots(istirahatPerHari = 2) {
  const slots = []
  const interval = Math.floor((SELESAI - MULAI) / (istirahatPerHari + 1))
  const breaks = Array.from({ length: istirahatPerHari }, (_, i) => MULAI + interval * (i + 1))

  let current = MULAI
  while (current < SELESAI) {
    const end = Math.min(current + JAM_BELAJAR, SELESAI)
    const br = breaks.find((t) => t >= current && t < end)

    if (br !== undefined) {
      // Pelajaran dipersingkat sampai jam istirahat (tidak ada jam kosong yang "hilang")
      if (br - current >= 20) slots.push({ type: "mapel", jamMulai: fmt(current), jamSelesai: fmt(br) })
      slots.push({ type: "istirahat", jamMulai: fmt(br), jamSelesai: fmt(br + JAM_ISTIRAHAT) })
      current = br + JAM_ISTIRAHAT
    } else {
      slots.push({ type: "mapel", jamMulai: fmt(current), jamSelesai: fmt(end) })
      current = end
    }
  }
  return slots
}
