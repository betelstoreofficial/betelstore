"use client"

import { MessageCircle, Phone } from "lucide-react"
import { telLink, whatsappLink } from "@/lib/order-display"

/** Call and WhatsApp for a phone number, as two icon buttons that sit on a row. */
export function ContactActions({ phone, label }: { phone?: string | null; label?: string }) {
  const tel = telLink(phone)
  if (!tel) return null
  const wa = whatsappLink(phone, label ? `Hello ${label}, ` : undefined)

  return (
    <div className="flex shrink-0 items-center gap-1">
      <a
        href={tel}
        aria-label={label ? `Call ${label}` : "Call"}
        className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--adm-line)] text-[var(--adm-ink-2)]"
      >
        <Phone className="h-4 w-4" />
      </a>
      {wa && (
        <a
          href={wa}
          target="_blank"
          rel="noreferrer"
          aria-label={label ? `WhatsApp ${label}` : "WhatsApp"}
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--adm-line)] text-[var(--adm-ink-2)]"
        >
          <MessageCircle className="h-4 w-4" />
        </a>
      )}
    </div>
  )
}
