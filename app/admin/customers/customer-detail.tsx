"use client"

import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Clock, MapPin, Receipt, ShoppingBag, User } from "lucide-react"
import { inr, shortDate } from "@/lib/order-display"

export interface CustomerRow {
  id: string
  full_name: string | null
  business_name: string | null
  email: string | null
  phone: string | null
  gst_number: string | null
  address: string | null
  created_at: string | null
  orders_count: number
  total_spent: number
  last_order_at: string | null
  city: string | null
}

export interface CustomerOrder {
  id: string
  order_number: string
  total: number
  status: string
  payment_status: string
  created_at: string
  delivery_address?: string | null
  delivery_city?: string | null
  delivery_pincode?: string | null
}

function statusColor(status: string) {
  switch (status) {
    case "pending": return "bg-yellow-100 text-yellow-800"
    case "processing": return "bg-blue-100 text-blue-800"
    case "shipped": return "bg-purple-100 text-purple-800"
    case "delivered": return "bg-green-100 text-green-800"
    case "cancelled": return "bg-red-100 text-red-800"
    default: return "bg-gray-100 text-gray-800"
  }
}

function paymentColor(status: string) {
  switch (status) {
    case "paid": return "bg-green-100 text-green-800"
    case "pending": return "bg-yellow-100 text-yellow-800"
    case "failed": return "bg-red-100 text-red-800"
    default: return "bg-gray-100 text-gray-800"
  }
}

function GlassCard({
  icon: Icon,
  title,
  badge,
  children,
  className = "",
}: {
  icon: React.ComponentType<{ className?: string }>
  title: string
  badge?: React.ReactNode
  children: React.ReactNode
  className?: string
}) {
  return (
    <section
      className={`rounded-xl border border-white/70 bg-white/70 p-3.5 shadow-sm ring-1 ring-black/[0.04] backdrop-blur-md ${className}`}
    >
      <h4 className="mb-2 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        <Icon className="h-3.5 w-3.5" />
        {title}
        {badge}
      </h4>
      {children}
    </section>
  )
}

function FieldRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1">
      <dt className="shrink-0 text-[11px] uppercase tracking-wide text-muted-foreground">
        {label}
      </dt>
      <dd className="min-w-0 text-right text-sm break-words">{children}</dd>
    </div>
  )
}


/** One customer, opened from the People list. Loaded on demand. */
export default function CustomerDetail({
  selected,
  detail,
  loading,
  onClose,
}: {
  selected: CustomerRow
  detail: { profile: CustomerRow; orders: CustomerOrder[] } | null
  loading: boolean
  onClose: () => void
}) {
  return (
      
      <Dialog open onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="max-h-[92vh] w-[calc(100vw-1.5rem)] gap-0 overflow-y-auto p-0 sm:max-w-2xl lg:max-w-3xl">
          <DialogHeader className="sticky top-0 z-10 gap-2 border-b bg-background/95 px-4 py-3 backdrop-blur sm:px-5">
            <div className="pr-8">
              <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                Customer
              </p>
              <DialogTitle className="break-words text-base font-semibold leading-snug sm:text-lg">
                {selected?.full_name || "Unnamed customer"}
              </DialogTitle>
            </div>
            {selected && (
              <div className="flex flex-wrap items-center gap-2">
                {selected.business_name && (
                  <Badge variant="secondary">{selected.business_name}</Badge>
                )}
                <span className="text-[11px] text-muted-foreground">
                  {selected.orders_count} order{selected.orders_count === 1 ? "" : "s"} ·{" "}
                  {inr(selected.total_spent)} spent
                </span>
              </div>
            )}
          </DialogHeader>

          {selected && (
            <div className="space-y-4 bg-gradient-to-br from-primary/[0.06] via-background to-secondary/40 px-4 py-4 sm:px-5">
              <div className="grid gap-3 sm:grid-cols-2">
                <GlassCard icon={User} title="Contact">
                  <dl className="divide-y divide-dashed divide-black/5">
                    <FieldRow label="Name">
                      <span className="font-medium">{selected.full_name || "Unnamed customer"}</span>
                    </FieldRow>
                    {selected.business_name && (
                      <FieldRow label="Business">{selected.business_name}</FieldRow>
                    )}
                    {selected.email && (
                      <FieldRow label="Email">
                        <a
                          href={`mailto:${selected.email}`}
                          className="break-all text-primary hover:underline"
                        >
                          {selected.email}
                        </a>
                      </FieldRow>
                    )}
                    {selected.phone && (
                      <FieldRow label="Phone">
                        <a
                          href={`tel:${selected.phone}`}
                          className="tabular-nums text-muted-foreground hover:text-foreground"
                        >
                          {selected.phone}
                        </a>
                      </FieldRow>
                    )}
                    {selected.gst_number && (
                      <FieldRow label="GST">{selected.gst_number}</FieldRow>
                    )}
                    {selected.created_at && (
                      <FieldRow label="Customer since">{shortDate(selected.created_at)}</FieldRow>
                    )}
                  </dl>
                </GlassCard>

                <GlassCard icon={MapPin} title="Saved address" className="h-full">
                  {selected.address ? (
                    <div className="space-y-2">
                      <p className="text-sm leading-snug break-words">{selected.address}</p>
                      {selected.city && (
                        <dl className="divide-y divide-dashed divide-black/5">
                          <FieldRow label="City">{selected.city}</FieldRow>
                        </dl>
                      )}
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      No saved address on this profile.
                    </p>
                  )}
                </GlassCard>
              </div>

              <GlassCard
                icon={ShoppingBag}
                title={`Orders (${detail?.orders.length ?? selected.orders_count})`}
              >
                {loading ? (
                  <Skeleton className="h-16 w-full" />
                ) : !detail || detail.orders.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No orders yet.</p>
                ) : (
                  <div className="divide-y divide-dashed divide-black/5">
                    <div className="hidden grid-cols-[1fr_92px_84px_92px_72px] gap-2 pb-1.5 text-[10px] uppercase tracking-wide text-muted-foreground sm:grid">
                      <span>Order</span>
                      <span className="text-right">Date</span>
                      <span className="text-right">Total</span>
                      <span className="text-right">Payment</span>
                      <span className="text-right">Status</span>
                    </div>
                    {detail.orders.map((o) => (
                      <div
                        key={o.id}
                        className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 py-2 sm:grid-cols-[1fr_92px_84px_92px_72px]"
                      >
                        <div className="min-w-0">
                          <p className="break-all font-mono text-xs font-medium">
                            {o.order_number}
                          </p>
                          <p className="text-[11px] text-muted-foreground sm:hidden">
                            {shortDate(o.created_at)} · {inr(o.total)}
                          </p>
                          <Badge
                            variant="secondary"
                            className={`mt-1 text-[10px] sm:hidden ${paymentColor(o.payment_status)}`}
                          >
                            {o.payment_status}
                          </Badge>
                        </div>
                        <span className="hidden text-right text-xs text-muted-foreground sm:block">
                          {shortDate(o.created_at)}
                        </span>
                        <span className="hidden text-right text-sm font-semibold tabular-nums sm:block">
                          {inr(o.total)}
                        </span>
                        <span className="hidden text-right sm:block">
                          <Badge variant="secondary" className={`text-[10px] ${paymentColor(o.payment_status)}`}>
                            {o.payment_status}
                          </Badge>
                        </span>
                        <span className="text-right">
                          <Badge variant="secondary" className={`text-[10px] ${statusColor(o.status)}`}>
                            {o.status}
                          </Badge>
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </GlassCard>

              <section className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
                <span className="flex items-center gap-1">
                  <Receipt className="h-3 w-3" /> Total spent counts paid, non-cancelled orders.
                </span>
                {selected.last_order_at && (
                  <span className="flex items-center gap-1">
                    <Clock className="h-3 w-3" /> Last order {shortDate(selected.last_order_at)}
                  </span>
                )}
              </section>
            </div>
          )}
        </DialogContent>
      </Dialog>
  )
}
