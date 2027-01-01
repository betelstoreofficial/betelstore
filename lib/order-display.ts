/** Display helpers shared by the admin order list and order page. */

export const ORDER_STATUSES = ["pending", "processing", "shipped", "delivered", "cancelled"] as const

const STATUS_META: Record<string, { label: string; chip: string }> = {
  pending: { label: "New", chip: "adm-chip adm-chip-new" },
  processing: { label: "Packing", chip: "adm-chip adm-chip-packing" },
  shipped: { label: "Shipped", chip: "adm-chip adm-chip-packing" },
  delivered: { label: "Done", chip: "adm-chip adm-chip-done" },
  cancelled: { label: "Cancelled", chip: "adm-chip adm-chip-cancelled" },
}

export function statusLabel(status: string) {
  return STATUS_META[status]?.label ?? status
}

export function statusChip(status: string) {
  return STATUS_META[status]?.chip ?? "adm-chip adm-chip-cancelled"
}

/** The one step forward this order can take, or null at the end of the line. */
export function nextStep(status: string): { status: string; label: string } | null {
  switch (status) {
    case "pending":
      return { status: "processing", label: "Mark packed" }
    case "processing":
      return { status: "shipped", label: "Mark shipped" }
    case "shipped":
      return { status: "delivered", label: "Mark delivered" }
    default:
      return null
  }
}

export const inr = (value?: number | null) => `\u20B9${(value ?? 0).toLocaleString("en-IN")}`

export function ageLabel(iso: string) {
  const hours = Math.floor((Date.now() - new Date(iso).getTime()) / 3_600_000)
  if (hours < 1) return "just now"
  if (hours < 24) return `${hours}h`
  return `${Math.floor(hours / 24)}d`
}

export function placedLabel(iso: string) {
  return new Date(iso).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  })
}

export function telLink(phone?: string | null) {
  const digits = (phone ?? "").replace(/\D/g, "")
  return digits ? `tel:+${digits.length === 10 ? "91" + digits : digits}` : null
}

export function whatsappLink(phone?: string | null, text?: string) {
  const digits = (phone ?? "").replace(/\D/g, "")
  if (!digits) return null
  const full = digits.length === 10 ? "91" + digits : digits
  return `https://wa.me/${full}${text ? `?text=${encodeURIComponent(text)}` : ""}`
}

/** Day and month, for compact admin rows. */
export function shortDate(iso?: string | null) {
  if (!iso) return "-"
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" })
}
