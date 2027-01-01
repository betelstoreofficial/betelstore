"use client"

import { orderUnit, orderDivisor, orderRateLabel } from "@/lib/product-units"
import {
  DELIVERY_MODE_INFO,
  parseDeliveryMode,
  zoneFromPincode,
  type DeliveryMode,
} from "@/lib/delivery-zones"


import { useEffect, useState, useCallback } from "react"
import { ArrowUpDown, Trash2, User, MapPin, Package, CreditCard, Clock, X } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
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
import { Separator } from "@/components/ui/separator"
import { toast } from "sonner"

interface OrderCustomer {
  id: string
  full_name: string | null
  email: string | null
  phone: string | null
  address: string | null
  city?: string | null
  business_name?: string | null
  gst_number?: string | null
}

interface OrderItem {
  pricing_unit?: string
  product_name: string
  quantity: number
  price_per_unit: number
  is_bulk: boolean
}

interface Order {
  id: string
  order_number: string
  user_id: string
  items: OrderItem[]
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
  customer: OrderCustomer | null
  order_items?: OrderItem[]
}

type SortKey = "order_number" | "customer" | "created_at" | "total" | "status" | "payment_status"
type SortDir = "asc" | "desc"

const statusOptions = ["all", "pending", "processing", "shipped", "delivered", "cancelled"]
const paymentOptions = ["all", "pending", "paid", "failed"]
const orderStatuses = ["pending", "processing", "shipped", "delivered", "cancelled"]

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

const inr = (value?: number | null) =>
  `\u20B9${(value ?? 0).toLocaleString("en-IN")}`

/** order_items rows carry no pricing_unit, so fall back to the product name. */
function itemUnitLabel(item: OrderItem) {
  if (item.pricing_unit) return orderUnit(item)
  return /calcutta/i.test(item.product_name) ? "bharti" : "leaves"
}

function itemDivisorFor(item: OrderItem) {
  if (item.pricing_unit) return orderDivisor(item)
  return /calcutta/i.test(item.product_name) ? 1 : 100
}

function itemRateShort(item: OrderItem) {
  if (item.pricing_unit) return orderRateLabel(item)
  return /calcutta/i.test(item.product_name) ? "bharti" : "100 leaves"
}

function itemRateLabel(item: OrderItem) {
  if (item.pricing_unit) return `per ${orderRateLabel(item)}`
  return /calcutta/i.test(item.product_name) ? "per bharti" : "per 100 leaves"
}

function lineAmount(item: OrderItem) {
  return (item.quantity * item.price_per_unit) / itemDivisorFor(item)
}

function sortOrders(orders: Order[], key: SortKey, dir: SortDir): Order[] {  return [...orders].sort((a, b) => {
    let cmp = 0
    switch (key) {
      case "order_number":
        cmp = (a.order_number || a.id).localeCompare(b.order_number || b.id)
        break
      case "customer":
        cmp = (a.customer?.full_name || a.customer?.email || "").localeCompare(
          b.customer?.full_name || b.customer?.email || ""
        )
        break
      case "created_at":
        cmp = new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
        break
      case "total":
        cmp = (a.total || 0) - (b.total || 0)
        break
      case "status":
        cmp = a.status.localeCompare(b.status)
        break
      case "payment_status":
        cmp = a.payment_status.localeCompare(b.payment_status)
        break
    }
    return dir === "asc" ? cmp : -cmp
  })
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

// Which delivery mode an order carries. New orders store it; older ones fall
// back to the pincode's road distance from the store.
function orderDeliveryMode(
  order: Order,
): { mode: DeliveryMode; source: "order" | "pincode" } | null {
  const stored = parseDeliveryMode(order.delivery_mode)
  if (stored) return { mode: stored, source: "order" }

  const pincode = (order.delivery_pincode ?? "").replace(/\D/g, "")
  if (pincode.length === 6) {
    return { mode: zoneFromPincode(pincode), source: "pincode" }
  }

  return null
}

function DeliveryModeRow({ order }: { order: Order }) {
  const resolved = orderDeliveryMode(order)
  if (!resolved) return null
  const info = DELIVERY_MODE_INFO[resolved.mode]

  return (
    <FieldRow label="Mode">
      <span>
        {info.label}, {info.time}
      </span>
      {resolved.source !== "order" && (
        <span className="ml-1 text-[10px] uppercase tracking-wide text-muted-foreground">
          From pincode
        </span>
      )}
    </FieldRow>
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

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<Order[]>([])
  const [loading, setLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState("all")
  const [paymentFilter, setPaymentFilter] = useState("all")
  const [todayOnly, setTodayOnly] = useState(false)
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [updatingStatus, setUpdatingStatus] = useState(false)
  const [sortKey, setSortKey] = useState<SortKey>("created_at")
  const [sortDir, setSortDir] = useState<SortDir>("desc")
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [deleteConfirm, setDeleteConfirm] = useState<string[] | null>(null)
  const [deleting, setDeleting] = useState(false)

  const fetchOrders = useCallback(() => {
    setLoading(true)
    const url = statusFilter === "all"
      ? "/api/admin/orders"
      : `/api/admin/orders?status=${statusFilter}`
    fetch(url)
      .then((res) => res.json())
      .then((data) => {
        setOrders(Array.isArray(data) ? data : [])
        setSelected(new Set())
      })
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [statusFilter])

  useEffect(() => { fetchOrders() }, [fetchOrders])

  // Dashboard blocks link here with a filter already applied, e.g.
  // /admin/orders?status=processing or ?payment=pending&range=today
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const status = params.get("status")
    if (status && statusOptions.includes(status)) setStatusFilter(status)
    const payment = params.get("payment")
    if (payment && paymentOptions.includes(payment)) setPaymentFilter(payment)
    if (params.get("range") === "today") setTodayOnly(true)
  }, [])

  const sortedOrders = sortOrders(orders, sortKey, sortDir)

  const visibleOrders = sortedOrders.filter((order) => {
    if (paymentFilter !== "all" && order.payment_status !== paymentFilter) return false
    if (todayOnly && new Date(order.created_at).toDateString() !== new Date().toDateString()) {
      return false
    }
    return true
  })

  function handleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir(sortDir === "asc" ? "desc" : "asc")
    } else {
      setSortKey(key)
      setSortDir("asc")
    }
  }

  function toggleSelect(id: string) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function toggleSelectAll() {
    if (selected.size === visibleOrders.length) {
      setSelected(new Set())
    } else {
      setSelected(new Set(visibleOrders.map((o) => o.id)))
    }
  }

  async function deleteOrders(ids: string[]) {
    setDeleting(true)
    try {
      const res = await fetch("/api/admin/orders", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids }),
      })
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || "Failed to delete")
      }
      toast.success(`Deleted ${ids.length} order(s)`)
      fetchOrders()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete orders")
    } finally {
      setDeleting(false)
      setDeleteConfirm(null)
    }
  }

  async function openDetail(order: Order) {
    setSelectedOrder(order)
    setDetailLoading(true)
    try {
      const res = await fetch(`/api/admin/orders/${order.id}`)
      const data = await res.json()
      setSelectedOrder(data)
    } catch {
      // keep basic order data
    } finally {
      setDetailLoading(false)
    }
  }

  async function updateStatus(newStatus: string) {
    if (!selectedOrder) return
    setUpdatingStatus(true)
    try {
      const res = await fetch("/api/admin/orders", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: selectedOrder.id, status: newStatus }),
      })
      if (!res.ok) throw new Error("Failed to update")
      toast.success(`Order status updated to ${newStatus}`)
      setSelectedOrder({ ...selectedOrder, status: newStatus })
      fetchOrders()
    } catch {
      toast.error("Failed to update order status")
    } finally {
      setUpdatingStatus(false)
    }
  }

  function SortHeader({ label, sortKeyName, className }: { label: string; sortKeyName: SortKey; className?: string }) {
    return (
      <TableHead className={className}>
        <button
          type="button"
          onClick={() => handleSort(sortKeyName)}
          className="inline-flex items-center gap-1 hover:text-foreground transition-colors"
        >
          {label}
          <ArrowUpDown className={`h-3 w-3 ${sortKey === sortKeyName ? "text-foreground" : "text-muted-foreground/50"}`} />
        </button>
      </TableHead>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-[family-name:var(--font-heading)] text-2xl font-bold">Orders</h2>
        <div className="flex flex-wrap items-center gap-2">
          {selected.size > 0 && (
            <Button
              variant="destructive"
              size="sm"
              onClick={() => setDeleteConfirm(Array.from(selected))}
              disabled={deleting}
            >
              <Trash2 className="mr-1 h-4 w-4" />
              Delete ({selected.size})
            </Button>
          )}
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-40">
              <SelectValue placeholder="Filter status" />
            </SelectTrigger>
            <SelectContent>
              {statusOptions.map((s) => (
                <SelectItem key={s} value={s}>
                  {s === "all" ? "All Statuses" : s.charAt(0).toUpperCase() + s.slice(1)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={paymentFilter} onValueChange={setPaymentFilter}>
            <SelectTrigger className="w-40">
              <SelectValue placeholder="Filter payment" />
            </SelectTrigger>
            <SelectContent>
              {paymentOptions.map((p) => (
                <SelectItem key={p} value={p}>
                  {p === "all" ? "All Payments" : p.charAt(0).toUpperCase() + p.slice(1)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {todayOnly && (
            <Button variant="secondary" size="sm" onClick={() => setTodayOnly(false)}>
              Today only
              <X className="ml-1 h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      </div>

      <div className="rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-10">
                <Checkbox
                  checked={visibleOrders.length > 0 && selected.size === visibleOrders.length}
                  onCheckedChange={toggleSelectAll}
                  aria-label="Select all orders"
                />
              </TableHead>
              <SortHeader label="Order #" sortKeyName="order_number" />
              <SortHeader label="Customer" sortKeyName="customer" className="hidden sm:table-cell" />
              <SortHeader label="Date" sortKeyName="created_at" className="hidden md:table-cell" />
              <SortHeader label="Total" sortKeyName="total" className="text-right" />
              <SortHeader label="Status" sortKeyName="status" />
              <SortHeader label="Payment" sortKeyName="payment_status" className="hidden lg:table-cell" />
              <TableHead className="w-10" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <TableRow key={i}>
                  {Array.from({ length: 8 }).map((_, j) => (
                    <TableCell key={j}><Skeleton className="h-4 w-20" /></TableCell>
                  ))}
                </TableRow>
              ))
            ) : visibleOrders.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="text-center text-muted-foreground py-8">
                  No orders found.
                </TableCell>
              </TableRow>
            ) : (
              visibleOrders.map((order) => (
                <TableRow
                  key={order.id}
                  className={`transition-colors hover:bg-accent/50 ${selected.has(order.id) ? "bg-accent/30" : ""}`}
                >
                  <TableCell onClick={(e) => e.stopPropagation()}>
                    <Checkbox
                      checked={selected.has(order.id)}
                      onCheckedChange={() => toggleSelect(order.id)}
                      aria-label={`Select order ${order.order_number}`}
                    />
                  </TableCell>
                  <TableCell
                    className="max-w-[160px] cursor-pointer whitespace-normal break-all font-mono text-xs font-medium sm:max-w-[220px]"
                    onClick={() => openDetail(order)}
                  >
                    {order.order_number || order.id.slice(0, 8)}
                  </TableCell>
                  <TableCell
                    className="hidden sm:table-cell cursor-pointer"
                    onClick={() => openDetail(order)}
                  >
                    {order.customer?.full_name || order.customer?.email || "-"}
                  </TableCell>
                  <TableCell
                    className="hidden md:table-cell text-muted-foreground cursor-pointer"
                    onClick={() => openDetail(order)}
                  >
                    {new Date(order.created_at).toLocaleDateString("en-IN", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
                  </TableCell>
                  <TableCell
                    className="text-right font-medium tabular-nums cursor-pointer"
                    onClick={() => openDetail(order)}
                  >
                    {"\u20B9"}{order.total?.toLocaleString("en-IN")}
                  </TableCell>
                  <TableCell className="cursor-pointer" onClick={() => openDetail(order)}>
                    <Badge variant="secondary" className={statusColor(order.status)}>
                      {order.status}
                    </Badge>
                  </TableCell>
                  <TableCell
                    className="hidden lg:table-cell cursor-pointer"
                    onClick={() => openDetail(order)}
                  >
                    <Badge variant="secondary" className={paymentColor(order.payment_status)}>
                      {order.payment_status}
                    </Badge>
                  </TableCell>
                  <TableCell onClick={(e) => e.stopPropagation()}>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-muted-foreground hover:text-destructive"
                      onClick={() => setDeleteConfirm([order.id])}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {/* Delete Confirmation */}
      <AlertDialog open={!!deleteConfirm} onOpenChange={(open) => !open && setDeleteConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {deleteConfirm?.length === 1 ? "order" : `${deleteConfirm?.length} orders`}?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete the {deleteConfirm?.length === 1 ? "order" : "orders"} and all associated items from the database. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deleteConfirm && deleteOrders(deleteConfirm)}
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting ? "Deleting..." : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Order Detail Dialog */}
      <Dialog open={!!selectedOrder} onOpenChange={(open) => !open && setSelectedOrder(null)}>
        <DialogContent className="max-h-[92vh] w-[calc(100vw-1.5rem)] gap-0 overflow-y-auto p-0 sm:max-w-2xl lg:max-w-3xl">
          <DialogHeader className="sticky top-0 z-10 gap-2 border-b bg-background/95 px-4 py-3 backdrop-blur sm:px-5">
            <div className="pr-8">
              <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                Order
              </p>
              <DialogTitle className="break-all font-mono text-base font-semibold leading-snug sm:text-lg">
                {selectedOrder?.order_number || selectedOrder?.id.slice(0, 8)}
              </DialogTitle>
            </div>
            {selectedOrder && (
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="secondary" className={statusColor(selectedOrder.status)}>
                  {selectedOrder.status}
                </Badge>
                <Badge variant="secondary" className={paymentColor(selectedOrder.payment_status)}>
                  {selectedOrder.payment_status}
                </Badge>
                <span className="text-[11px] text-muted-foreground">
                  {new Date(selectedOrder.created_at).toLocaleString("en-IN", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </div>
            )}
          </DialogHeader>

          {selectedOrder && (
            <div className="space-y-4 bg-gradient-to-br from-primary/[0.06] via-background to-secondary/40 px-4 py-4 sm:px-5">
              <div className="grid gap-3 sm:grid-cols-2">
                <GlassCard icon={User} title="Customer" className="h-full">
                  <dl className="divide-y divide-dashed divide-black/5">
                    <FieldRow label="Name">
                      <span className="font-medium">
                        {selectedOrder.customer?.full_name || "Guest checkout"}
                      </span>
                    </FieldRow>
                    {selectedOrder.customer?.business_name && (
                      <FieldRow label="Business">{selectedOrder.customer.business_name}</FieldRow>
                    )}
                    {selectedOrder.customer?.email && (
                      <FieldRow label="Email">
                        <a
                          href={`mailto:${selectedOrder.customer.email}`}
                          className="break-all text-primary hover:underline"
                        >
                          {selectedOrder.customer.email}
                        </a>
                      </FieldRow>
                    )}
                    {selectedOrder.customer?.phone && (
                      <FieldRow label="Phone">
                        <a
                          href={`tel:${selectedOrder.customer.phone}`}
                          className="tabular-nums text-muted-foreground hover:text-foreground"
                        >
                          {selectedOrder.customer.phone}
                        </a>
                      </FieldRow>
                    )}
                    {selectedOrder.customer?.gst_number && (
                      <FieldRow label="GST">{selectedOrder.customer.gst_number}</FieldRow>
                    )}
                  </dl>
                </GlassCard>

                <GlassCard
                  icon={MapPin}
                  title="Delivery"
                  className="flex h-full flex-col"
                  badge={
                    selectedOrder.delivery_address ? (
                      <Badge variant="secondary" className="text-[10px] normal-case tracking-normal">
                        Added by customer
                      </Badge>
                    ) : selectedOrder.customer?.address ? (
                      <Badge variant="secondary" className="text-[10px] normal-case tracking-normal">
                        From profile
                      </Badge>
                    ) : null
                  }
                >
                  {selectedOrder.delivery_address || selectedOrder.customer?.address ? (
                    <div className="flex flex-1 flex-col justify-between gap-2">
                      <p className="text-sm leading-snug break-words">
                        {selectedOrder.delivery_address || selectedOrder.customer?.address}
                      </p>
                      <dl className="divide-y divide-dashed divide-black/5">
                        {selectedOrder.delivery_address && selectedOrder.delivery_city && (
                          <FieldRow label="City">{selectedOrder.delivery_city}</FieldRow>
                        )}
                        {selectedOrder.delivery_address && selectedOrder.delivery_pincode && (
                          <FieldRow label="Pincode">{selectedOrder.delivery_pincode}</FieldRow>
                        )}
                        {(selectedOrder.delivery_phone || selectedOrder.customer?.phone) && (
                          <FieldRow label="Phone">
                            <a
                              href={`tel:${selectedOrder.delivery_phone || selectedOrder.customer?.phone}`}
                              className="tabular-nums text-muted-foreground hover:text-foreground"
                            >
                              {selectedOrder.delivery_phone || selectedOrder.customer?.phone}
                            </a>
                          </FieldRow>
                        )}
                        <DeliveryModeRow order={selectedOrder} />
                      </dl>
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      No delivery address on this order or on the customer profile.
                    </p>
                  )}
                </GlassCard>
              </div>

              {/* Items */}
              <GlassCard
                icon={Package}
                title={`Items (${(selectedOrder.order_items ?? selectedOrder.items ?? []).length})`}
              >
                {detailLoading ? (
                  <Skeleton className="h-20 w-full" />
                ) : (selectedOrder.order_items ?? selectedOrder.items ?? []).length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    No line items recorded on this order.
                  </p>
                ) : (
                  <div className="divide-y divide-dashed divide-black/5">
                    <div className="hidden grid-cols-[1fr_84px_128px_92px] gap-2 pb-1.5 text-[10px] uppercase tracking-wide text-muted-foreground sm:grid">
                      <span>Product</span>
                      <span className="text-right">Qty</span>
                      <span className="text-right">Rate</span>
                      <span className="text-right">Amount</span>
                    </div>
                    {(selectedOrder.order_items ?? selectedOrder.items ?? []).map((item, i) => (
                      <div
                        key={i}
                        className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-0.5 py-1.5 sm:grid-cols-[1fr_84px_128px_92px]"
                      >
                        <div className="min-w-0">
                          <p className="flex flex-wrap items-center gap-1.5 text-sm font-medium break-words">
                            {item.product_name}
                            {item.is_bulk && (
                              <Badge variant="secondary" className="text-[10px]">
                                Bulk
                              </Badge>
                            )}
                          </p>
                          <p className="text-xs tabular-nums text-muted-foreground sm:hidden">
                            {item.quantity.toLocaleString("en-IN")} {itemUnitLabel(item)} ·{" "}
                            {"\u20B9"}
                            {item.price_per_unit.toLocaleString("en-IN")} / {itemRateShort(item)}
                          </p>
                        </div>
                        <span className="hidden text-right text-sm tabular-nums text-muted-foreground sm:block">
                          {item.quantity.toLocaleString("en-IN")} {itemUnitLabel(item)}
                        </span>
                        <span className="hidden text-right text-sm tabular-nums text-muted-foreground sm:block">
                          {"\u20B9"}
                          {item.price_per_unit.toLocaleString("en-IN")} / {itemRateShort(item)}
                        </span>
                        <span className="text-right text-sm font-semibold tabular-nums">
                          {inr(lineAmount(item))}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </GlassCard>

              {/* Totals */}
              <section className="ml-auto w-full space-y-1 text-sm sm:max-w-xs">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Subtotal</span>
                  <span className="tabular-nums">{inr(selectedOrder.subtotal)}</span>
                </div>
                {selectedOrder.discount > 0 && (
                  <div className="flex justify-between text-green-600">
                    <span>Discount</span>
                    <span className="tabular-nums">-{inr(selectedOrder.discount)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t pt-1 text-base font-bold">
                  <span>Total</span>
                  <span className="tabular-nums">{inr(selectedOrder.total)}</span>
                </div>
              </section>

              {/* Payment and status */}
              <section className="grid gap-3 rounded-lg border p-3 sm:grid-cols-2">
                <div className="min-w-0">
                  <h4 className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    <CreditCard className="h-3.5 w-3.5" /> Payment
                  </h4>
                  <Badge
                    variant="secondary"
                    className={paymentColor(selectedOrder.payment_status)}
                  >
                    {selectedOrder.payment_status}
                  </Badge>
                  {selectedOrder.razorpay_payment_id && (
                    <p
                      className="mt-1 break-all font-mono text-[11px] leading-tight text-muted-foreground"
                      title={selectedOrder.razorpay_payment_id}
                    >
                      {selectedOrder.razorpay_payment_id}
                    </p>
                  )}
                </div>
                <div>
                  <h4 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    Order status
                  </h4>
                  <Select
                    value={selectedOrder.status}
                    onValueChange={updateStatus}
                    disabled={updatingStatus}
                  >
                    <SelectTrigger className="h-9 w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {orderStatuses.map((s) => (
                        <SelectItem key={s} value={s}>
                          {s.charAt(0).toUpperCase() + s.slice(1)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </section>

              {/* Timestamps and delete */}
              <section className="flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-0.5 text-[11px] text-muted-foreground">
                  <p className="flex items-center gap-1">
                    <Clock className="h-3 w-3" /> Placed{" "}
                    {new Date(selectedOrder.created_at).toLocaleString("en-IN", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </p>
                  {selectedOrder.updated_at && (
                    <p className="pl-4">
                      Updated{" "}
                      {new Date(selectedOrder.updated_at).toLocaleString("en-IN", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                    onClick={() => {
                      const id = selectedOrder.id
                      setSelectedOrder(null)
                      setDeleteConfirm([id])
                    }}
                  >
                    <Trash2 className="mr-1 h-4 w-4" />
                    Delete
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => setSelectedOrder(null)}>
                    Close
                  </Button>
                </div>
              </section>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
