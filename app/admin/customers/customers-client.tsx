"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { Search } from "lucide-react"
import { ContactActions } from "@/components/admin/contact-actions"
import dynamic from "next/dynamic"
import { inr, shortDate } from "@/lib/order-display"
import type { CustomerOrder, CustomerRow } from "./customer-detail"

// The customer sheet is only fetched when a row is opened.
const CustomerDetail = dynamic(() => import("./customer-detail"), { ssr: false })
import { adminFetch, hasAdmin, invalidateAdmin, seedAdmin } from "@/lib/admin-cache"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"

export default function CustomersClient({ initialCustomers }: { initialCustomers: CustomerRow[] }) {
  const CUSTOMERS_URL = "/api/admin/customers"
  const [customers, setCustomers] = useState<CustomerRow[]>(() => {
    seedAdmin(CUSTOMERS_URL, initialCustomers)
    return initialCustomers
  })
  const [loading, setLoading] = useState(false)
  const [query, setQuery] = useState("")
  const [selected, setSelected] = useState<CustomerRow | null>(null)
  const [detail, setDetail] = useState<{
    profile: CustomerRow
    orders: CustomerOrder[]
  } | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)

  const fetchCustomers = useCallback(() => {
    if (!hasAdmin(CUSTOMERS_URL)) setLoading(true)
    adminFetch<CustomerRow[]>(CUSTOMERS_URL)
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
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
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

      {loading ? (
        <div className="space-y-2">
          {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-16 w-full rounded-xl" />)}
        </div>
      ) : filtered.length === 0 ? (
        <p className="py-8 text-center text-[13px] text-[var(--adm-ink-2)]">
          {customers.length === 0 ? "No customers yet." : "No customers match that search."}
        </p>
      ) : (
        <div className="space-y-2">
          {filtered.map((c) => (
            <div key={c.id} className="flex items-center gap-2 rounded-xl border border-[var(--adm-line)] bg-white px-3 py-2.5">
              <button type="button" onClick={() => openDetail(c)} className="min-w-0 flex-1 text-left">
                <div className="truncate text-[13px] font-medium">{c.full_name || "Unnamed customer"}</div>
                <div className="truncate text-[11px] text-[var(--adm-ink-2)]">
                  {[c.business_name, c.email, c.city].filter(Boolean).join(" · ") || c.phone || "No contact saved"}
                </div>
                <div className="mt-0.5 text-[11px] text-[var(--adm-ink-2)]">
                  {c.orders_count} order{c.orders_count === 1 ? "" : "s"} · {inr(c.total_spent)} · {shortDate(c.last_order_at)}
                </div>
              </button>
              <ContactActions phone={c.phone} label={c.full_name ?? undefined} />
            </div>
          ))}
        </div>
      )}

      {selected && (
        <CustomerDetail
          selected={selected}
          detail={detail}
          loading={detailLoading}
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  )
}
