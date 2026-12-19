import { NextResponse } from "next/server"
import { handleMockRequest } from "../../../lib/mockDb"

export const dynamic = "force-dynamic"

async function dispatch(req, context) {
  const params = await context.params
  const slug = Array.isArray(params?.slug) ? params.slug.join("/") : ""
  const url = new URL(req.url)
  const query = Object.fromEntries(url.searchParams.entries())
  const authHeader = req.headers.get("authorization") || ""
  const hostKey = req.headers.get("x-host-key") || ""

  let body = null
  let formData = null
  if (req.method !== "GET" && req.method !== "HEAD") {
    const ct = req.headers.get("content-type") || ""
    if (ct.includes("multipart/form-data")) {
      formData = await req.formData().catch(() => null)
    } else if (ct.includes("application/json")) {
      body = await req.json().catch(() => null)
    } else {
      const text = await req.text().catch(() => "")
      try {
        body = text ? JSON.parse(text) : null
      } catch {
        body = null
      }
    }
  }

  const res = await handleMockRequest(req.method, slug, { query, body, formData, authHeader, hostKey })
  if (res.raw !== undefined) {
    return new NextResponse(res.raw, {
      status: res.status,
      headers: {
        "Content-Type": res.contentType || "application/octet-stream",
        ...(res.filename ? { "Content-Disposition": `attachment; filename="${res.filename}"` } : {}),
      },
    })
  }
  return NextResponse.json(res.data, { status: res.status })
}

export async function GET(req, context) {
  return dispatch(req, context)
}

export async function POST(req, context) {
  return dispatch(req, context)
}

export async function PUT(req, context) {
  return dispatch(req, context)
}

export async function DELETE(req, context) {
  return dispatch(req, context)
}
