"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import {
  Clock,
  MapPin,
  Receipt,
  Search,
  ShoppingBag,
  User,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

interface CustomerRow {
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

interface CustomerOrder {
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

const inr = (value?: number | null) =>
  `\u20B9${(value ?? 0).toLocaleString("en-IN")}`

function shortDate(iso?: string | null) {
  if (!iso) return "-"
  return new Date(iso).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  })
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

export default function AdminCustomersPage() {
  const [customers, setCustomers] = useState<CustomerRow[]>([])
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState("")
  const [selected, setSelected] = useState<CustomerRow | null>(null)
  const [detail, setDetail] = useState<{
    profile: CustomerRow
    orders: CustomerOrder[]
  } | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)

  const fetchCustomers = useCallback(() => {
    setLoading(true)
    fetch("/api/admin/customers")
      .then((res) => res.json())
      .then((data) => setCustomers(Array.isArray(data) ? data : []))
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    fetchCustomers()
  }, [fetchCustomers])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return customers
    return customers.filter((c) =>
      [c.full_name, c.business_name, c.email, c.phone, c.city, c.address]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    )
  }, [customers, query])

  async function openDetail(customer: CustomerRow) {
    setSelected(customer)
    setDetail(null)
    setDetailLoading(true)
    try {
      const res = await fetch(`/api/admin/customers/${customer.id}`)
      if (res.ok) setDetail(await res.json())
    } catch {
      // keep basic row data
    } finally {
      setDetailLoading(false)
    }
  }

  const withOrders = customers.filter((c) => c.orders_count > 0).length

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-[family-name:var(--font-heading)] text-2xl font-bold">Customers</h2>
          <p className="text-xs text-muted-foreground">
            {loading
              ? "Loading customers..."
              : `${customers.length} customers · ${withOrders} with orders`}
          </p>
        </div>
      </div>

      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search name, business, email, phone, city"
          className="pl-9"
          aria-label="Search customers"
        />
      </div>

      {/* Desktop table */}
      <div className="hidden overflow-hidden rounded-xl border border-white/70 bg-white/70 shadow-sm ring-1 ring-black/[0.04] backdrop-blur-md md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Customer</TableHead>
              <TableHead>Contact</TableHead>
              <TableHead>City</TableHead>
              <TableHead className="text-right">Orders</TableHead>
              <TableHead className="text-right">Total spent</TableHead>
              <TableHead className="text-right">Last order</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              Array.from({ length: 6 }).map((_, i) => (
                <TableRow key={i}>
                  {Array.from({ length: 6 }).map((_, j) => (
                    <TableCell key={j}><Skeleton className="h-4 w-20" /></TableCell>
                  ))}
                </TableRow>
              ))
            ) : filtered.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="py-8 text-center text-muted-foreground">
                  {customers.length === 0 ? "No customers yet." : "No customers match that search."}
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((c) => (
                <TableRow
                  key={c.id}
                  className="cursor-pointer transition-colors hover:bg-accent/50"
                  onClick={() => openDetail(c)}
                >
                  <TableCell className="max-w-[240px]">
                    <p className="truncate font-medium">{c.full_name || "Unnamed customer"}</p>
                    {c.business_name && (
                      <p className="truncate text-xs text-muted-foreground">{c.business_name}</p>
                    )}
                  </TableCell>
                  <TableCell className="max-w-[240px]">
                    <p className="truncate text-sm">{c.email || "-"}</p>
                    {c.phone && (
                      <p className="truncate text-xs tabular-nums text-muted-foreground">{c.phone}</p>
                    )}
                  </TableCell>
                  <TableCell className="text-muted-foreground">{c.city || "-"}</TableCell>
                  <TableCell className="text-right tabular-nums">{c.orders_count}</TableCell>
                  <TableCell className="text-right font-medium tabular-nums">
                    {inr(c.total_spent)}
                  </TableCell>
                  <TableCell className="text-right text-muted-foreground">
                    {shortDate(c.last_order_at)}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {/* Phone cards */}
      <div className="space-y-2.5 md:hidden">
        {loading ? (
          Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24 w-full rounded-xl" />
          ))
        ) : filtered.length === 0 ? (
          <p className="rounded-xl border border-white/70 bg-white/70 p-6 text-center text-sm text-muted-foreground">
            {customers.length === 0 ? "No customers yet." : "No customers match that search."}
          </p>
        ) : (
          filtered.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => openDetail(c)}
              className="w-full rounded-xl border border-white/70 bg-white/70 p-3.5 text-left shadow-sm ring-1 ring-black/[0.04] backdrop-blur-md transition-colors hover:bg-white/90"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-semibold">{c.full_name || "Unnamed customer"}</p>
                  {c.business_name && (
                    <p className="truncate text-xs text-muted-foreground">{c.business_name}</p>
                  )}
                </div>
                {c.city && (
                  <span className="shrink-0 rounded-full bg-secondary px-2 py-0.5 text-[10px] text-secondary-foreground">
                    {c.city}
                  </span>
                )}
              </div>
              <div className="mt-1.5 space-y-0.5 text-xs text-muted-foreground">
                {c.email && <p className="truncate">{c.email}</p>}
                {c.phone && <p className="tabular-nums">{c.phone}</p>}
              </div>
              <div className="mt-2 flex items-center justify-between gap-2 border-t border-dashed border-black/5 pt-2 text-xs">
                <span className="text-muted-foreground">
                  {c.orders_count} order{c.orders_count === 1 ? "" : "s"}
                </span>
                <span className="font-semibold tabular-nums">{inr(c.total_spent)}</span>
                <span className="text-muted-foreground">{shortDate(c.last_order_at)}</span>
              </div>
            </button>
          ))
        )}
      </div>

      {/* Customer detail */}
      <Dialog open={!!selected} onOpenChange={(open) => !open && setSelected(null)}>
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
                {detailLoading ? (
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
    </div>
  )
}
