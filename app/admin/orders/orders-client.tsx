"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { Search, Trash2, X } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Skeleton } from "@/components/ui/skeleton"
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
import { ageLabel, inr, statusChip, statusLabel } from "@/lib/order-display"
import { adminFetch, hasAdmin, seedAdmin } from "@/lib/admin-cache"
import type { AdminOrder } from "@/lib/admin-orders"

type Order = AdminOrder

const STATUS_TABS = [
  { key: "all", label: "All" },
  { key: "pending", label: "New" },
  { key: "processing", label: "Packing" },
  { key: "shipped", label: "Shipped" },
  { key: "delivered", label: "Done" },
  { key: "cancelled", label: "Cancelled" },
]

export default function OrdersClient({
  initialOrders,
  initialFailedCount,
}: {
  initialOrders: AdminOrder[]
  initialFailedCount: number
}) {
  const ORDERS_URL = "/api/admin/orders"
  // The server already rendered the list: paint it, then refresh behind.
  const [orders, setOrders] = useState<Order[]>(() => {
    seedAdmin(ORDERS_URL, initialOrders)
    return initialOrders
  })
  const [loading, setLoading] = useState(false)
  const [status, setStatus] = useState("all")
  const FAILED_URL = "/api/admin/orders?failed=1"
  const [failedOnly, setFailedOnly] = useState(false)
  const [failedOrders, setFailedOrders] = useState<Order[] | null>(null)
  const [todayOnly, setTodayOnly] = useState(false)
  const [query, setQuery] = useState("")
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [deleteConfirm, setDeleteConfirm] = useState<string[] | null>(null)
  const [deleting, setDeleting] = useState(false)

  const load = useCallback((force = false) => {
    if (!hasAdmin(ORDERS_URL)) setLoading(true)
    adminFetch<Order[]>(ORDERS_URL, force)
      .then((data) => {
        setOrders(Array.isArray(data) ? data : [])
        setSelected(new Set())
      })
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    load()
  }, [load])

  // Dashboard blocks link here with a filter already applied, e.g.
  // /admin/orders?status=processing or ?payment=pending&range=today
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const paramStatus = params.get("status")
    if (paramStatus && STATUS_TABS.some((tab) => tab.key === paramStatus)) setStatus(paramStatus)
    if (params.get("range") === "today") setTodayOnly(true)
  }, [])

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase()
    const digits = needle.replace(/\D/g, "")
    return orders.filter((order) => {
      if (status !== "all" && order.status !== status) return false
      if (todayOnly && new Date(order.created_at).toDateString() !== new Date().toDateString()) return false
      if (!needle) return true
      const name = order.customer?.full_name ?? ""
      const phone = (order.customer?.phone ?? "").replace(/\D/g, "")
      return (
        order.order_number.toLowerCase().includes(needle) ||
        name.toLowerCase().includes(needle) ||
        (order.customer?.email ?? "").toLowerCase().includes(needle) ||
        (digits.length >= 3 && phone.includes(digits))
      )
    })
  }, [orders, status, todayOnly, query])

  async function showFailed(next: boolean) {
    setFailedOnly(next)
    if (!next || failedOrders) return
    try {
      setFailedOrders(await adminFetch<Order[]>(FAILED_URL))
    } catch {
      toast.error("Could not load failed checkouts")
    }
  }

  const list = failedOnly ? (failedOrders ?? []) : visible

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  async function remove(ids: string[]) {
    setDeleting(true)
    try {
      const res = await fetch("/api/admin/orders", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids }),
      })
      if (!res.ok) throw new Error("Failed to delete")
      toast.success(`Deleted ${ids.length} order${ids.length === 1 ? "" : "s"}`)
      load(true)
    } catch {
      toast.error("Could not delete those orders")
    } finally {
      setDeleting(false)
      setDeleteConfirm(null)
    }
  }

  const chip = (active: boolean) =>
    `shrink-0 rounded-full border px-3 py-1.5 text-[12px] font-medium ${
      active
        ? "border-[var(--adm-green)] bg-[#edf4ed] text-[var(--adm-green)]"
        : "border-[var(--adm-line)] bg-white text-[var(--adm-ink-2)]"
    }`

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--adm-ink-2)]" />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search order number, customer, phone"
          className="h-11 w-full rounded-xl border border-[var(--adm-line)] bg-white pl-9 pr-3 text-[13px] outline-none focus:border-[var(--adm-green)]"
        />
      </div>

      <div className="adm-rail -mx-3 flex gap-1.5 overflow-x-auto px-3 pb-1">
        {STATUS_TABS.map((tab) => (
          <button key={tab.key} type="button" onClick={() => setStatus(tab.key)} className={chip(status === tab.key)}>
            {tab.label}
            {tab.key === "all" ? ` ${orders.length}` : ""}
          </button>
        ))}
        <button type="button" onClick={() => showFailed(!failedOnly)} className={chip(failedOnly)}>
          Failed {initialFailedCount}
        </button>
        {todayOnly && (
          <button type="button" onClick={() => setTodayOnly(false)} className={chip(true)}>
            Today <X className="ml-1 inline h-3 w-3" />
          </button>
        )}
      </div>

      {selected.size > 0 && (
        <div className="flex items-center justify-between rounded-xl border border-[var(--adm-line)] bg-white px-3 py-2">
          <span className="text-[12px] text-[var(--adm-ink-2)]">{selected.size} selected</span>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={() => setSelected(new Set())}>
              Clear
            </Button>
            <Button variant="destructive" size="sm" onClick={() => setDeleteConfirm(Array.from(selected))} disabled={deleting}>
              <Trash2 className="mr-1 h-4 w-4" /> Delete
            </Button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="space-y-2">
          {Array.from({ length: 6 }).map((_, index) => (
            <Skeleton key={index} className="h-16 w-full rounded-xl" />
          ))}
        </div>
      ) : list.length === 0 ? (
        <p className="py-8 text-center text-[13px] text-[var(--adm-ink-2)]">
          {failedOnly ? "No failed checkouts." : orders.length === 0 ? "No orders yet." : "No orders match this filter."}
        </p>
      ) : (
        <div className="space-y-2">
          {failedOnly && (
            <p className="px-1 text-[11px] text-[var(--adm-ink-2)]">
              Payment was never captured. These are not orders and are kept only so a failure can be traced.
            </p>
          )}
          {list.map((order) => (
            <div key={order.id} className="flex items-center gap-2 rounded-xl border border-[var(--adm-line)] bg-white px-2.5 py-2.5">
              {!failedOnly && (
                <Checkbox
                  checked={selected.has(order.id)}
                  onCheckedChange={() => toggle(order.id)}
                  aria-label={`Select ${order.order_number}`}
                />
              )}
              <Link href={`/admin/orders/${order.id}`} prefetch className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-[13px] font-semibold">{order.order_number}</span>
                  <span className="shrink-0 text-[13px] font-semibold tabular-nums">{inr(order.total)}</span>
                </div>
                <div className="mt-0.5 flex items-center justify-between gap-2">
                  <span className="truncate text-[12px] text-[var(--adm-ink-2)]">
                    {order.customer?.full_name || order.customer?.email || "Guest"} · {ageLabel(order.created_at)}
                  </span>
                  <span className={failedOnly ? "adm-chip adm-chip-stuck" : statusChip(order.status)}>
                    {failedOnly ? (order.payment_status === "pending" ? "Unpaid" : "Failed") : statusLabel(order.status)}
                  </span>
                </div>
              </Link>
            </div>
          ))}
        </div>
      )}

      <AlertDialog open={!!deleteConfirm} onOpenChange={(open) => !open && setDeleteConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {deleteConfirm?.length} order{deleteConfirm?.length === 1 ? "" : "s"}?</AlertDialogTitle>
            <AlertDialogDescription>
              They will be removed from the admin and from the customer&apos;s order history. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deleteConfirm && remove(deleteConfirm)}
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting ? "Deleting..." : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
