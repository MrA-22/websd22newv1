"use client"

import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { AnimatePresence, motion } from "framer-motion"
import clsx from "clsx"
import {
  HiOutlineCheckCircle, HiOutlineChevronLeft, HiOutlineChevronRight, HiOutlineExclamation,
  HiOutlineInformationCircle, HiOutlinePhotograph, HiOutlineSearch, HiOutlineX, HiOutlineRefresh,
} from "react-icons/hi"
import { initials } from "../../lib/format"
import { useDebounce, useEscape, useScrollLock } from "../../lib/hooks"

/* ============ Tombol ============ */
export function Spinner({ className = "h-4 w-4" }) {
  return (
    <svg className={clsx("animate-spin", className)} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" className="opacity-25" />
      <path d="M22 12a10 10 0 0 0-10-10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  )
}

const VARIANT = {
  primary: "btn-primary", secondary: "btn-secondary", ghost: "btn-ghost",
  danger: "btn-danger", success: "btn-success", soft: "btn-soft",
}

export function Button({ variant = "primary", size = "md", loading = false, to, icon: Icon, className, children, disabled, type = "button", ...props }) {
  const cls = clsx("btn", VARIANT[variant], size === "sm" && "btn-sm", size === "lg" && "btn-lg", className)
  const content = (
    <>
      {loading ? <Spinner /> : Icon ? <Icon className="h-4 w-4 shrink-0" aria-hidden="true" /> : null}
      {children}
    </>
  )
  if (to) return <Link href={to} className={cls} {...props}>{content}</Link>
  return <button type={type} className={cls} disabled={disabled || loading} {...props}>{content}</button>
}

/* ============ Kartu & tampilan dasar ============ */
export function Card({ className, children, ...props }) {
  return <div className={clsx("card", className)} {...props}>{children}</div>
}

const BADGE = {
  blue: "bg-blue-50 text-blue-700", green: "bg-emerald-50 text-emerald-700", amber: "bg-amber-50 text-amber-700",
  red: "bg-red-50 text-red-700", slate: "bg-slate-100 text-slate-600", indigo: "bg-indigo-50 text-indigo-700",
}
export function Badge({ color = "slate", children, className }) {
  return <span className={clsx("badge", BADGE[color], className)}>{children}</span>
}

export function Avatar({ src, name, size = "h-10 w-10", className }) {
  const [failed, setFailed] = useState(false)
  useEffect(() => setFailed(false), [src])
  if (src && !failed) {
    return <img src={src} alt={name || ""} loading="lazy" decoding="async" onError={() => setFailed(true)}
      className={clsx("shrink-0 rounded-full object-cover bg-slate-100", size, className)} />
  }
  return (
    <span className={clsx("flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 text-xs font-bold text-white", size, className)} aria-hidden="true">
      {initials(name)}
    </span>
  )
}

export function Skeleton({ className }) {
  return <div className={clsx("skeleton", className)} aria-hidden="true" />
}

export function EmptyState({ icon: Icon = HiOutlinePhotograph, title = "Belum ada data", text, action }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
        <Icon className="h-7 w-7" />
      </span>
      <p className="font-semibold text-slate-800">{title}</p>
      {text && <p className="mt-1 max-w-sm text-sm text-slate-500">{text}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

export function ErrorState({ error, onRetry }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center" role="alert">
      <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-red-500">
        <HiOutlineExclamation className="h-7 w-7" />
      </span>
      <p className="font-semibold text-slate-800">Data gagal dimuat</p>
      <p className="mt-1 max-w-sm text-sm text-slate-500">{error?.message || "Terjadi kesalahan."}</p>
      {onRetry && <Button variant="secondary" size="sm" icon={HiOutlineRefresh} className="mt-5" onClick={onRetry}>Coba lagi</Button>}
    </div>
  )
}

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="gradient-text text-2xl font-bold sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

export function StatCard({ label, value, icon: Icon, tone = "blue", loading }) {
  const tones = {
    blue: "bg-blue-50 text-blue-600", indigo: "bg-indigo-50 text-indigo-600",
    emerald: "bg-emerald-50 text-emerald-600", amber: "bg-amber-50 text-amber-600",
  }
  return (
    <Card className="flex items-center gap-4 p-4 sm:p-5">
      <span className={clsx("flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl", tones[tone])}>
        <Icon className="h-6 w-6" />
      </span>
      <div className="min-w-0">
        <p className="truncate text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
        {loading ? <Skeleton className="mt-1.5 h-7 w-14" /> : <p className="text-2xl font-bold text-slate-900">{value}</p>}
      </div>
    </Card>
  )
}

/* ============ Form ============ */
export function Field({ label, error, hint, required, children, className }) {
  const id = useId()
  return (
    <div className={className}>
      {label && <label htmlFor={id} className="label">{label}{required && <span className="text-red-500"> *</span>}</label>}
      {typeof children === "function" ? children(id) : children}
      {error ? <p className="mt-1.5 text-xs text-red-600" role="alert">{error}</p> : hint ? <p className="mt-1.5 text-xs text-slate-500">{hint}</p> : null}
    </div>
  )
}

export function Input({ label, error, hint, required, className, ...props }) {
  return (
    <Field label={label} error={error} hint={hint} required={required} className={className}>
      {(id) => <input id={id} aria-invalid={!!error} className={clsx("input", error && "input-error")} required={required} {...props} />}
    </Field>
  )
}

export function Select({ label, error, hint, required, className, children, ...props }) {
  return (
    <Field label={label} error={error} hint={hint} required={required} className={className}>
      {(id) => <select id={id} aria-invalid={!!error} className={clsx("input", error && "input-error")} {...props}>{children}</select>}
    </Field>
  )
}

export function Textarea({ label, error, hint, required, className, rows = 4, ...props }) {
  return (
    <Field label={label} error={error} hint={hint} required={required} className={className}>
      {(id) => <textarea id={id} rows={rows} aria-invalid={!!error} className={clsx("input resize-y", error && "input-error")} {...props} />}
    </Field>
  )
}

export function SearchBox({ value, onChange, placeholder = "Cari...", className }) {
  const [local, setLocal] = useState(value ?? "")
  const debounced = useDebounce(local, 250)
  const first = useRef(true)

  useEffect(() => {
    if (first.current) { first.current = false; return }
    onChange(debounced)
  }, [debounced]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className={clsx("relative", className)}>
      <HiOutlineSearch className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
      <input type="search" value={local} onChange={(e) => setLocal(e.target.value)} placeholder={placeholder}
        aria-label={placeholder} className="input pl-10" />
    </div>
  )
}

/** Unggah gambar: klik / seret-lepas, dengan pratinjau & validasi ukuran. */
export function FileDrop({ label = "Foto", file, onChange, currentUrl, maxMB = 5, error, hint }) {
  const [over, setOver] = useState(false)
  const [localError, setLocalError] = useState("")
  const inputRef = useRef(null)
  const preview = useMemo(() => (file ? URL.createObjectURL(file) : null), [file])

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview) }, [preview])

  const pick = (f) => {
    if (!f) return
    if (!f.type.startsWith("image/")) return setLocalError("File harus berupa gambar.")
    if (f.size > maxMB * 1024 * 1024) return setLocalError(`Ukuran maksimal ${maxMB} MB.`)
    setLocalError("")
    onChange(f)
  }

  const shown = preview || currentUrl
  return (
    <Field label={label} error={error || localError} hint={hint || `JPG, PNG, atau WebP. Maks ${maxMB} MB — otomatis dikompres.`}>
      {() => (
        <div
          onDragOver={(e) => { e.preventDefault(); setOver(true) }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); pick(e.dataTransfer.files?.[0]) }}
          className={clsx("flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed p-4 text-center transition sm:flex-row sm:text-left",
            over ? "border-blue-500 bg-blue-50" : "border-slate-300 bg-slate-50")}
        >
          {shown ? (
            <img src={shown} alt="Pratinjau" className="h-24 w-24 rounded-xl object-cover ring-1 ring-slate-200" />
          ) : (
            <span className="flex h-24 w-24 items-center justify-center rounded-xl bg-white text-slate-300 ring-1 ring-slate-200"><HiOutlinePhotograph className="h-9 w-9" /></span>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-slate-700">{file ? file.name : "Seret gambar ke sini, atau pilih dari perangkat"}</p>
            <div className="mt-2 flex flex-wrap justify-center gap-2 sm:justify-start">
              <Button size="sm" variant="secondary" onClick={() => inputRef.current?.click()}>{shown ? "Ganti gambar" : "Pilih gambar"}</Button>
              {file && <Button size="sm" variant="ghost" onClick={() => onChange(null)}>Batal</Button>}
            </div>
          </div>
          <input ref={inputRef} type="file" accept="image/*" className="hidden"
            onChange={(e) => { pick(e.target.files?.[0]); e.target.value = "" }} />
        </div>
      )}
    </Field>
  )
}

/* ============ Modal ============ */
const SIZES = { sm: "sm:max-w-sm", md: "sm:max-w-lg", lg: "sm:max-w-2xl" }

export function Modal({ open, onClose, title, children, footer, size = "md" }) {
  useScrollLock(open)
  useEscape(onClose, open)

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={title}>
          <motion.div className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={onClose}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
          <motion.div
            initial={{ opacity: 0, y: 40, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 40 }}
            transition={{ type: "spring", damping: 28, stiffness: 320 }}
            className={clsx("relative flex max-h-[92dvh] w-full flex-col rounded-t-3xl bg-white shadow-lift sm:rounded-2xl", SIZES[size])}
          >
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
              <h2 className="text-base font-bold text-slate-900">{title}</h2>
              <button onClick={onClose} aria-label="Tutup" className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600">
                <HiOutlineX className="h-5 w-5" />
              </button>
            </div>
            <div className="overflow-y-auto px-5 py-4">{children}</div>
            {footer && <div className="safe-bottom flex flex-col-reverse gap-2 border-t border-slate-100 px-5 pt-4 sm:flex-row sm:justify-end">{footer}</div>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}

export function ConfirmDialog({ open, onClose, onConfirm, title = "Konfirmasi", message, confirmText = "Ya, hapus", loading, danger = true }) {
  return (
    <Modal open={open} onClose={loading ? () => {} : onClose} title={title} size="sm"
      footer={<>
        <Button variant="secondary" onClick={onClose} disabled={loading}>Batal</Button>
        <Button variant={danger ? "danger" : "primary"} onClick={onConfirm} loading={loading}>{confirmText}</Button>
      </>}>
      <p className="text-sm leading-relaxed text-slate-600">{message}</p>
    </Modal>
  )
}

/* ============ Toast ============ */
const ToastContext = createContext(null)
export const useToast = () => useContext(ToastContext)

const TOAST_STYLE = {
  success: ["bg-emerald-600", HiOutlineCheckCircle],
  error: ["bg-red-600", HiOutlineExclamation],
  info: ["bg-slate-800", HiOutlineInformationCircle],
}

export function ToastProvider({ children }) {
  const [items, setItems] = useState([])

  const push = useCallback((type, message) => {
    const id = Math.random().toString(36).slice(2)
    setItems((prev) => [...prev.slice(-3), { id, type, message }])
    setTimeout(() => setItems((prev) => prev.filter((t) => t.id !== id)), type === "error" ? 5000 : 3000)
  }, [])

  const api = useMemo(() => ({
    success: (m) => push("success", m), error: (m) => push("error", m), info: (m) => push("info", m),
  }), [push])

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[90] flex flex-col items-center gap-2 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:items-end" aria-live="polite">
        <AnimatePresence>
          {items.map((t) => {
            const [bg, Icon] = TOAST_STYLE[t.type]
            return (
              <motion.div key={t.id} layout initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95 }}
                className={clsx("pointer-events-auto flex w-full max-w-sm items-start gap-2.5 rounded-xl px-4 py-3 text-sm font-medium text-white shadow-lift", bg)}>
                <Icon className="mt-0.5 h-5 w-5 shrink-0" />
                <span>{t.message}</span>
              </motion.div>
            )
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  )
}

/* ============ Tabel responsif ============ */
/**
 * columns: [{ key, header, render?(row), primary?, className?, align? }]
 * Layar >= md: tabel. Layar kecil: kartu bertumpuk (tanpa scroll horizontal).
 * Kolom dengan key "actions" ditaruh di bawah kartu.
 */
export function ResponsiveTable({ columns, rows, rowKey, loading, empty, skeletonRows = 6 }) {
  const cell = (col, row) => (col.render ? col.render(row) : row[col.key] ?? "-")
  const primary = columns.find((c) => c.primary) || columns[0]
  const actions = columns.find((c) => c.key === "actions")
  const rest = columns.filter((c) => c !== primary && c !== actions)

  if (loading) {
    return (
      <div className="space-y-3" aria-busy="true">
        {Array.from({ length: skeletonRows }).map((_, i) => <Skeleton key={i} className="h-14 w-full rounded-xl" />)}
      </div>
    )
  }

  if (!rows.length) return <Card>{empty}</Card>

  return (
    <>
      <div className="table-wrap hidden md:block">
        <table className="table-base">
          <thead>
            <tr>{columns.map((c) => <th key={c.key} className={clsx(c.align === "right" && "text-right", c.align === "center" && "text-center")}>{c.header}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={rowKey(row)}>
                {columns.map((c) => (
                  <td key={c.key} className={clsx(c.className, c.align === "right" && "text-right", c.align === "center" && "text-center")}>{cell(c, row)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="space-y-3 md:hidden">
        {rows.map((row) => (
          <li key={rowKey(row)} className="card p-4">
            <div className="mb-3 min-w-0 font-semibold text-slate-900">{cell(primary, row)}</div>
            <dl className="space-y-1.5 text-sm">
              {rest.map((c) => (
                <div key={c.key} className="flex justify-between gap-4">
                  <dt className="shrink-0 text-slate-500">{c.header}</dt>
                  <dd className="min-w-0 break-words text-right text-slate-800">{cell(c, row)}</dd>
                </div>
              ))}
            </dl>
            {actions && <div className="mt-4 flex gap-2 border-t border-slate-100 pt-3">{cell(actions, row)}</div>}
          </li>
        ))}
      </ul>
    </>
  )
}

export function Pagination({ page, totalPages, onPage, from, to, total }) {
  if (totalPages <= 1) return total ? <p className="mt-4 text-center text-xs text-slate-500">{total} data</p> : null
  return (
    <div className="mt-4 flex flex-col items-center justify-between gap-3 sm:flex-row">
      <p className="text-xs text-slate-500">Menampilkan {from}–{to} dari {total}</p>
      <div className="flex items-center gap-2">
        <Button size="sm" variant="secondary" icon={HiOutlineChevronLeft} disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Sebelumnya" />
        <span className="min-w-[5rem] text-center text-sm font-medium text-slate-700">{page} / {totalPages}</span>
        <Button size="sm" variant="secondary" icon={HiOutlineChevronRight} disabled={page >= totalPages} onClick={() => onPage(page + 1)} aria-label="Berikutnya" />
      </div>
    </div>
  )
}
