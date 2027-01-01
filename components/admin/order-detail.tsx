"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowLeft, MessageCircle, Phone, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { orderDivisor, orderRateLabel, orderUnit } from "@/lib/product-units"
import { DELIVERY_MODE_INFO, parseDeliveryMode, zoneFromPincode, type DeliveryMode } from "@/lib/delivery-zones"
import {
  ORDER_STATUSES,
  ageLabel,
  inr,
  nextStep,
  placedLabel,
  statusChip,
  statusLabel,
  telLink,
  whatsappLink,
} from "@/lib/order-display"

export type OrderItem = {
  pricing_unit?: string
  product_name: string
  quantity: number
  price_per_unit: number
  is_bulk: boolean
}

export type OrderDetailData = {
  id: string
  order_number: string
  items: OrderItem[]
  order_items?: OrderItem[]
  subtotal: number
  discount: number
  total: number
  status: string
  payment_status: string
  delivery_address?: string | null
  delivery_city?: string | null
  delivery_pincode?: string | null
  delivery_phone?: string | null
  delivery_mode?: string | null
  created_at: string
  updated_at?: string | null
  razorpay_payment_id?: string | null
  customer: {
    full_name: string | null
    email: string | null
    phone: string | null
    address: string | null
    city?: string | null
    business_name?: string | null
    gst_number?: string | null
  } | null
}

function Panel({ title, action, children }: { title?: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-[var(--adm-line)] bg-white px-3 py-2.5">
      {(title || action) && (
        <div className="mb-1 flex items-center justify-between gap-2">
          {title && <h2 className="adm-title">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1">
      <span className="shrink-0 text-[12px] text-[var(--adm-ink-2)]">{label}</span>
      <span className="min-w-0 break-words text-right text-[13px]">{children}</span>
    </div>
  )
}

function itemUnitLabel(item: OrderItem) {
  if (item.pricing_unit) return orderUnit(item)
  return /calcutta/i.test(item.product_name) ? "bharti" : "leaves"
}

function itemDivisorFor(item: OrderItem) {
  if (item.pricing_unit) return orderDivisor(item)
  return /calcutta/i.test(item.product_name) ? 1 : 100
}

function itemRateLabel(item: OrderItem) {
  if (item.pricing_unit) return orderRateLabel(item)
  return /calcutta/i.test(item.product_name) ? "bharti" : "100 leaves"
}

function lineAmount(item: OrderItem) {
  return (item.quantity * item.price_per_unit) / itemDivisorFor(item)
}

function deliveryMode(order: OrderDetailData): { mode: DeliveryMode; source: "order" | "pincode" } | null {
  const stored = parseDeliveryMode(order.delivery_mode)
  if (stored) return { mode: stored, source: "order" }
  const pincode = (order.delivery_pincode ?? "").replace(/\D/g, "")
  if (pincode.length === 6) return { mode: zoneFromPincode(pincode), source: "pincode" }
  return null
}

export function OrderDetail({ order, onChanged }: { order: OrderDetailData; onChanged: () => void }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const items = order.order_items ?? order.items ?? []
  const phone = order.delivery_phone || order.customer?.phone || null
  const step = nextStep(order.status)
  const mode = deliveryMode(order)
  const address = order.delivery_address || order.customer?.address || null
  const paid = order.payment_status === "paid"

  async function setStatus(status: string) {
    setBusy(true)
    try {
      const res = await fetch("/api/admin/orders", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: order.id, status }),
      })
      if (!res.ok) throw new Error("Failed to update")
      toast.success(`Order is now ${statusLabel(status).toLowerCase()}`)
      onChanged()
    } catch {
      toast.error("Could not update the order")
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    setBusy(true)
    try {
      const res = await fetch("/api/admin/orders", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: [order.id] }),
      })
      if (!res.ok) throw new Error("Failed to delete")
      toast.success("Order deleted")
      router.push("/admin/orders")
    } catch {
      toast.error("Could not delete the order")
      setBusy(false)
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex items-start gap-2">
        <Link
          href="/admin/orders"
          aria-label="Back to orders"
          className="mt-0.5 rounded-md p-1 text-[var(--adm-ink-2)] transition-colors active:bg-[#eef1ec]"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-[15px] font-semibold">{order.order_number}</span>
            <span className={statusChip(order.status)}>{statusLabel(order.status)}</span>
          </div>
          <div className="mt-0.5 flex items-center justify-between gap-2">
            <span className="truncate text-[11px] text-[var(--adm-ink-2)]">
              {placedLabel(order.created_at)} · {ageLabel(order.created_at)} ago
            </span>
            <span className={paid ? "adm-chip adm-chip-done" : "adm-chip adm-chip-new"}>
              {paid ? "Paid" : order.payment_status === "failed" ? "Payment failed" : "Unpaid"}
            </span>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2">
        {step && (
          <Button size="sm" className="flex-1" onClick={() => setStatus(step.status)} disabled={busy}>
            {step.label}
          </Button>
        )}
        {telLink(phone) && (
          <Button asChild size="sm" variant="outline">
            <a href={telLink(phone)!} aria-label="Call customer">
              <Phone className="h-4 w-4" />
            </a>
          </Button>
        )}
        {whatsappLink(phone, `Hello ${order.customer?.full_name ?? ""}, about order ${order.order_number}`) && (
          <Button asChild size="sm" variant="outline">
            <a href={whatsappLink(phone)!} target="_blank" rel="noreferrer" aria-label="WhatsApp customer">
              <MessageCircle className="h-4 w-4" />
            </a>
          </Button>
        )}
        <Select value={order.status} onValueChange={setStatus} disabled={busy}>
          <SelectTrigger className="h-9 w-[132px] shrink-0">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {ORDER_STATUSES.map((status) => (
              <SelectItem key={status} value={status}>
                {statusLabel(status)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <div className="space-y-3">
          <Panel title={`Items (${items.length})`}>
            {items.length === 0 ? (
              <p className="py-1 text-[13px] text-[var(--adm-ink-2)]">No line items recorded on this order.</p>
            ) : (
              <div className="divide-y divide-[var(--adm-line)]">
                {items.map((item, index) => (
                  <div key={index} className="flex items-baseline justify-between gap-3 py-1.5">
                    <div className="min-w-0">
                      <p className="break-words text-[13px] font-medium">{item.product_name}</p>
                      <p className="text-[11px] tabular-nums text-[var(--adm-ink-2)]">
                        {item.quantity.toLocaleString("en-IN")} {itemUnitLabel(item)} · {inr(item.price_per_unit)} per{" "}
                        {itemRateLabel(item)}
                      </p>
                    </div>
                    <span className="shrink-0 text-[13px] font-semibold tabular-nums">{inr(lineAmount(item))}</span>
                  </div>
                ))}
              </div>
            )}
            <div className="mt-2 space-y-0.5 border-t border-[var(--adm-line)] pt-2">
              <div className="flex justify-between text-[12px]">
                <span className="text-[var(--adm-ink-2)]">Subtotal</span>
                <span className="tabular-nums">{inr(order.subtotal)}</span>
              </div>
              {order.discount > 0 && (
                <div className="flex justify-between text-[12px]">
                  <span className="text-[var(--adm-ink-2)]">Discount</span>
                  <span className="tabular-nums">-{inr(order.discount)}</span>
                </div>
              )}
              <div className="flex justify-between pt-0.5 text-[15px] font-semibold">
                <span>Total</span>
                <span className="tabular-nums">{inr(order.total)}</span>
              </div>
            </div>
          </Panel>

          <Panel title="Customer">
            <div className="divide-y divide-[var(--adm-line)]">
              <Field label="Name">{order.customer?.full_name || "Guest checkout"}</Field>
              {phone && <Field label="Phone">{phone}</Field>}
              {order.customer?.email && (
                <Field label="Email">
                  <a className="break-all text-[var(--adm-green)]" href={`mailto:${order.customer.email}`}>
                    {order.customer.email}
                  </a>
                </Field>
              )}
              {order.customer?.business_name && <Field label="Business">{order.customer.business_name}</Field>}
              {order.customer?.gst_number && <Field label="GST">{order.customer.gst_number}</Field>}
              {order.razorpay_payment_id && (
                <Field label="Payment id">
                  <span className="font-mono text-[11px] break-all">{order.razorpay_payment_id}</span>
                </Field>
              )}
            </div>
          </Panel>
        </div>

        <div className="space-y-3">
          <Panel title="Deliver to">
            {address || order.delivery_city || order.delivery_pincode ? (
              <div className="divide-y divide-[var(--adm-line)]">
                {address && <p className="py-1 text-[13px] leading-snug break-words">{address}</p>}
                {order.delivery_city && <Field label="City">{order.delivery_city}</Field>}
                {order.delivery_pincode && <Field label="Pincode">{order.delivery_pincode}</Field>}
                {mode && (
                  <Field label="Mode">
                    {DELIVERY_MODE_INFO[mode.mode].label}, {DELIVERY_MODE_INFO[mode.mode].time}
                    {mode.source === "pincode" && <span className="ml-1 text-[10px] text-[var(--adm-ink-2)]">from pincode</span>}
                  </Field>
                )}
              </div>
            ) : (
              <p className="py-1 text-[13px] text-[var(--adm-ink-2)]">No delivery address on this order or on the customer profile.</p>
            )}
          </Panel>

          <Panel>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-[var(--adm-ink-2)]">
                {order.updated_at ? `Updated ${placedLabel(order.updated_at)}` : `Placed ${placedLabel(order.created_at)}`}
              </span>
              <Button
                variant="ghost"
                size="sm"
                className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                onClick={() => setConfirmDelete(true)}
                disabled={busy}
              >
                <Trash2 className="mr-1 h-3.5 w-3.5" /> Delete
              </Button>
            </div>
          </Panel>
        </div>
      </div>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this order?</AlertDialogTitle>
            <AlertDialogDescription>
              {order.order_number} will be removed from the admin and from the customer&apos;s order history. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={remove}
              disabled={busy}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {busy ? "Deleting..." : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
