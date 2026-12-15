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
      // Pelajaran dipersingkat sampai jam istirahat. Bila sisanya < 20 menit, istirahat dimulai lebih awal
      // supaya tidak ada celah waktu yang "hilang".
      const mulai = br - current >= 20 ? br : current
      if (mulai > current) slots.push({ type: "mapel", jamMulai: fmt(current), jamSelesai: fmt(mulai) })
      slots.push({ type: "istirahat", jamMulai: fmt(mulai), jamSelesai: fmt(mulai + JAM_ISTIRAHAT) })
      current = mulai + JAM_ISTIRAHAT
    } else {
      slots.push({ type: "mapel", jamMulai: fmt(current), jamSelesai: fmt(end) })
      current = end
    }
  }
  return slots
}
