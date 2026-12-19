"use client"

import { useState } from "react"
import { FaClock, FaEnvelope, FaFacebookF, FaInstagram, FaMapMarkerAlt, FaPhone, FaTiktok, FaWhatsapp, FaYoutube } from "react-icons/fa"
import { getIdentitas } from "../lib/api"
import { useQuery } from "../lib/hooks"
import { waLink } from "../lib/format"
import { Button, Card, Input, Textarea, useToast } from "../components/ui"

function safeHttpUrl(val) {
  const s = String(val || "").trim()
  if (!s) return ""
  try {
    const u = new URL(s)
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : ""
  } catch {
    return ""
  }
}

// Konfigurasi EmailJS (kunci publik). Bisa diganti lewat .env — lihat .env.example
const EMAIL = {
  service: process.env.NEXT_PUBLIC_EMAILJS_SERVICE || "service_mr4",
  template: process.env.NEXT_PUBLIC_EMAILJS_TEMPLATE || "template_diwbyo2",
  key: process.env.NEXT_PUBLIC_EMAILJS_PUBLIC_KEY || "XY0qy8JKTPjFN75-e",
}

export default function ContactHome() {
  const toast = useToast()
  const { data } = useQuery("/identitas", getIdentitas, { persist: true })
  const [form, setForm] = useState({ name: "", email: "", message: "" })
  const [errors, setErrors] = useState({})
  const [sending, setSending] = useState(false)

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  const submit = async (e) => {
    e.preventDefault()
    const next = {}
    if (!form.name.trim()) next.name = "Nama wajib diisi"
    if (!/^\S+@\S+\.\S+$/.test(form.email)) next.email = "Email tidak valid"
    if (form.message.trim().length < 5) next.message = "Pesan terlalu pendek"
    setErrors(next)
    if (Object.keys(next).length) return

    setSending(true)
    try {
      const { default: emailjs } = await import("@emailjs/browser") // dimuat hanya saat dikirim
      await emailjs.send(EMAIL.service, EMAIL.template, form, EMAIL.key)
      toast.success("Pesan terkirim. Terima kasih!")
      setForm({ name: "", email: "", message: "" })
    } catch {
      toast.error("Pesan gagal dikirim. Coba lagi nanti.")
    } finally {
      setSending(false)
    }
  }

  const wa = waLink(data?.noponsel)
  const info = [
    { icon: FaMapMarkerAlt, label: "Alamat", value: data?.alamat_sekolah },
    { icon: FaClock, label: "Jam Operasional", value: data?.jam_operasional },
    { icon: FaEnvelope, label: "Email", value: data?.email, href: data?.email && `mailto:${data.email}` },
    { icon: FaPhone, label: "Telepon", value: data?.noponsel, href: data?.noponsel && `tel:${data.noponsel}` },
  ]
  const sosmed = [
    { label: "Instagram", href: safeHttpUrl(data?.instagram), icon: FaInstagram, tone: "hover:bg-pink-50 hover:text-pink-600" },
    { label: "YouTube", href: safeHttpUrl(data?.youtube), icon: FaYoutube, tone: "hover:bg-red-50 hover:text-red-600" },
    { label: "Facebook", href: safeHttpUrl(data?.facebook), icon: FaFacebookF, tone: "hover:bg-blue-50 hover:text-blue-600" },
    { label: "TikTok", href: safeHttpUrl(data?.tiktok), icon: FaTiktok, tone: "hover:bg-slate-200 hover:text-slate-900" },
  ].filter((s) => s.href)

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <h1 className="gradient-text text-3xl font-extrabold">Hubungi Kami</h1>
      <p className="mb-8 mt-1 text-sm text-slate-500">Punya pertanyaan? Kirim pesan atau kunjungi sekolah kami.</p>

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="space-y-5 p-5 sm:p-6 lg:col-span-2">
          {info.filter((i) => i.value).map((i) => (
            <div key={i.label} className="flex gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600"><i.icon /></span>
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{i.label}</p>
                {i.href ? <a href={i.href} className="break-all text-sm text-slate-700 hover:text-blue-600">{i.value}</a> : <p className="text-sm text-slate-700">{i.value}</p>}
              </div>
            </div>
          ))}
          {sosmed.length > 0 && (
            <div className="border-t border-slate-100 pt-4">
              <p className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-slate-400">Media Sosial</p>
              <div className="flex flex-wrap gap-2">
                {sosmed.map((s) => (
                  <a
                    key={s.label}
                    href={s.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={s.label}
                    title={s.label}
                    className={`flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-600 transition ${s.tone}`}
                  >
                    <s.icon className="h-4 w-4" aria-hidden="true" />
                  </a>
                ))}
              </div>
            </div>
          )}
          {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className="btn btn-success w-full"><FaWhatsapp /> Chat WhatsApp</a>}
        </Card>

        <Card className="p-5 sm:p-6 lg:col-span-3">
          <form onSubmit={submit} className="space-y-4" noValidate>
            <Input label="Nama" value={form.name} onChange={set("name")} error={errors.name} autoComplete="name" />
            <Input label="Email" type="email" value={form.email} onChange={set("email")} error={errors.email} autoComplete="email" />
            <Textarea label="Pesan" rows={5} value={form.message} onChange={set("message")} error={errors.message} />
            <Button type="submit" loading={sending} className="w-full sm:w-auto">Kirim Pesan</Button>
          </form>
        </Card>
      </div>
    </div>
  )
}
