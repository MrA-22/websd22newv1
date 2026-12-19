import { API_URL, ApiError, get, post, put, del, getSession, invalidate } from "./http"
import { createDefaultDokumen, createDefaultEkskul } from "./publicDefaults"

const afterWrite = (...prefixes) => (res) => {
  invalidate(...prefixes)
  return res
}
export const loginUser = (data) => post("/login", data)
export const getMe = () => get("/me", { ttl: 0 })

export const getAkunAdmin = () => get("/akun/admin", { ttl: 0 })
export const addAkunAdmin = (data) => post("/akun/admin", data)
export const updateAkunAdmin = (id, data) => put(`/akun/admin/${id}`, data)
export const deleteAkunAdmin = (id) => del(`/akun/admin/${id}`)
export const getAkunGuru = () => get("/akun/guru", { ttl: 0 })
export const setSandiGuru = (id, data) => put(`/akun/guru/${id}`, data)
export const getAkunSiswa = () => get("/akun/siswa", { ttl: 0 })
export const setSandiSiswa = (id, data) => put(`/akun/siswa/${id}`, data)
export const getJumlahNotifikasi = () => get("/notifikasi/jumlah", { ttl: 0 })
export const getNotifikasi = () => get("/notifikasi", { ttl: 0 })
export const izinkanSandi = (id) => post(`/notifikasi/${id}/izinkan`, {})
export const tolakSandi = (id) => post(`/notifikasi/${id}/tolak`, {})
export const mintaGantiSandi = (nisn) => post("/ortu/minta-sandi", { nisn })
export const statusGantiSandi = (nisn, token) => post("/ortu/status-sandi", { nisn, token })
export const gantiSandiOrtu = (data) => post("/ortu/ganti-sandi", data)
export const mintaGantiSandiGuru = (nuptk) => post("/guru-sandi/minta", { nuptk })
export const statusGantiSandiGuru = (nuptk, token) => post("/guru-sandi/status", { nuptk, token })
export const gantiSandiGuru = (data) => post("/guru-sandi/ganti", data)
export const getKelasSaya = () => get("/kelas-saya", { ttl: 30000 })
export const getBeranda = () => get("/beranda", { ttl: 60000 })
export const getIdentitas = () => get("/identitas", { ttl: 300000 })
export const getLatar = () => get("/latar", { ttl: 300000 })
export const getArtikel = () => get("/artikel", { ttl: 60000 })
export const getArtikelById = (id) => get(`/artikel/${id}`, { ttl: 60000 })
export const getGuru = () => get("/guru", { ttl: 60000 })
export const getDashboard = () => get("/dashboard", { ttl: 30000 })
export const jadwalHariIni = (mine = false) => get("/jadwal-hari-ini", { query: mine ? { mine: 1 } : undefined, ttl: 60000 })
export const getGuruById = (id) => get(`/guru/${id}`, { ttl: 0 })
export const addGuru = (formData) => post("/guru", formData).then(afterWrite("/guru", "/beranda", "/dashboard", "/kelas"))
export const updateGuru = (id, formData) => post(`/guru/${id}`, formData).then(afterWrite("/guru", "/beranda", "/kelas", "/jadwal"))
export const deleteGuru = (id) => del(`/guru/${id}`).then(afterWrite("/guru", "/beranda", "/dashboard", "/kelas", "/jadwal"))
export const getSiswa = () => get("/siswa", { ttl: 30000 })
export const getSiswaById = (id) => get(`/siswa/${id}`, { ttl: 0 })
export const addSiswa = (formData) => post("/siswa", formData).then(afterWrite("/siswa", "/beranda", "/dashboard", "/kelas"))
export const updateSiswa = (id, formData) => post(`/siswa/${id}`, formData).then(afterWrite("/siswa", "/beranda", "/dashboard", "/kelas", "/nilai"))
export const deleteSiswa = (id) => del(`/siswa/${id}`).then(afterWrite("/siswa", "/beranda", "/dashboard", "/kelas", "/nilai", "/rekap"))
export const getSiswaSaya = () => get("/siswa-saya", { ttl: 30000 })
export const getKelas = () => get("/kelas", { ttl: 60000 })
export const addKelas = (data) => post("/kelas", data).then(afterWrite("/kelas", "/beranda", "/dashboard"))
export const updateKelas = (id, data) => put(`/kelas/${id}`, data).then(afterWrite("/kelas", "/nilai"))
export const getMapel = () => get("/mapel", { ttl: 60000 })
export const addMapel = (data) => post("/mapel", data).then(afterWrite("/mapel", "/dashboard"))
export const getNilai = () => get("/nilai", { ttl: 15000 })
export const addNilai = (data) => post("/nilai", data).then(afterWrite("/nilai", "/siswa", "/rekap"))
export const updateNilai = (id, payload) => put(`/nilai/${id}`, typeof payload === "object" ? payload : { nilai: payload }).then(afterWrite("/nilai", "/rekap"))
export const resetNilaiKelas = (idKelas) => del(`/nilai/kelas/${idKelas}`).then(afterWrite("/nilai", "/siswa", "/rekap"))
export const getJadwal = () => get("/jadwal", { ttl: 30000 })
export const addJadwal = (data) => post("/jadwal", data).then(afterWrite("/jadwal"))
export const deleteJadwal = (id) => del(`/jadwal/${id}`).then(afterWrite("/jadwal"))
export const resetJadwal = (kelas_id) => post("/jadwal/reset", { kelas_id }).then(afterWrite("/jadwal"))
export const updateIdentitas = (data) => post("/identitas/update", data).then(afterWrite("/identitas", "/beranda", "/guru"))
export const updateLatar = (formData) => post("/latar/update", formData).then(afterWrite("/latar", "/beranda"))
export const addArtikel = (formData) => post("/artikel", formData).then(afterWrite("/artikel", "/beranda"))
export const updateArtikel = (id, formData) => post(`/artikel/${id}`, formData).then(afterWrite("/artikel", "/beranda"))
export const deleteArtikel = (id) => del(`/artikel/${id}`).then(afterWrite("/artikel", "/beranda"))

// ===== PENGUMUMAN =====
export const getPengumuman = () => get("/pengumuman", { ttl: 30000 })
export const getPengumumanSemua = () => get("/pengumuman/semua", { ttl: 0 })
export const addPengumuman = (data) => post("/pengumuman", data).then(afterWrite("/pengumuman"))
export const updatePengumuman = (id, data) => put(`/pengumuman/${id}`, data).then(afterWrite("/pengumuman"))
export const deletePengumuman = (id) => del(`/pengumuman/${id}`).then(afterWrite("/pengumuman"))

// ===== ABSENSI =====
export const getAbsensi = (kelas_id, tanggal) => get("/absensi", { query: { kelas_id, tanggal }, ttl: 0, force: true })
export const simpanAbsensi = (data) => post("/absensi", data).then(afterWrite("/absensi"))
export const getRekapAbsensi = (kelas_id, bulan, periode) => get("/absensi/rekap", { query: { kelas_id, bulan, periode }, ttl: 0, force: true })
export const getAbsensiSaya = (bulan) => get("/absensi-saya", { query: bulan ? { bulan } : undefined, ttl: 30000 })

// ===== TAHAP 2 =====
export const getBobot = () => get("/bobot-nilai", { ttl: 30000 })
export const simpanBobot = (data) => post("/bobot-nilai", data).then(afterWrite("/bobot-nilai"))
export const importSiswa = (rows, dry_run) => post("/siswa/import", { rows, dry_run }).then((r) => { if (!dry_run) invalidate("/siswa", "/kelas", "/beranda", "/dashboard"); return r })
export const importGuru = (rows, dry_run) => post("/guru/import", { rows, dry_run }).then((r) => { if (!dry_run) invalidate("/guru", "/beranda", "/dashboard"); return r })
export const importNilai = (rows, dry_run) => post("/nilai/import", { rows, dry_run }).then((r) => { if (!dry_run) invalidate("/nilai", "/siswa", "/rekap"); return r })
export const kenaikanKelas = (data) => post("/kenaikan-kelas", data).then(afterWrite("/siswa", "/kelas", "/nilai", "/beranda", "/dashboard", "/rekap"))
export const getRiwayatKenaikan = () => get("/kenaikan-kelas/riwayat", { ttl: 0, force: true })
export const getLogAktivitas = (query) => get("/log-aktivitas", { query, ttl: 0, force: true })

// ===== TAHAP 3 =====
export const getKegiatan = (query) => get("/kegiatan", { query, ttl: 30000 })
export const addKegiatan = (data) => post("/kegiatan", data).then(afterWrite("/kegiatan"))
export const updateKegiatan = (id, data) => put(`/kegiatan/${id}`, data).then(afterWrite("/kegiatan"))
export const deleteKegiatan = (id) => del(`/kegiatan/${id}`).then(afterWrite("/kegiatan"))

export const getAlbumList = () => get("/album", { ttl: 30000 })
export const getAlbum = (id) => get(`/album/${id}`, { ttl: 30000 })
export const saveAlbum = (id, formData) => post(id ? `/album/${id}` : "/album", formData).then(afterWrite("/album"))
export const addFotoAlbum = (id, formData) => post(`/album/${id}/foto`, formData, { timeout: 90000 }).then(afterWrite("/album"))
export const deleteAlbumFoto = (id) => del(`/album/foto/${id}`).then(afterWrite("/album"))
export const deleteAlbum = (id) => del(`/album/${id}`).then(afterWrite("/album"))

export const getProfil = () => get("/profil", { ttl: 30000 })
export const simpanProfilTeks = (data) => post("/profil/teks", data).then(afterWrite("/profil"))
export const addPrestasi = (data) => post("/prestasi", data).then(afterWrite("/profil"))
export const updatePrestasi = (id, data) => put(`/prestasi/${id}`, data).then(afterWrite("/profil"))
export const deletePrestasi = (id) => del(`/prestasi/${id}`).then(afterWrite("/profil"))
export const addFasilitas = (formData) => post("/fasilitas", formData).then(afterWrite("/profil"))
export const updateFasilitas = (id, formData) => post(`/fasilitas/${id}`, formData).then(afterWrite("/profil"))
export const deleteFasilitas = (id) => del(`/fasilitas/${id}`).then(afterWrite("/profil"))

export const getPpdbInfo = () => get("/ppdb/info", { ttl: 0, force: true })
export const daftarPpdb = (data) => post("/ppdb/daftar", data)
export const cekStatusPpdb = (data) => post("/ppdb/status", data)
export const getPpdbList = () => get("/ppdb", { ttl: 0, force: true })
export const ubahStatusPpdb = (id, data) => put(`/ppdb/${id}`, data)
export const jadikanSiswaPpdb = (id, data) => post(`/ppdb/${id}/jadikan-siswa`, data).then(afterWrite("/siswa", "/kelas", "/beranda", "/dashboard"))
export const deletePpdb = (id) => del(`/ppdb/${id}`)
export const simpanPengaturanPpdb = (data) => post("/ppdb/pengaturan", data)

// ===== Berkas PPDB & keamanan login =====
export const unggahBerkasPpdb = (formData) => post("/ppdb/berkas", formData, { timeout: 60000 })
export const getBerkasPpdb = (id) => get(`/ppdb/${id}/berkas`, { ttl: 0, force: true })
// Berkas berisi data pribadi: hanya bisa diambil dengan token admin, jadi diambil lewat fetch lalu dibuka sebagai blob.
export async function ambilBerkasPpdb(id, jenis) {
  const token = getSession()?.token
  const res = await fetch(`${API_URL}/ppdb/${id}/berkas/${jenis}`, { headers: token ? { Authorization: `Bearer ${token}` } : {}, cache: "no-store" })
  if (!res.ok) {
    let msg = "Gagal membuka berkas"
    try { msg = (await res.json()).message || msg } catch { /* abaikan */ }
    throw new ApiError(msg, res.status)
  }
  return { blob: await res.blob(), type: res.headers.get("Content-Type") || "" }
}
export const getAkunTerkunci = () => get("/akun-terkunci", { ttl: 0, force: true })
export const bukaKunciAkun = (kunci) => post("/akun-terkunci/buka", { kunci })

// ===== WhatsApp otomatis (Fonnte) =====
export const getWaStatus = () => get("/wa/status", { ttl: 0, force: true })
export const simpanWaPengaturan = (data) => post("/wa/pengaturan", data) // { otomatis?, absensi? }
export const ujiWa = (nomor) => post("/wa/uji", { nomor })

// ===== Cadangan, status sistem, pengaturan akademik, catatan wali, jadwal orang tua =====
// Mengambil berkas biner dengan token (tidak bisa lewat tautan biasa); mengembalikan { blob, type, nama }.
export async function ambilBlob(path) {
  const token = getSession()?.token
  const res = await fetch(`${API_URL}${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {}, cache: "no-store" })
  if (!res.ok) {
    let msg = "Gagal mengunduh berkas"
    try { msg = (await res.json()).message || msg } catch { /* abaikan */ }
    throw new ApiError(msg, res.status)
  }
  const cd = res.headers.get("Content-Disposition") || ""
  return { blob: await res.blob(), type: res.headers.get("Content-Type") || "", nama: (/filename="?([^";]+)"?/.exec(cd) || [])[1] || "" }
}
export const unduhCadangan = () => ambilBlob("/cadangan/unduh")
export const getCadanganStatus = () => get("/cadangan/status", { ttl: 0, force: true })
export const simpanPengingatCadangan = (hari) => post("/cadangan/pengaturan", { pengingat_hari: hari })
export const getStatusSistem = () => get("/status", { ttl: 0, force: true })
export const getStatusRingkas = () => get("/status/ringkas", { ttl: 0, force: true })
export const getAkademik = () => get("/akademik", { ttl: 0, force: true })
export const simpanSemester = (data) => post("/akademik/semester", data)
export const simpanSkala = (data) => post("/akademik/skala", data)
export const getCatatanWali = (kelas_id) => get("/catatan-wali", { query: { kelas_id }, ttl: 0, force: true })
export const simpanCatatanWali = (data) => post("/catatan-wali", data)
export const getJadwalSaya = () => get("/jadwal-saya", { ttl: 60000 })

// ===== Alias & fitur ekspor, rapor, serta catatan siswa =====
export const saveAbsensi = simpanAbsensi
export const statusPpdb = cekStatusPpdb
export const getCatatan = (id_siswa) => get("/catatan", { query: { id_siswa }, ttl: 0, force: true })
export const addCatatan = (data) => post("/catatan", data)
export const deleteCatatan = (id) => del(`/catatan/${id}`)
export const getRaporKelas = (kelas_id) => get("/rapor", { query: { kelas_id }, ttl: 0, force: true })
export const saveCatatanRapor = (data) => put("/rapor/catatan", data)
export const getEkskul = () =>
  get("/ekskul", { ttl: 60000 }).catch((err) => {
    if (err?.status === 404) return createDefaultEkskul()
    throw err
  })
export const addEkskul = (data) => post("/ekskul", data).then(afterWrite("/ekskul", "/dashboard"))
export const updateEkskul = (id, data) => put(`/ekskul/${id}`, data).then(afterWrite("/ekskul", "/dashboard"))
export const deleteEkskul = (id) => del(`/ekskul/${id}`).then(afterWrite("/ekskul", "/dashboard"))

export const getDokumen = () =>
  get("/dokumen", { ttl: 60000 }).catch((err) => {
    if (err?.status === 404) return createDefaultDokumen()
    throw err
  })
export const addDokumen = (formData) => post("/dokumen", formData, { timeout: 60000 }).then(afterWrite("/dokumen", "/dashboard"))
export const updateDokumen = (id, formData) => post(`/dokumen/${id}`, formData, { timeout: 60000 }).then(afterWrite("/dokumen", "/dashboard"))
export const deleteDokumen = (id) => del(`/dokumen/${id}`).then(afterWrite("/dokumen", "/dashboard"))
export const unduhDokumenUrl = (id) => `${API_URL}/dokumen/${id}/unduh`

// ===== Pengajuan Izin/Sakit Online, Riwayat Nilai & Ringkasan Guru =====
export const getIzinSaya = () => get("/izin-saya", { ttl: 0, force: true })
export const ajukanIzin = (payload) => post("/izin-saya", payload, { timeout: 60000 }).then(afterWrite("/izin-saya", "/izin", "/guru/ringkasan"))
export const getIzinList = (query) => get("/izin", { query, ttl: 0, force: true })
export const verifikasiIzin = (id, data) => put(`/izin/${id}`, data).then(afterWrite("/izin", "/absensi", "/guru/ringkasan"))
export const ambilLampiranIzin = (id) => ambilBlob(`/izin/${id}/lampiran`)
export const getRiwayatNilaiSaya = () => get("/riwayat-nilai-saya", { ttl: 30000 })
export const getGuruRingkasan = () => get("/guru/ringkasan", { ttl: 15000 })

// ===== Masa Aktif Langganan Sekolah =====
export const getLangganan = () => get("/langganan", { ttl: 15000 })
export const simpanPengingatLangganan = (data) => put("/langganan/pengingat", data).then(afterWrite("/langganan", "/status"))

export async function unduhEkspor(jenis, query) {
  const qs = query ? new URLSearchParams(Object.entries(query).filter(([, v]) => v != null && v !== "")).toString() : ""
  const { blob, nama } = await ambilBlob(`/ekspor/${jenis}${qs ? `?${qs}` : ""}`)
  const filename = nama || `ekspor_${jenis}.csv`
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
  return filename
}
