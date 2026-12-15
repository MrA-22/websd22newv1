// Tampilan status PPDB (dipakai halaman publik dan panel admin)
export const STATUS_PPDB = {
  menunggu: { label: "Menunggu verifikasi", color: "slate" },
  diverifikasi: { label: "Berkas terverifikasi", color: "blue" },
  diterima: { label: "Diterima", color: "green" },
  ditolak: { label: "Tidak diterima", color: "red" },
  terdaftar: { label: "Diterima & terdaftar sebagai siswa", color: "green" },
}

export const ukuranFile = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`)

