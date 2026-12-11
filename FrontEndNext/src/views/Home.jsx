"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  HiOutlineAcademicCap,
  HiOutlineBookOpen,
  HiOutlineOfficeBuilding,
  HiOutlineUserGroup,
  HiOutlineUsers,
  HiOutlineX,
} from "react-icons/hi";
import { getBeranda } from "../lib/api";
import { useQuery } from "../lib/hooks";
import { tanggal } from "../lib/format";
import { Avatar, Card, ErrorState, Skeleton } from "../components/ui";

const SiswaChart = dynamic(() => import("../components/charts/SiswaChart"), {
  ssr: false,
  loading: () => <Skeleton className="h-[280px] w-full rounded-xl" />,
});

const RUNNING = [
  "Selamat datang di website resmi sekolah kami 🌟",
  "Ikuti artikel dan kegiatan terbaru sekolah",
  "Orang tua dapat memantau nilai anak melalui Portal Orang Tua",
];

const AUTO_NEXT_MS = 8000;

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
  return (
    <button
      type="button"
      onClick={() => onSelect?.(a)}
      className="card group flex min-h-[116px] w-full shrink-0 flex-col overflow-hidden p-0 text-center transition hover:-translate-y-0.5 hover:shadow-lift sm:min-h-[120px] sm:flex-row sm:text-left"
    >
      <div className="flex h-32 w-full shrink-0 items-center justify-center overflow-hidden bg-slate-100 p-2 sm:h-28 sm:w-28">
        {a?.foto_url ? (
          <img
            src={a.foto_url}
            alt={a?.judul || "Artikel"}
            loading="lazy"
            decoding="async"
            className="h-full w-full rounded-xl object-cover transition duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center rounded-xl bg-gradient-to-br from-blue-100 to-indigo-100 text-3xl">
            📰
          </div>
        )}
      </div>

      <div className="flex min-w-0 flex-1 flex-col justify-center bg-white p-3.5 sm:p-4">
        <h3 className="line-clamp-2 text-sm font-bold text-slate-900 sm:text-base">
          {a?.judul || "Tanpa Judul"}
        </h3>
        <p className="mt-1 text-xs font-semibold uppercase tracking-wider text-blue-600">
          {tanggal(a?.tanggal_upload)}
        </p>
        <p className="mt-1.5 text-xs font-medium text-slate-500 group-hover:text-blue-600">
          ... lihat selengkapnya
        </p>
      </div>
    </button>
  );
}

function AparatCard({ g }) {
  return (
    <div className="card group flex h-full w-[72vw] max-w-[260px] shrink-0 snap-start select-none flex-col overflow-hidden transition hover:-translate-y-1 hover:shadow-lift sm:w-[calc((100%-1rem)/2)] sm:max-w-none lg:w-[calc((100%-2rem)/3)]">
      <div className="h-44 w-full shrink-0 overflow-hidden bg-slate-100 sm:h-64">
        {g?.foto_url ? (
          <img
            src={g.foto_url}
            alt={g?.nama_guru || "Aparat Sekolah"}
            loading="lazy"
            decoding="async"
            draggable={false}
            className="h-full w-full object-cover object-top transition duration-500 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-blue-50 to-indigo-100">
            <Avatar
              src={null}
              name={g?.nama_guru}
              size="h-20 w-20 text-xl sm:h-24 sm:w-24 sm:text-2xl"
            />
          </div>
        )}
      </div>
      <div className="flex flex-1 flex-col justify-center p-3.5 sm:p-5">
        <p className="line-clamp-1 text-xs font-medium text-blue-600">
          {g?.jabatan}
        </p>
        <h3 className="mt-1 line-clamp-1 text-sm font-bold text-slate-900 sm:text-lg">
          {g?.nama_guru}
        </h3>
        {g?.mengajar && (
          <p className="mt-1 line-clamp-2 text-xs text-slate-500 sm:mt-1.5 sm:text-sm">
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
  const startXRef = useRef(0);
  const startScrollLeftRef = useRef(0);
  const [dragging, setDragging] = useState(false);

  // Gandakan 3x agar saat sampai aparat terakhir langsung menyambung ke aparat pertama tanpa putus
  const loopItems = useMemo(() => {
    if (!guruList.length) return [];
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
      if (!el || isDraggingRef.current) return;
      const firstCard = el.firstElementChild;
      const step = firstCard
        ? firstCard.getBoundingClientRect().width + 12
        : 220;
      el.scrollBy({ left: step, behavior: "smooth" });
    }, AUTO_NEXT_MS);
    return () => clearInterval(timer);
  }, [guruList.length]);

  const handlePointerDown = (e) => {
    const el = trackRef.current;
    if (!el) return;
    isDraggingRef.current = true;
    setDragging(true);
    startXRef.current = e.clientX;
    startScrollLeftRef.current = el.scrollLeft;
    el.setPointerCapture?.(e.pointerId);
  };

  const handlePointerMove = (e) => {
    if (!isDraggingRef.current) return;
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
      <div className="flex justify-start">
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
      className={`flex w-full max-w-full touch-pan-y gap-3 overflow-x-auto pb-1 sm:gap-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${
        dragging ? "cursor-grabbing" : "cursor-grab snap-x snap-mandatory"
      }`}
    >
      {loopItems.map((g, idx) => (
        <AparatCard key={`${g?.id_guru ?? "g"}-${idx}`} g={g} />
      ))}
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

export default function Home({ initial = null }) {
  // 1 request untuk seluruh beranda; data lama tampil seketika, lalu diperbarui diam-diam
  const { data, loading, error, refetch } = useQuery("/beranda", getBeranda, {
    persist: true,
    initialData: initial,
  });
  const [selectedArtikel, setSelectedArtikel] = useState(null);
  const [showMap, setShowMap] = useState(false);

  const guruList = data?.guru || [];
  const artikelList = data?.artikel || [];

  if (error && !data)
    return (
      <div className="mx-auto max-w-3xl py-20">
        <ErrorState error={error} onRetry={refetch} />
      </div>
    );

  const bg = data?.latar?.[0]?.url;
  const id = data?.identitas;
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
      {/* ===== HERO ===== */}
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

            <div className="mt-6 flex flex-wrap justify-center gap-3 sm:mt-8">
              <Link
                href="/artikel"
                className="btn btn-primary btn-lg shadow-md"
              >
                Baca Artikel
              </Link>
              <Link
                href="/loginorangtua"
                className="btn btn-secondary btn-lg bg-white/95 shadow-md"
              >
                Portal Orang Tua
              </Link>
            </div>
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

      {/* ===== STATISTIK ===== */}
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

      {/* ===== ARTIKEL (KIRI, SEMUA + SCROLL ATAS BAWAH) & APARAT SEKOLAH (KANAN, GESER LOOP) ===== */}
      <section className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
        {/* KIRI: ARTIKEL (SEMUA ARTIKEL KE BAWAH, SCROLL ATAS-BAWAH) */}
        <div className="min-w-0 lg:col-span-6">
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
            <div className="flex max-h-[340px] touch-pan-y overscroll-contain flex-col gap-3 overflow-y-auto pr-1.5 [-webkit-overflow-scrolling:touch]">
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

        {/* KANAN: APARAT SEKOLAH (GESER KIRI KANAN TANPA PUTUS) */}
        <div className="min-w-0 lg:col-span-6">
          <div className="mb-5 flex items-center justify-between gap-2">
            <h2 className="text-xl font-bold text-slate-900 sm:text-2xl">
              Aparat Sekolah
            </h2>
          </div>

          {!data ? (
            <Skeleton className="h-80 rounded-2xl" />
          ) : (
            <AparatInfiniteTrack guruList={guruList} />
          )}
        </div>
      </section>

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
          {showMap ? (
            <iframe
              title="Peta lokasi sekolah"
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              src={`https://www.google.com/maps?q=${encodeURIComponent(
                id?.nama_sekolah
                  ? `${id.nama_sekolah} Parepare`
                  : "UPTD SD Negeri 22 Parepare",
              )}&output=embed`}
              className="h-64 w-full border-0 sm:h-80 lg:h-96"
              allowFullScreen
            />
          ) : (
            <div className="flex h-64 flex-col items-center justify-center gap-3 bg-slate-50 p-6 text-center sm:h-80">
              <p className="text-sm text-slate-600">
                {id?.nama_sekolah || "UPTD SD Negeri 22 Parepare"}
              </p>
              <button
                type="button"
                onClick={() => setShowMap(true)}
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
              >
                Tampilkan Peta
              </button>
            </div>
          )}
        </Card>
      </section>

      <ArtikelModal
        artikel={selectedArtikel}
        onClose={() => setSelectedArtikel(null)}
      />
    </div>
  );
}