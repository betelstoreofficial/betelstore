import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { rateLimit } from "@/lib/rate-limit"
import { sendExportEnquiry } from "@/lib/export-enquiry-email"
import { createAdminClient } from "@/lib/supabase/admin"

const enquirySchema = z.object({
  name: z.string().trim().min(2).max(100),
  business: z.string().trim().max(120).optional().or(z.literal("")),
  destination: z.string().trim().min(2).max(120),
  contact: z.string().trim().min(6).max(40),
  email: z.string().trim().email().max(120).optional().or(z.literal("")),
  variety: z.string().trim().max(80).optional().or(z.literal("")),
  quantity: z.string().trim().max(40).optional().or(z.literal("")),
  unit: z.string().trim().max(60).optional().or(z.literal("")),
  frequency: z.string().trim().max(40).optional().or(z.literal("")),
  neededBy: z.string().trim().max(40).optional().or(z.literal("")),
  airport: z.string().trim().max(120).optional().or(z.literal("")),
  notes: z.string().trim().max(1000).optional().or(z.literal("")),
})

export async function POST(request: NextRequest) {
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown"
  const limit = rateLimit(`export-enquiry:${ip}`, {
    maxRequests: 5,
    windowSeconds: 600,
  })
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many enquiries. Please try again later or use WhatsApp." },
      { status: 429 }
    )
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 })
  }

  const parsed = enquirySchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Please check the form fields and try again." },
      { status: 400 }
    )
  }

  // Save the enquiry so the admin panel tracks it. This must never block the
  // email: a failed insert is logged and the email still goes out.
  let saved = false
  try {
    const supabase = createAdminClient()
    const { error } = await supabase.from("export_enquiries").insert({
      name: parsed.data.name,
      business: parsed.data.business || null,
      destination: parsed.data.destination,
      contact: parsed.data.contact,
      email: parsed.data.email || null,
      variety: parsed.data.variety || null,
      quantity: parsed.data.quantity || null,
      unit: parsed.data.unit || null,
      frequency: parsed.data.frequency || null,
      needed_by: parsed.data.neededBy || null,
      airport: parsed.data.airport || null,
      notes: parsed.data.notes || null,
    })
    if (error) {
      console.error("Export enquiry save failed:", error)
    } else {
      saved = true
    }
  } catch (err) {
    console.error("Export enquiry save failed:", err)
  }

  try {
    await sendExportEnquiry(parsed.data)
  } catch (err) {
    console.error("Export enquiry email failed:", err)
    // If the enquiry is already saved, the lead is not lost; don't make the
    // visitor retry and create a duplicate.
    if (!saved) {
      return NextResponse.json(
        { error: "Could not send your enquiry. Please WhatsApp or call us instead." },
        { status: 500 }
      )
    }
  }

  return NextResponse.json({ ok: true })
}
