"use client"

import dynamic from "next/dynamic"
import Link from "next/link"
import {
  HiOutlineAcademicCap,
  HiOutlineBookOpen,
  HiOutlineCalendar,
  HiOutlineClipboardList,
  HiOutlineDocumentDownload,
  HiOutlineDocumentText,
  HiOutlineNewspaper,
  HiOutlineOfficeBuilding,
  HiOutlinePlus,
  HiOutlineSparkles,
  HiOutlineUpload,
  HiOutlineUserGroup,
  HiOutlineUsers,
} from "react-icons/hi"
import {
  getAkunTerkunci,
  getDashboard,
  getDokumen,
  getEkskul,
  getIzinList,
  getLangganan,
  getStatusRingkas,
  jadwalHariIni,
} from "../lib/api"
import { useAuth } from "../lib/auth"
import { useQuery } from "../lib/hooks"
import { hhmm, tanggal } from "../lib/format"
import { Badge, Button, Card, EmptyState, ErrorState, PageHeader, Skeleton, StatCard } from "../components/ui"

const SiswaChart = dynamic(() => import("../components/charts/SiswaChart"), {
  ssr: false,
  loading: () => <Skeleton className="h-[280px] w-full rounded-xl" />,
})

export default function AdminHome() {
  const { user } = useAuth()
  const dash = useQuery("/dashboard", getDashboard)
  const today = useQuery("/jadwal-hari-ini", () => jadwalHariIni(false))
  const kunci = useQuery("/akun-terkunci", getAkunTerkunci)
  const stat = useQuery("/status/ringkas", getStatusRingkas)
  const ekskul = useQuery("/ekskul", getEkskul, { persist: true })
  const dokumen = useQuery("/dokumen", getDokumen, { persist: true })
  const izinPending = useQuery("/izin?status=menunggu", () => getIzinList({ status: "menunggu" }))
  const langgananRes = useQuery("/langganan", getLangganan)
  const langInfo = langgananRes.data?.data
  const jumlahTerkunci = (kunci.data || []).filter((k) => k.terkunci).length
  const jumlahIzin = Array.isArray(izinPending.data) ? izinPending.data.length : 0

  const d = dash.data?.data
  const chart = (dash.data?.chart || []).map((k) => ({ label: k.kelas, total: k.total }))
  const jadwal = today.data?.data || []

  const totalEkskul = d?.total_ekskul ?? ekskul.data?.length
  const totalDokumen = d?.total_dokumen ?? dokumen.data?.length

  const kelolaGrup = [
    {
      judul: "Data & Akademik",
      items: [
        {
          to: "/siswapanel",
          label: "Data Siswa",
          info: d?.total_siswa != null ? `${d.total_siswa} siswa terdaftar` : "Kelola data siswa",
          icon: HiOutlineUserGroup,
          warna: "bg-blue-50 text-blue-600",
        },
        {
          to: "/absensi?tab=izin",
          label: "Pengajuan Izin",
          info: jumlahIzin > 0 ? `${jumlahIzin} menunggu verifikasi` : "Tidak ada yang menunggu",
          icon: HiOutlineDocumentText,
          warna: jumlahIzin > 0 ? "bg-amber-100 text-amber-700" : "bg-slate-100 text-slate-600",
        },
        {
          to: "/importsiswa",
          label: "Import Excel / CSV",
          info: "Impor siswa, guru & nilai",
          icon: HiOutlineUpload,
          warna: "bg-indigo-50 text-indigo-600",
        },
      ],
    },
    {
      judul: "Konten Website",
      items: [
        {
          to: "/artikelpanel",
          label: "Artikel & Berita",
          info: d?.total_artikel != null ? `${d.total_artikel} artikel terbit` : "Berita & informasi sekolah",
          icon: HiOutlineNewspaper,
          warna: "bg-emerald-50 text-emerald-600",
        },
        {
          to: "/ekskulpanel",
          label: "Ekstrakurikuler",
          info: totalEkskul != null ? `${totalEkskul} kegiatan aktif` : "Kelola jadwal & pembina",
          icon: HiOutlineSparkles,
          warna: "bg-blue-50 text-blue-600",
        },
        {
          to: "/dokumenpanel",
          label: "Pusat Unduhan",
          info: totalDokumen != null ? `${totalDokumen} dokumen tersedia` : "Upload PDF & panduan",
          icon: HiOutlineDocumentDownload,
          warna: "bg-emerald-50 text-emerald-600",
        },
      ],
    },
    {
      judul: "Profil & Layanan",
      items: [
        {
          to: "/profilpanel",
          label: "Sambutan & Profil",
          info: "Sambutan kepsek, visi, fasilitas",
          icon: HiOutlineAcademicCap,
          warna: "bg-indigo-50 text-indigo-600",
        },
        {
          to: "/kegiatanpanel",
          label: "Kalender Kegiatan",
          info: "Agenda terdekat & jadwal libur",
          icon: HiOutlineCalendar,
          warna: "bg-blue-50 text-blue-600",
        },
        {
          to: "/ppdbpanel",
          label: "PPDB Online",
          info: d?.ppdb_menunggu != null ? `${d.ppdb_menunggu} pendaftar menunggu` : "Kelola pendaftar baru",
          icon: HiOutlineClipboardList,
          warna: "bg-amber-50 text-amber-600",
        },
      ],
    },
  ]

  return (
    <>
      <PageHeader
        title={`Halo, ${user?.username || "Admin"}!`}
        subtitle="Ringkasan data sekolah, konten website, dan jadwal hari ini"
        actions={
          <>
            <Button to="/addsiswa" icon={HiOutlinePlus} size="sm">Siswa</Button>
            <Button to="/addguru" icon={HiOutlinePlus} size="sm" variant="secondary">Guru</Button>
            <Button to="/addartikel" icon={HiOutlinePlus} size="sm" variant="secondary">Artikel</Button>
            <Button to="/dokumenpanel" icon={HiOutlinePlus} size="sm" variant="secondary">Dokumen</Button>
          </>
        }
      />

      {jumlahIzin > 0 && (
        <Link
          href="/absensi?tab=izin"
          className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 transition hover:bg-amber-100"
        >
          <span>
            <b>{jumlahIzin} pengajuan izin / sakit</b> dari orang tua menunggu verifikasi.
          </span>
          <span className="shrink-0 font-semibold">Periksa →</span>
        </Link>
      )}

      {stat.data?.jumlah > 0 && (
        <Link
          href="/statuspanel"
          className={`mb-4 flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm ${
            stat.data.status === "bahaya"
              ? "border-red-200 bg-red-50 text-red-900 hover:bg-red-100"
              : "border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100"
          }`}
        >
          <span>
            <b>Status sistem: {stat.data.status === "bahaya" ? "ada masalah" : "perlu perhatian"}</b> ({stat.data.jumlah} hal, mis. galat server atau cadangan data belum diunduh).
          </span>
          <span className="font-semibold">Lihat →</span>
        </Link>
      )}

      {jumlahTerkunci > 0 && (
        <Link
          href="/logaktivitas"
          className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 hover:bg-amber-100"
        >
          <span>
            <b>{jumlahTerkunci} akun terkunci</b> karena terlalu banyak gagal login.
          </span>
          <span className="font-semibold">Lihat →</span>
        </Link>
      )}

      {dash.error && !dash.data ? (
        <Card><ErrorState error={dash.error} onRetry={dash.refetch} /></Card>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <StatCard label="Siswa" value={d?.total_siswa} icon={HiOutlineUserGroup} loading={!d} />
          <StatCard label="Guru" value={d?.total_guru} icon={HiOutlineUsers} tone="indigo" loading={!d} />
          <StatCard label="Kelas" value={d?.total_kelas} icon={HiOutlineOfficeBuilding} tone="emerald" loading={!d} />
          <StatCard label="Mapel" value={d?.total_mapel} icon={HiOutlineBookOpen} tone="amber" loading={!d} />
        </div>
      )}

      {langInfo && (
        <Card className="mt-4 flex flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex flex-wrap items-center gap-2.5 text-sm">
            <Badge
              color={
                langInfo.status_efektif === "terkunci" || langInfo.status_efektif === "masa_tenggang"
                  ? "red"
                  : langInfo.status_efektif === "segera_berakhir"
                    ? "amber"
                    : "green"
              }
            >
              {langInfo.status_efektif === "terkunci"
                ? "Terkunci"
                : langInfo.status_efektif === "masa_tenggang"
                  ? "Masa Tenggang"
                  : langInfo.status_efektif === "segera_berakhir"
                    ? `Segera Berakhir (H-${langInfo.sisa_hari})`
                    : "Langganan Aktif"}
            </Badge>
            <span className="text-slate-600">
              Paket <b>{langInfo.paket}</b> · Berlaku sampai <b>{tanggal(langInfo.tanggal_berakhir)}</b>
              {langInfo.sisa_hari >= 0 ? ` (${langInfo.sisa_hari} hari lagi)` : ""}
            </span>
          </div>
          <Link href="/langganan" className="text-xs font-semibold text-blue-600 hover:underline">
            Detail Langganan →
          </Link>
        </Card>
      )}

      {/* ===== AKSES CEPAT TERKELOMPOK ===== */}
      <section className="mt-6 grid gap-4 lg:grid-cols-3" aria-label="Pintasan panel admin">
        {kelolaGrup.map((grup) => (
          <Card key={grup.judul} className="p-4">
            <h2 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">
              {grup.judul}
            </h2>
            <div className="space-y-2">
              {grup.items.map((item) => (
                <Link
                  key={item.to}
                  href={item.to}
                  className="flex items-center gap-3 rounded-xl p-2 transition hover:bg-slate-50"
                >
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${item.warna}`}>
                    <item.icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-slate-900">{item.label}</p>
                    <p className="truncate text-xs text-slate-500">{item.info}</p>
                  </div>
                </Link>
              ))}
            </div>
          </Card>
        ))}
      </section>

      <div className="mt-6 grid gap-6 xl:grid-cols-5">
        <Card className="p-4 sm:p-6 xl:col-span-3">
          <h2 className="mb-4 font-bold text-slate-900">Siswa per Kelas</h2>
          {!dash.data ? (
            <Skeleton className="h-[280px] rounded-xl" />
          ) : chart.length === 0 ? (
            <EmptyState title="Belum ada kelas" />
          ) : (
            <SiswaChart data={chart} />
          )}
        </Card>

        <Card className="p-4 sm:p-6 xl:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-bold text-slate-900">
              Jadwal Hari Ini{today.data?.hari ? ` · ${today.data.hari}` : ""}
            </h2>
            <Link href="/jadwalpanel" className="text-xs font-semibold text-blue-600 hover:underline">
              Kelola
            </Link>
          </div>
          {today.loading && !today.data ? (
            <div className="space-y-3">
              {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-12" />)}
            </div>
          ) : jadwal.length === 0 ? (
            <EmptyState icon={HiOutlineCalendar} title="Tidak ada jadwal hari ini" />
          ) : (
            <ul className="max-h-[320px] space-y-2 overflow-y-auto pr-1">
              {jadwal.map((j) => (
                <li
                  key={j.id}
                  className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3"
                >
                  <span className="shrink-0 text-xs font-bold text-blue-700">
                    {hhmm(j.jam_mulai)}
                    <br />
                    {hhmm(j.jam_selesai)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {j.mapel?.mapel || "-"}
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      {j.guru?.nama_guru || "-"}
                    </p>
                  </div>
                  <Badge color="blue">{j.kelas?.nama_kelas}</Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  )
}
