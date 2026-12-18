// Pembantu tampilan profil sekolah (dipakai halaman Profil, Footer, dan Beranda)

// Baris misi: buang penomoran/bullet yang diketik admin agar tidak dobel dengan penomoran otomatis
export const barisMisi = (teks) => String(teks || "").split("\n").map((s) => s.trim().replace(/^(\d+[.)]|[-•*])\s*/, "")).filter(Boolean)

export const TINGKAT_WARNA = { Sekolah: "slate", Kecamatan: "blue", "Kabupaten/Kota": "indigo", Provinsi: "amber", Nasional: "green", Internasional: "red" }
