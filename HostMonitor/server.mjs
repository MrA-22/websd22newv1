import crypto from "node:crypto"
import fs from "node:fs"
import http from "node:http"
import path from "node:path"
import { fileURLToPath } from "node:url"

const __dirname = path.dirname(fileURLToPath(import.meta.url))

// Baca .env lokal bila ada (tanpa ketergantungan paket eksternal)
const envFile = path.join(__dirname, ".env")
if (fs.existsSync(envFile)) {
  const lines = fs.readFileSync(envFile, "utf8").split(/\r?\n/)
  for (const line of lines) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith("#")) continue
    const eq = trimmed.indexOf("=")
    if (eq <= 0) continue
    const key = trimmed.slice(0, eq).trim()
    let val = trimmed.slice(eq + 1).trim()
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1)
    }
    if (!process.env[key]) process.env[key] = val
  }
}

const PORT = Number(process.env.PORT || 4100)
const HOST_USER = (process.env.HOST_ADMIN_USER || "developer").trim()
const HOST_PASS = process.env.HOST_ADMIN_PASSWORD || ""
const USING_DEFAULT_PASS = !HOST_PASS
const EFFECTIVE_PASS = HOST_PASS || "dev12345"
const SESSION_SECRET = process.env.HOST_SESSION_SECRET || crypto.createHash("sha256").update(EFFECTIVE_PASS + ":host-monitor").digest("hex")
const DATA_FILE = path.resolve(__dirname, process.env.DATA_FILE || "./data/tenants.json")
const PUBLIC_DIR = path.join(__dirname, "public")
const COOKIE_NAME = "hm_session"

function ensureDataDir() {
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true })
}

function createInitialData() {
  return {
    tenants: [
      {
        id: "demo-lokal",
        nama: "SMA Negeri R1 (Preview Lokal)",
        domainWeb: "http://127.0.0.1:3000",
        apiUrl: "http://127.0.0.1:3000/api",
        hostKey: "dev-host-key-sd22",
        paket: "Tahunan",
        hargaTahunan: 3500000,
        picNama: "Arif Rasyid",
        picWa: "081344195326",
        catatan: "Contoh sekolah terhubung ke server preview lokal (ubah ke URL API produksi untuk memantau sekolah live)",
        dibuat: new Date().toISOString(),
        lastSyncAt: null,
        online: null,
        lastError: "",
        snapshot: null,
        pembayaran: [
          {
            id: "pay-init-1",
            tanggal: new Date().toISOString().slice(0, 10),
            nominal: 3500000,
            metode: "Transfer Bank",
            paket: "Tahunan",
            durasi: "12 bulan",
            catatan: "Aktivasi awal tahun pertama",
          },
        ],
      },
    ],
  }
}

function readStore() {
  ensureDataDir()
  if (!fs.existsSync(DATA_FILE)) {
    const init = createInitialData()
    writeStore(init)
    return init
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(DATA_FILE, "utf8"))
    if (!Array.isArray(parsed?.tenants)) return createInitialData()
    return parsed
  } catch {
    return createInitialData()
  }
}

function writeStore(data) {
  ensureDataDir()
  const tmp = `${DATA_FILE}.tmp`
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), "utf8")
  fs.renameSync(tmp, DATA_FILE)
}

function safeEqual(a, b) {
  const ba = Buffer.from(String(a || ""))
  const bb = Buffer.from(String(b || ""))
  if (ba.length !== bb.length) return false
  return crypto.timingSafeEqual(ba, bb)
}

function signSession(username) {
  const payload = Buffer.from(
    JSON.stringify({ u: username, exp: Date.now() + 12 * 3600 * 1000 })
  ).toString("base64url")
  const sig = crypto.createHmac("sha256", SESSION_SECRET).update(payload).digest("base64url")
  return `${payload}.${sig}`
}

function verifySession(req) {
  const rawCookie = req.headers.cookie || ""
  const pairs = rawCookie.split(";").map((s) => s.trim())
  const found = pairs.find((p) => p.startsWith(`${COOKIE_NAME}=`))
  if (!found) return null
  const token = decodeURIComponent(found.slice(COOKIE_NAME.length + 1))
  const [payload, sig] = token.split(".")
  if (!payload || !sig) return null
  const expected = crypto.createHmac("sha256", SESSION_SECRET).update(payload).digest("base64url")
  if (!safeEqual(sig, expected)) return null
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"))
    if (!parsed?.u || !parsed?.exp || parsed.exp < Date.now()) return null
    return parsed
  } catch {
    return null
  }
}

function sendJSON(res, status, data, headers = {}) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    ...headers,
  })
  res.end(JSON.stringify(data))
}

async function readBody(req) {
  const chunks = []
  let total = 0
  for await (const chunk of req) {
    total += chunk.length
    if (total > 1 << 20) throw new Error("Payload terlalu besar")
    chunks.push(chunk)
  }
  const text = Buffer.concat(chunks).toString("utf8").trim()
  return text ? JSON.parse(text) : {}
}

function maskKey(k) {
  if (!k) return ""
  if (k.length <= 6) return "••••••"
  return `${k.slice(0, 4)}••••${k.slice(-3)}`
}

async function remoteCall(apiUrl, hostKey, endpoint, { method = "GET", body } = {}) {
  const base = String(apiUrl || "").replace(/\/+$/, "")
  if (!base) throw new Error("URL API sekolah kosong")
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 12000)
  try {
    const res = await fetch(`${base}${endpoint}`, {
      method,
      headers: {
        Accept: "application/json",
        "X-Host-Key": hostKey || "",
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: ctrl.signal,
    })
    const json = await res.json().catch(() => null)
    if (!res.ok) {
      throw new Error(json?.message || `HTTP ${res.status} dari server sekolah`)
    }
    return json
  } catch (err) {
    if (err.name === "AbortError") throw new Error("Timeout menghubungi server sekolah")
    throw err
  } finally {
    clearTimeout(timer)
  }
}

async function syncOneTenant(tenant) {
  try {
    const res = await remoteCall(tenant.apiUrl, tenant.hostKey, "/host/ringkasan")
    tenant.online = true
    tenant.lastError = ""
    tenant.lastSyncAt = new Date().toISOString()
    tenant.snapshot = res
    if (res?.langganan?.paket) tenant.paket = res.langganan.paket
    return { ok: true }
  } catch (err) {
    tenant.online = false
    tenant.lastSyncAt = new Date().toISOString()
    tenant.lastError = err?.message || "Gagal terhubung"
    return { ok: false, error: tenant.lastError }
  }
}

function summarize(tenants) {
  const summary = {
    total: tenants.length,
    aktif: 0,
    segeraBerakhir: 0,
    masaTenggang: 0,
    terkunci: 0,
    offline: 0,
    pendapatanTahunan: 0,
  }
  for (const t of tenants) {
    if (t.online === false) summary.offline++
    const st = t.snapshot?.langganan?.status_efektif
    if (st === "aktif") summary.aktif++
    else if (st === "segera_berakhir") summary.segeraBerakhir++
    else if (st === "masa_tenggang") summary.masaTenggang++
    else if (st === "terkunci") summary.terkunci++
    if (st !== "terkunci") {
      summary.pendapatanTahunan += Number(t.hargaTahunan || 0)
    }
  }
  return summary
}

function publicTenant(t) {
  return {
    ...t,
    hostKeyMasked: maskKey(t.hostKey),
    hasHostKey: Boolean(t.hostKey),
    hostKey: undefined,
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`)
  const pathname = url.pathname
  const method = req.method || "GET"

  // Static frontend
  if (!pathname.startsWith("/api/")) {
    const filePath = pathname === "/" ? path.join(PUBLIC_DIR, "index.html") : path.join(PUBLIC_DIR, path.normalize(pathname).replace(/^(\.\.[/\\])+/, ""))
    if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
      const ext = path.extname(filePath).toLowerCase()
      const ct = ext === ".html" ? "text/html; charset=utf-8" : ext === ".js" ? "application/javascript" : "text/plain"
      res.writeHead(200, { "Content-Type": ct, "Cache-Control": "no-store" })
      fs.createReadStream(filePath).pipe(res)
      return
    }
    res.writeHead(404, { "Content-Type": "text/plain" })
    res.end("Not found")
    return
  }

  // Auth routes
  if (method === "GET" && pathname === "/api/auth/me") {
    const s = verifySession(req)
    if (!s) return sendJSON(res, 401, { authenticated: false, usingDefaultPassword: USING_DEFAULT_PASS })
    return sendJSON(res, 200, { authenticated: true, user: s.u, usingDefaultPassword: USING_DEFAULT_PASS })
  }

  if (method === "POST" && pathname === "/api/auth/login") {
    try {
      const body = await readBody(req)
      const u = String(body?.username || "").trim()
      const p = String(body?.password || "")
      if (!safeEqual(u, HOST_USER) || !safeEqual(p, EFFECTIVE_PASS)) {
        return sendJSON(res, 401, { message: "Username atau sandi developer salah." })
      }
      const token = signSession(u)
      return sendJSON(
        res,
        200,
        { status: "success", user: u, usingDefaultPassword: USING_DEFAULT_PASS },
        { "Set-Cookie": `${COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=43200` }
      )
    } catch (err) {
      return sendJSON(res, 400, { message: err.message })
    }
  }

  if (method === "POST" && pathname === "/api/auth/logout") {
    return sendJSON(
      res,
      200,
      { status: "success" },
      { "Set-Cookie": `${COOKIE_NAME}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0` }
    )
  }

  // Protected API routes
  const session = verifySession(req)
  if (!session) {
    return sendJSON(res, 401, { message: "Silakan login sebagai Host / Developer terlebih dahulu." })
  }

  if (method === "GET" && pathname === "/api/tenants") {
    const store = readStore()
    return sendJSON(res, 200, {
      tenants: store.tenants.map(publicTenant),
      summary: summarize(store.tenants),
    })
  }

  if (method === "POST" && pathname === "/api/tenants") {
    try {
      const body = await readBody(req)
      const nama = String(body?.nama || "").trim()
      const apiUrl = String(body?.apiUrl || "").trim().replace(/\/+$/, "")
      const hostKey = String(body?.hostKey || "").trim()
      if (!nama || !apiUrl || !hostKey) {
        return sendJSON(res, 422, { message: "Nama sekolah, URL API, dan Host Key wajib diisi." })
      }
      const store = readStore()
      const item = {
        id: `sch-${crypto.randomBytes(4).toString("hex")}`,
        nama,
        domainWeb: String(body?.domainWeb || "").trim(),
        apiUrl,
        hostKey,
        paket: String(body?.paket || "Tahunan").trim() || "Tahunan",
        hargaTahunan: Math.max(0, Number(body?.hargaTahunan || 0)),
        picNama: String(body?.picNama || "").trim(),
        picWa: String(body?.picWa || "").trim(),
        catatan: String(body?.catatan || "").trim(),
        dibuat: new Date().toISOString(),
        lastSyncAt: null,
        online: null,
        lastError: "",
        snapshot: null,
        pembayaran: [],
      }
      await syncOneTenant(item)
      store.tenants.unshift(item)
      writeStore(store)
      return sendJSON(res, 201, { message: "Sekolah ditambahkan ke pemantauan", tenant: publicTenant(item) })
    } catch (err) {
      return sendJSON(res, 400, { message: err.message })
    }
  }

  if (method === "POST" && pathname === "/api/tenants/sync-all") {
    const store = readStore()
    await Promise.allSettled(store.tenants.map((t) => syncOneTenant(t)))
    writeStore(store)
    return sendJSON(res, 200, {
      message: "Sinkronisasi semua sekolah selesai",
      tenants: store.tenants.map(publicTenant),
      summary: summarize(store.tenants),
    })
  }

  const mSync = pathname.match(/^\/api\/tenants\/([^/]+)\/sync$/)
  if (method === "POST" && mSync) {
    const store = readStore()
    const t = store.tenants.find((x) => x.id === mSync[1])
    if (!t) return sendJSON(res, 404, { message: "Sekolah tidak ditemukan" })
    const result = await syncOneTenant(t)
    writeStore(store)
    return sendJSON(res, result.ok ? 200 : 502, {
      message: result.ok ? "Berhasil sinkronisasi data sekolah" : result.error,
      tenant: publicTenant(t),
    })
  }

  const mPerpanjang = pathname.match(/^\/api\/tenants\/([^/]+)\/perpanjang$/)
  if (method === "POST" && mPerpanjang) {
    try {
      const body = await readBody(req)
      const store = readStore()
      const t = store.tenants.find((x) => x.id === mPerpanjang[1])
      if (!t) return sendJSON(res, 404, { message: "Sekolah tidak ditemukan" })

      const remoteRes = await remoteCall(t.apiUrl, t.hostKey, "/host/langganan/perpanjang", {
        method: "POST",
        body: {
          bulan: body?.bulan ? Number(body.bulan) : 12,
          hari: body?.hari ? Number(body.hari) : 0,
          tanggal_berakhir: body?.tanggal_berakhir || "",
          paket: body?.paket || t.paket,
          catatan: body?.catatan || "",
          oleh: session.u,
        },
      })

      if (Number(body?.nominal || 0) > 0 || body?.catatPembayaran) {
        t.pembayaran = t.pembayaran || []
        t.pembayaran.unshift({
          id: `pay-${crypto.randomBytes(4).toString("hex")}`,
          tanggal: new Date().toISOString().slice(0, 10),
          nominal: Math.max(0, Number(body?.nominal || t.hargaTahunan || 0)),
          metode: String(body?.metode || "Transfer Bank").trim(),
          paket: body?.paket || t.paket,
          durasi: body?.tanggal_berakhir ? `s.d ${body.tanggal_berakhir}` : `${body?.bulan || 12} bulan`,
          catatan: String(body?.catatan || "").trim(),
        })
      }

      await syncOneTenant(t)
      writeStore(store)
      return sendJSON(res, 200, { message: remoteRes?.message || "Langganan diperpanjang", tenant: publicTenant(t) })
    } catch (err) {
      return sendJSON(res, 502, { message: err.message })
    }
  }

  const mLangganan = pathname.match(/^\/api\/tenants\/([^/]+)\/langganan$/)
  if (method === "PUT" && mLangganan) {
    try {
      const body = await readBody(req)
      const store = readStore()
      const t = store.tenants.find((x) => x.id === mLangganan[1])
      if (!t) return sendJSON(res, 404, { message: "Sekolah tidak ditemukan" })

      const remoteRes = await remoteCall(t.apiUrl, t.hostKey, "/host/langganan", {
        method: "PUT",
        body: { ...body, oleh: session.u },
      })
      await syncOneTenant(t)
      writeStore(store)
      return sendJSON(res, 200, { message: remoteRes?.message || "Pengaturan langganan diperbarui", tenant: publicTenant(t) })
    } catch (err) {
      return sendJSON(res, 502, { message: err.message })
    }
  }

  const mTenant = pathname.match(/^\/api\/tenants\/([^/]+)$/)
  if (mTenant) {
    const store = readStore()
    const idx = store.tenants.findIndex((x) => x.id === mTenant[1])
    if (idx < 0) return sendJSON(res, 404, { message: "Sekolah tidak ditemukan" })

    if (method === "PUT") {
      try {
        const body = await readBody(req)
        const cur = store.tenants[idx]
        store.tenants[idx] = {
          ...cur,
          nama: body?.nama != null ? String(body.nama).trim() : cur.nama,
          domainWeb: body?.domainWeb != null ? String(body.domainWeb).trim() : cur.domainWeb,
          apiUrl: body?.apiUrl != null ? String(body.apiUrl).trim().replace(/\/+$/, "") : cur.apiUrl,
          hostKey: body?.hostKey ? String(body.hostKey).trim() : cur.hostKey,
          paket: body?.paket != null ? String(body.paket).trim() : cur.paket,
          hargaTahunan: body?.hargaTahunan != null ? Math.max(0, Number(body.hargaTahunan)) : cur.hargaTahunan,
          picNama: body?.picNama != null ? String(body.picNama).trim() : cur.picNama,
          picWa: body?.picWa != null ? String(body.picWa).trim() : cur.picWa,
          catatan: body?.catatan != null ? String(body.catatan).trim() : cur.catatan,
        }
        writeStore(store)
        return sendJSON(res, 200, { message: "Data pemantauan diperbarui", tenant: publicTenant(store.tenants[idx]) })
      } catch (err) {
        return sendJSON(res, 400, { message: err.message })
      }
    }

    if (method === "DELETE") {
      store.tenants.splice(idx, 1)
      writeStore(store)
      return sendJSON(res, 200, { message: "Sekolah dihapus dari daftar pemantauan" })
    }
  }

  if (method === "GET" && pathname === "/api/export/csv") {
    const store = readStore()
    const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`
    const rows = [
      ["Nama Sekolah", "Domain Web", "API URL", "Paket", "Harga Tahunan", "Kode Lisensi", "Tanggal Berakhir", "Sisa Hari", "Status", "Siswa", "Guru", "PIC", "WhatsApp PIC"].map(esc).join(","),
      ...store.tenants.map((t) => {
        const l = t.snapshot?.langganan || {}
        const st = t.snapshot?.statistik || {}
        return [
          t.nama,
          t.domainWeb,
          t.apiUrl,
          l.paket || t.paket,
          t.hargaTahunan || 0,
          l.kode_lisensi || "-",
          l.tanggal_berakhir || "-",
          l.sisa_hari ?? "-",
          l.status_efektif || (t.online === false ? "offline" : "belum_sinkron"),
          st.siswa ?? "-",
          st.guru ?? "-",
          t.picNama || "-",
          t.picWa || "-",
        ]
          .map(esc)
          .join(",")
      }),
    ]
    res.writeHead(200, {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="laporan-langganan-sekolah-${new Date().toISOString().slice(0, 10)}.csv"`,
    })
    res.end("\uFEFF" + rows.join("\n"))
    return
  }

  return sendJSON(res, 404, { message: "Endpoint tidak ditemukan" })
})

server.listen(PORT, () => {
  console.log(`HostMonitor berjalan di http://localhost:${PORT}`)
})
