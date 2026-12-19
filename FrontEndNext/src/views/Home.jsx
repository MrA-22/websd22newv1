"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  HiOutlineAcademicCap,
  HiOutlineBookOpen,
  HiOutlineOfficeBuilding,
  HiOutlinePhotograph,
  HiOutlineSparkles,
  HiOutlineUserGroup,
  HiOutlineUsers,
  HiOutlineX,
} from "react-icons/hi";
import { getAlbumList, getBeranda, getProfil } from "../lib/api";
import { useQuery } from "../lib/hooks";
import { tanggal } from "../lib/format";
import { Avatar, Card, ErrorState, Skeleton } from "../components/ui";
import PengumumanList from "../components/PengumumanList";
import PrestasiBeranda from "../components/PrestasiBeranda";
import PpdbBanner from "../components/PpdbBanner";
import AgendaTerdekat from "../components/AgendaTerdekat";

const SiswaChart = dynamic(() => import("../components/charts/SiswaChart"), {
  ssr: false,
  loading: () => <Skeleton className="h-[280px] w-full rounded-xl" />,
});

const RUNNING = [
  "Selamat datang di website resmi sekolah kami 🌟",
  "Ikuti artikel dan kegiatan terbaru sekolah",
  "Orang tua dapat memantau nilai anak melalui Portal Orang Tua",
];

const AUTO_NEXT_MS = 4000;

function getArticleId(a) {
  return a?.id_artikel ?? a?.id ?? a?.slug ?? null;
}

function getFullArticleText(a) {
  return (
    a?.isi ??
    a?.konten ??
    a?.isi_artikel ??
    a?.deskripsi ??
    a?.ringkasan ??
    "Tidak ada konten artikel."
  );
}

function ArtikelCard({ a, onSelect }) {
  const [imgErr, setImgErr] = useState(false);
  const summary = a?.ringkasan || a?.deskripsi || a?.isi || a?.konten || "";

  return (
    <button
      type="button"
      onClick={() => onSelect?.(a)}
      className="card group flex min-h-[156px] w-full shrink-0 flex-col overflow-hidden p-0 text-left transition hover:-translate-y-0.5 hover:shadow-lift sm:min-h-[184px] sm:flex-row lg:min-h-[196px]"
    >
      <div className="flex h-44 w-full shrink-0 items-center justify-center overflow-hidden bg-slate-100 p-2.5 sm:h-auto sm:w-44 md:w-48 lg:w-44 xl:w-48">
        {a?.foto_url && !imgErr ? (
          <img
            src={a.foto_url}
            alt={a?.judul || "Artikel"}
            loading="lazy"
            decoding="async"
            onError={() => setImgErr(true)}
            className="h-full w-full rounded-xl object-cover transition duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center rounded-xl bg-gradient-to-br from-blue-100 to-indigo-100 text-4xl">
            📰
          </div>
        )}
      </div>

      <div className="flex min-w-0 flex-1 flex-col justify-between bg-white p-4 sm:p-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-blue-600">
            {tanggal(a?.tanggal_upload)}
          </p>
          <h3 className="mt-1 line-clamp-2 text-base font-bold leading-snug text-slate-900 sm:text-lg">
            {a?.judul || "Tanpa Judul"}
          </h3>
          {summary && (
            <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-slate-600 sm:text-sm">
              {summary}
            </p>
          )}
        </div>
        <p className="mt-3 text-xs font-semibold text-blue-600 group-hover:underline sm:text-sm">
          Lihat selengkapnya →
        </p>
      </div>
    </button>
  );
}

function AparatFoto({ src, name, avatarSize }) {
  const [imgErr, setImgErr] = useState(false);

  useEffect(() => {
    setImgErr(false);
  }, [src]);

  if (src && !imgErr) {
    return (
      <img
        src={src}
        alt={name || "Aparat Sekolah"}
        loading="lazy"
        decoding="async"
        draggable={false}
        onError={() => setImgErr(true)}
        className="h-full w-full object-cover object-center transition duration-500 group-hover:scale-105"
      />
    );
  }

  return (
    <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-blue-50 to-indigo-100">
      <Avatar src={null} name={name} size={avatarSize} />
    </div>
  );
}

function KepalaSekolahCard({ g }) {
  return (
    <div className="flex justify-center">
      <div className="card group flex w-[40%] max-w-[168px] flex-col overflow-hidden bg-white shadow-soft transition hover:-translate-y-1 hover:shadow-lift sm:w-[38%] sm:max-w-[205px]">
        <div className="aspect-[3/4] w-full shrink-0 overflow-hidden bg-slate-100">
          <AparatFoto
            src={g?.foto_url}
            name={g?.nama_guru}
            avatarSize="h-14 w-14 text-base sm:h-20 sm:w-20 sm:text-xl"
          />
        </div>
        <div className="flex flex-1 flex-col items-center justify-center p-2.5 text-center sm:p-3.5">
          <p className="line-clamp-1 text-[10px] font-semibold text-blue-600 sm:text-xs">
            {g?.jabatan || "Kepala Sekolah"}
          </p>
          <h3 className="mt-0.5 line-clamp-1 text-xs font-bold text-slate-900 sm:text-sm lg:text-base">
            {g?.nama_guru}
          </h3>
          {g?.mengajar && (
            <p className="mt-0.5 line-clamp-1 text-[10px] text-slate-500 sm:text-xs">
              {g.mengajar}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function AparatCard({ g }) {
  return (
    <div className="card group flex h-full w-[calc((100%-1rem)/3)] shrink-0 snap-start select-none flex-col overflow-hidden bg-white transition hover:-translate-y-1 hover:shadow-lift sm:w-[calc((100%-1.5rem)/3)]">
      <div className="aspect-[3/4] w-full shrink-0 overflow-hidden bg-slate-100">
        <AparatFoto
          src={g?.foto_url}
          name={g?.nama_guru}
          avatarSize="h-12 w-12 text-sm sm:h-16 sm:w-16 sm:text-lg"
        />
      </div>
      <div className="flex flex-1 flex-col justify-center p-2 sm:p-3">
        <p className="line-clamp-1 text-[10px] font-medium text-blue-600 sm:text-xs">
          {g?.jabatan}
        </p>
        <h3 className="mt-0.5 line-clamp-1 text-xs font-bold text-slate-900 sm:text-sm">
          {g?.nama_guru}
        </h3>
        {g?.mengajar && (
          <p className="mt-0.5 line-clamp-1 text-[10px] text-slate-500 sm:text-xs">
            {g.mengajar}
          </p>
        )}
      </div>
    </div>
  );
}

function AparatInfiniteTrack({ guruList }) {
  const trackRef = useRef(null);
  const isDraggingRef = useRef(false);
  const isPausedRef = useRef(false);
  const startXRef = useRef(0);
  const startScrollLeftRef = useRef(0);
  const [dragging, setDragging] = useState(false);

  const loopItems = useMemo(() => {
    if (!guruList.length) return [];
    if (guruList.length === 1) return guruList;
    return [...guruList, ...guruList, ...guruList];
  }, [guruList]);

  const normalizeLoopScroll = () => {
    const el = trackRef.current;
    if (!el || guruList.length <= 1) return;
    const segmentWidth = el.scrollWidth / 3;
    if (segmentWidth <= 0) return;

    if (el.scrollLeft <= 2) {
      el.scrollLeft += segmentWidth;
    } else if (el.scrollLeft >= segmentWidth * 2 - 2) {
      el.scrollLeft -= segmentWidth;
    }
  };

  useEffect(() => {
    const el = trackRef.current;
    if (!el || guruList.length <= 1) return;
    const frame = requestAnimationFrame(() => {
      const segmentWidth = el.scrollWidth / 3;
      if (segmentWidth > 0) {
        el.scrollLeft = segmentWidth;
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [guruList.length]);

  useEffect(() => {
    if (guruList.length <= 1) return;
    const timer = setInterval(() => {
      const el = trackRef.current;
      if (!el || isDraggingRef.current || isPausedRef.current) return;
      const firstCard = el.firstElementChild;
      const gap = window.innerWidth >= 640 ? 12 : 8;
      const step = firstCard
        ? firstCard.getBoundingClientRect().width + gap
        : 140;
      el.scrollBy({ left: step, behavior: "smooth" });
    }, AUTO_NEXT_MS);
    return () => clearInterval(timer);
  }, [guruList.length]);

  // Drag manual hanya untuk mouse di desktop agar swipe sentuh di Android memakai native scroll yang halus
  const handlePointerDown = (e) => {
    if (e.pointerType !== "mouse") return;
    const el = trackRef.current;
    if (!el) return;
    isDraggingRef.current = true;
    setDragging(true);
    startXRef.current = e.clientX;
    startScrollLeftRef.current = el.scrollLeft;
    el.setPointerCapture?.(e.pointerId);
  };

  const handlePointerMove = (e) => {
    if (!isDraggingRef.current || e.pointerType !== "mouse") return;
    const el = trackRef.current;
    if (!el) return;
    const dx = e.clientX - startXRef.current;
    el.scrollLeft = startScrollLeftRef.current - dx;
    normalizeLoopScroll();
  };

  const handlePointerUp = (e) => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    setDragging(false);
    trackRef.current?.releasePointerCapture?.(e.pointerId);
    normalizeLoopScroll();
  };

  if (!guruList.length) {
    return (
      <Card className="p-8 text-center text-sm text-slate-500">
        Belum ada data guru.
      </Card>
    );
  }

  if (guruList.length === 1) {
    return (
      <div className="flex justify-center">
        <AparatCard g={guruList[0]} />
      </div>
    );
  }

  return (
    <div
      ref={trackRef}
      onScroll={normalizeLoopScroll}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onMouseEnter={() => {
        isPausedRef.current = true;
      }}
      onMouseLeave={() => {
        isPausedRef.current = false;
      }}
      onTouchStart={() => {
        isPausedRef.current = true;
      }}
      onTouchEnd={() => {
        setTimeout(() => {
          isPausedRef.current = false;
        }, 1800);
      }}
      className={`flex w-full max-w-full touch-pan-x touch-pan-y gap-2 overflow-x-auto pb-1 sm:gap-3 [-webkit-overflow-scrolling:touch] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${
        dragging ? "cursor-grabbing" : "cursor-grab snap-x snap-mandatory"
      }`}
    >
      {loopItems.map((g, idx) => (
        <AparatCard key={`${g?.id_guru ?? "g"}-${idx}`} g={g} />
      ))}
    </div>
  );
}

function SambutanKepalaSekolah({ kepalaSekolah, identitas, profil }) {
  const namaKepsek = kepalaSekolah?.nama_guru || identitas?.namakp_sekolah;
  const sambutan = (profil?.sambutan || "").trim() ||
    `Selamat datang di website resmi ${identitas?.nama_sekolah || "sekolah kami"}. Kami berkomitmen menghadirkan pendidikan berkualitas yang menumbuhkan kecerdasan, karakter mulia, dan prestasi siswa.`;
  const visi = (profil?.visi || "").trim();

  if (!namaKepsek && !sambutan) return null;

  return (
    <section aria-labelledby="judul-sambutan">
      <Card className="overflow-hidden p-5 sm:p-7">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:gap-7">
          <div className="flex shrink-0 items-center gap-4 sm:flex-col sm:text-center">
            <div className="h-20 w-20 overflow-hidden rounded-2xl bg-slate-100 ring-2 ring-blue-100 sm:h-28 sm:w-28">
              <AparatFoto
                src={kepalaSekolah?.foto_url}
                name={namaKepsek}
                avatarSize="h-20 w-20 text-xl sm:h-28 sm:w-28 sm:text-2xl"
              />
            </div>
            <div className="sm:max-w-[160px]">
              <p className="text-xs font-semibold uppercase tracking-wide text-blue-600">
                Kepala Sekolah
              </p>
              <p className="mt-0.5 text-sm font-bold text-slate-900 sm:text-base">
                {namaKepsek || "Kepala Sekolah"}
              </p>
            </div>
          </div>

          <div className="min-w-0 flex-1 space-y-3">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
              <HiOutlineAcademicCap className="h-4 w-4" aria-hidden="true" />
              <h2 id="judul-sambutan">Sambutan Kepala Sekolah</h2>
            </div>

            <p className="whitespace-pre-line text-sm leading-relaxed text-slate-700 sm:text-base">
              &ldquo;{sambutan}&rdquo;
            </p>

            {visi && (
              <p className="rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5 text-xs leading-relaxed text-slate-600 sm:text-sm">
                <span className="font-semibold text-slate-800">Visi Sekolah:</span> {visi}
              </p>
            )}

            <div className="flex flex-wrap gap-2 pt-1">
              <Link href="/profil" className="btn btn-soft btn-sm">
                Profil Sekolah →
              </Link>
              <Link href="/ekstrakurikuler" className="btn btn-secondary btn-sm">
                <HiOutlineSparkles className="h-4 w-4 text-blue-600" aria-hidden="true" />
                Ekstrakurikuler &amp; Unduhan
              </Link>
            </div>
          </div>
        </div>
      </Card>
    </section>
  );
}

function MediaCover({ src, alt, fallbackIcon: FallbackIcon }) {
  const [imgErr, setImgErr] = useState(false);

  useEffect(() => {
    setImgErr(false);
  }, [src]);

  if (src && !imgErr) {
    return (
      <img
        src={src}
        alt={alt}
        loading="lazy"
        decoding="async"
        onError={() => setImgErr(true)}
        className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
      />
    );
  }

  return (
    <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-blue-50 to-indigo-100 text-blue-400">
      <FallbackIcon className="h-10 w-10" aria-hidden="true" />
    </div>
  );
}

function FasilitasDanGaleri({ fasilitas = [], albumList = [] }) {
  const fasList = Array.isArray(fasilitas) ? fasilitas.slice(0, 3) : [];
  const albList = Array.isArray(albumList) ? albumList.slice(0, 3) : [];

  if (!fasList.length && !albList.length) return null;

  return (
    <div className="space-y-12">
      {albList.length > 0 && (
        <section aria-labelledby="judul-galeri-beranda">
          <div className="mb-5 flex items-center justify-between gap-2">
            <h2
              id="judul-galeri-beranda"
              className="flex items-center gap-2 text-xl font-bold text-slate-900 sm:text-2xl"
            >
              <HiOutlinePhotograph className="h-6 w-6 text-blue-600" aria-hidden="true" />
              Galeri Kegiatan Terbaru
            </h2>
            <Link
              href="/galery"
              className="text-sm font-semibold text-blue-600 hover:underline"
            >
              Semua galeri →
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {albList.map((a) => (
              <Link
                key={a.id}
                href={`/galery/${a.id}`}
                className="card group overflow-hidden p-0 transition hover:-translate-y-0.5 hover:shadow-lift"
              >
                <div className="aspect-video w-full overflow-hidden bg-slate-100">
                  <MediaCover
                    src={a.cover_url}
                    alt={a.judul || "Album kegiatan"}
                    fallbackIcon={HiOutlinePhotograph}
                  />
                </div>
                <div className="p-4">
                  <h3 className="line-clamp-1 font-bold text-slate-900">{a.judul}</h3>
                  <p className="mt-1 text-xs text-slate-500">
                    {tanggal(a.tanggal)} · {a.jumlah_foto || 0} foto
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {fasList.length > 0 && (
        <section aria-labelledby="judul-fasilitas-beranda">
          <div className="mb-5 flex items-center justify-between gap-2">
            <h2
              id="judul-fasilitas-beranda"
              className="flex items-center gap-2 text-xl font-bold text-slate-900 sm:text-2xl"
            >
              <HiOutlineOfficeBuilding className="h-6 w-6 text-blue-600" aria-hidden="true" />
              Fasilitas Sekolah
            </h2>
            <Link
              href="/profil#fasilitas"
              className="text-sm font-semibold text-blue-600 hover:underline"
            >
              Selengkapnya →
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {fasList.map((f) => (
              <Card key={f.id} className="group overflow-hidden p-0">
                <div className="aspect-video w-full overflow-hidden bg-slate-100">
                  <MediaCover
                    src={f.foto_url}
                    alt={f.nama || "Fasilitas sekolah"}
                    fallbackIcon={HiOutlineOfficeBuilding}
                  />
                </div>
                <div className="p-4">
                  <h3 className="font-bold text-slate-900">{f.nama}</h3>
                  {f.deskripsi && (
                    <p className="mt-1 line-clamp-2 text-sm text-slate-600">{f.deskripsi}</p>
                  )}
                </div>
              </Card>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function ArtikelModal({ artikel, onClose }) {
  useEffect(() => {
    if (!artikel) return;
    const handleKeyDown = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [artikel, onClose]);

  if (!artikel) return null;

  const articleId = getArticleId(artikel);
  const fullText = getFullArticleText(artikel);

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="artikel-modal-title"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl"
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 bg-white/95 px-5 py-4 backdrop-blur-xs">
          <span className="text-xs font-semibold uppercase tracking-wider text-blue-600">
            {tanggal(artikel?.tanggal_upload)}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup artikel"
            className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
          >
            <HiOutlineX className="h-5 w-5" />
          </button>
        </div>

        <div className="p-5 sm:p-6">
          {artikel?.foto_url && (
            <div className="mb-5 overflow-hidden rounded-xl bg-slate-100">
              <img
                src={artikel.foto_url}
                alt={artikel?.judul || "Foto Artikel"}
                className="max-h-80 w-full object-cover"
              />
            </div>
          )}

          <h2
            id="artikel-modal-title"
            className="text-xl font-extrabold text-slate-900 sm:text-2xl"
          >
            {artikel?.judul || "Tanpa Judul"}
          </h2>

          <div className="mt-4 whitespace-pre-line text-sm leading-relaxed text-slate-700 sm:text-base">
            {fullText}
          </div>

          <div className="mt-6 flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
            {articleId ? (
              <Link
                href={`/artikel/${articleId}`}
                className="text-sm font-semibold text-blue-600 hover:underline"
              >
                Buka halaman penuh →
              </Link>
            ) : (
              <span />
            )}
            <button
              type="button"
              onClick={onClose}
              className="btn btn-secondary btn-sm"
            >
              Tutup
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Home({ initial = null, initialProfil = null, initialAlbum = null }) {
  const profil = useQuery("/profil", getProfil, { persist: true, initialData: initialProfil });
  const album = useQuery("/album", getAlbumList, { persist: true, initialData: initialAlbum });
  const { data, loading, error, refetch } = useQuery("/beranda", getBeranda, {
    persist: true,
    initialData: initial,
  });
  const [selectedArtikel, setSelectedArtikel] = useState(null);

  const guruList = useMemo(() => data?.guru || [], [data?.guru]);
  const id = data?.identitas;

  const { kepalaSekolah, guruScrollList } = useMemo(() => {
    if (!guruList.length) return { kepalaSekolah: null, guruScrollList: [] };
    const kepsek =
      guruList.find((g) => /kepala\s*sekolah/i.test(g?.jabatan || "")) ||
      (id?.namakp_sekolah
        ? guruList.find(
            (g) => (g?.nama_guru || "").toLowerCase() === id.namakp_sekolah.toLowerCase()
          )
        : null) ||
      null;
    const lainnya = kepsek ? guruList.filter((g) => g !== kepsek) : guruList;
    return { kepalaSekolah: kepsek, guruScrollList: lainnya };
  }, [guruList, id?.namakp_sekolah]);

  const artikelList = (data?.artikel || []).slice(0, 3);

  if (error && !data)
    return (
      <div className="mx-auto max-w-3xl py-20">
        <ErrorState error={error} onRetry={refetch} />
      </div>
    );

  const bg = data?.latar?.[0]?.url;
  const stats = data?.stats;
  const statItems = [
    { label: "Siswa", value: stats?.siswa, icon: HiOutlineUserGroup },
    { label: "Guru", value: stats?.guru, icon: HiOutlineUsers },
    { label: "Kelas", value: stats?.kelas, icon: HiOutlineOfficeBuilding },
    { label: "Mapel", value: stats?.mapel, icon: HiOutlineBookOpen },
  ];
  const chart = (data?.siswa_per_kelas || []).map((k) => ({
    label: k.kelas,
    total: k.total,
  }));

  return (
    <div className="mx-auto max-w-7xl space-y-12 overflow-x-clip px-4 py-6 sm:space-y-14 sm:px-6 sm:py-8">
      {/* ===== 1. HERO (LATAR SEKOLAH) ===== */}
      <section className="relative overflow-hidden rounded-none border border-slate-200/80 shadow-sm">
        <div className="relative w-full">
          {bg ? (
            <img
              src={bg}
              alt={id?.nama_sekolah || "Foto Sekolah"}
              fetchPriority="high"
              decoding="async"
              className="block h-auto max-h-[560px] w-full rounded-none object-cover"
            />
          ) : (
            <div className="flex min-h-[340px] w-full items-center justify-center bg-gradient-to-br from-blue-100 via-white to-indigo-100 sm:min-h-[440px]" />
          )}

          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center px-5 py-10 text-center">
            <motion.span
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="badge mb-3 bg-white/95 text-blue-700 shadow-sm ring-1 ring-slate-200 sm:mb-4"
            >
              <HiOutlineAcademicCap className="h-4 w-4" /> Website Resmi Sekolah
            </motion.span>

            {loading && !id ? (
              <Skeleton className="h-12 w-72 max-w-full" />
            ) : (
              <motion.h1
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                className="text-3xl font-extrabold leading-tight text-white [text-shadow:0_2px_14px_rgba(0,0,0,0.85)] sm:text-5xl md:text-6xl"
              >
                {id?.nama_sekolah || "Selamat Datang"}
              </motion.h1>
            )}
            <p className="mt-2 max-w-xl text-xs font-semibold text-white [text-shadow:0_1px_10px_rgba(0,0,0,0.85)] sm:mt-4 sm:text-base">
              {id?.alamat_sekolah}
            </p>
          </div>
        </div>

        <div
          className="overflow-hidden rounded-none border-t border-slate-200 bg-white py-2.5"
          aria-hidden="true"
        >
          <div className="flex w-max animate-marquee gap-16 whitespace-nowrap text-sm font-medium text-slate-700">
            {[...RUNNING, ...RUNNING, ...RUNNING, ...RUNNING].map((t, i) => (
              <span key={i}>{t}</span>
            ))}
          </div>
        </div>
      </section>

      {/* ===== 2. STATISTIK ===== */}
      <section
        aria-label="Statistik sekolah"
        className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4"
      >
        {statItems.map((s) => (
          <Card key={s.label} className="flex items-center gap-3 p-4">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
              <s.icon className="h-6 w-6" />
            </span>
            <div>
              {s.value == null ? (
                <Skeleton className="h-6 w-10" />
              ) : (
                <p className="text-2xl font-bold text-slate-900">{s.value}</p>
              )}
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                {s.label}
              </p>
            </div>
          </Card>
        ))}
      </section>

      {/* ===== 3. SAMBUTAN KEPALA SEKOLAH ===== */}
      <SambutanKepalaSekolah
        kepalaSekolah={kepalaSekolah}
        identitas={id}
        profil={profil.data}
      />

      {/* ===== 4. BANNER PPDB ONLINE ===== */}
      <PpdbBanner />

      {/* ===== 5. PENGUMUMAN & AGENDA TERDEKAT ===== */}
      <PengumumanList title="Pengumuman Sekolah" limit={3} />

      <AgendaTerdekat limit={4} />

      {/* ===== 6. ARTIKEL TERBARU (KIRI DESKTOP) & APARAT SEKOLAH (KANAN DESKTOP / DULUAN DI ANDROID) ===== */}
      <section className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
        <div className="order-2 min-w-0 lg:order-1 lg:col-span-6">
          <div className="mb-5 flex items-center justify-between gap-2">
            <h2 className="text-xl font-bold text-slate-900 sm:text-2xl">
              Artikel Terbaru
            </h2>
            <Link
              href="/artikel"
              className="text-sm font-semibold text-blue-600 hover:underline"
            >
              Semua →
            </Link>
          </div>

          {!data ? (
            <Skeleton className="h-80 rounded-2xl" />
          ) : artikelList.length === 0 ? (
            <Card className="p-8 text-center text-sm text-slate-500">
              Belum ada artikel.
            </Card>
          ) : (
            <div className="flex flex-col gap-4">
              {artikelList.map((a, i) => (
                <ArtikelCard
                  key={getArticleId(a) ?? i}
                  a={a}
                  onSelect={setSelectedArtikel}
                />
              ))}
            </div>
          )}
        </div>

        <div className="order-1 min-w-0 lg:order-2 lg:col-span-6">
          <div className="mb-5 flex items-center justify-between gap-2">
            <h2 className="text-xl font-bold text-slate-900 sm:text-2xl">
              Aparat Sekolah
            </h2>
          </div>

          {!data ? (
            <div className="space-y-4">
              <div className="flex justify-center">
                <Skeleton className="h-44 w-36 rounded-2xl sm:h-52 sm:w-44" />
              </div>
              <Skeleton className="h-44 w-full rounded-2xl sm:h-52" />
            </div>
          ) : guruList.length === 0 ? (
            <Card className="p-8 text-center text-sm text-slate-500">
              Belum ada data aparat sekolah.
            </Card>
          ) : (
            <div className="space-y-4 sm:space-y-5">
              {kepalaSekolah && <KepalaSekolahCard g={kepalaSekolah} />}
              {guruScrollList.length > 0 && (
                <AparatInfiniteTrack guruList={guruScrollList} />
              )}
            </div>
          )}
        </div>
      </section>

      {/* ===== 7. PRESTASI SEKOLAH ===== */}
      <PrestasiBeranda prestasi={profil.data?.prestasi} />

      {/* ===== 8. FASILITAS & GALERI KEGIATAN TERBARU ===== */}
      <FasilitasDanGaleri
        fasilitas={profil.data?.fasilitas}
        albumList={album.data}
      />

      {/* ===== CHART ===== */}
      {chart.length > 0 && (
        <section>
          <h2 className="mb-5 text-xl font-bold text-slate-900 sm:text-2xl">
            Jumlah Siswa per Kelas
          </h2>
          <Card className="p-4 sm:p-6">
            <SiswaChart data={chart} />
          </Card>
        </section>
      )}

      {/* ===== PETA ===== */}
      <section>
        <h2 className="mb-5 text-xl font-bold text-slate-900 sm:text-2xl">
          Lokasi Sekolah
        </h2>
        <Card className="overflow-hidden">
          <iframe
            title="Peta lokasi sekolah"
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
            src="https://www.google.com/maps?q=-4.004747,119.6419765&z=17&output=embed"
            className="h-64 w-full border-0 sm:h-80 lg:h-96"
            allowFullScreen
          />
        </Card>
      </section>

      <ArtikelModal
        artikel={selectedArtikel}
        onClose={() => setSelectedArtikel(null)}
      />
    </div>
  );
}