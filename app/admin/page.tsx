"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import {
  ArrowRight,
  ChevronRight,
  Loader2,
  RefreshCw,
  TrendingDown,
  TrendingUp,
  Truck,
} from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { OrderAlerts } from "@/components/order-alerts"
import { adminFetch, hasAdmin, initialAdmin } from "@/lib/admin-cache"
import { ageLabel, inr, statusChip, statusLabel } from "@/lib/order-display"

interface ActionOrder {
  id: string
  order_number: string
  total: number
  status: string
  payment_status: string
  created_at: string
  age_days: number
  customer: string | null
}

interface DayPoint {
  date: string
  label: string
  orders: number
  revenue: number
}

interface TopProduct {
  name: string
  quantity: number
  unit: string
  value: number
  orders: number
}

interface MandiRate {
  variety: string
  today_price: number
  yesterday_price: number
  change: number
  updated_at: string | null
}

interface Stats {
  generated_at: string
  today: {
    orders: number
    revenue: number
    pending_payments: number
    pending_payments_amount: number
    awaiting_pack: number
  }
  money: {
    month_revenue: number
    month_orders: number
    avg_order_value: number
    last7: DayPoint[]
    top_products: TopProduct[]
  }
  actions: {
    unpaid: ActionOrder[]
    unpaid_total: number
    to_pack: ActionOrder[]
    to_pack_total: number
    stale: ActionOrder[]
    stale_total: number
  }
  mandi_rates: MandiRate[]
  recent_orders: ActionOrder[]
  totals: { orders: number; products: number }
}

const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" })

function StatTile({
  label,
  value,
  hint,
  href,
  loading,
  emphasis,
}: {
  label: string
  value: string
  hint: string
  href: string
  loading: boolean
  emphasis?: boolean
}) {
  return (
    <Link
      href={href}
      className={`rounded-lg px-2.5 py-2 transition-colors active:bg-[#eef1ec] ${
        emphasis ? "bg-[#fdf6ec]" : "bg-[#f6f7f4]"
      }`}
    >
      <p className="text-[11px] font-medium text-[var(--adm-ink-2)]">{label}</p>
      {loading ? (
        <Skeleton className="mt-1 h-6 w-14" />
      ) : (
        <p className="mt-0.5 truncate text-[17px] font-semibold tabular-nums">{value}</p>
      )}
      <p className="truncate text-[10px] text-[var(--adm-ink-2)]">{hint}</p>
    </Link>
  )
}

function QueueRow({ order, reason }: { order: ActionOrder; reason: string }) {
  return (
    <Link
      href={`/admin/orders/${order.id}`}
      className="flex items-center gap-2 py-2 transition-colors active:bg-[#f6f7f4]"
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <span className="truncate text-[13px] font-semibold">{order.order_number}</span>
          <span className="shrink-0 text-[13px] font-semibold tabular-nums">{inr(order.total)}</span>
        </div>
        <div className="mt-0.5 flex items-center justify-between gap-2">
          <span className="truncate text-[12px] text-[var(--adm-ink-2)]">
            {order.customer || "Guest"} · {shortDate(order.created_at)}
          </span>
          <span className="flex shrink-0 items-center gap-1">
            <span
              className={
                reason === "Unpaid" ? "adm-chip adm-chip-new" : reason === "Stuck" ? "adm-chip adm-chip-stuck" : "adm-chip adm-chip-packing"
              }
            >
              {reason}
            </span>
            <span className="adm-chip adm-chip-cancelled tabular-nums">{ageLabel(order.created_at)}</span>
          </span>
        </div>
      </div>
      <ChevronRight className="h-4 w-4 shrink-0 text-[var(--adm-ink-2)]/60" />
    </Link>
  )
}

function Spark({ days }: { days: DayPoint[] }) {
  const peak = Math.max(1, ...days.map((day) => day.revenue))
  return (
    <div className="flex h-9 shrink-0 items-end gap-1" aria-hidden>
      {days.map((day) => (
        <div key={day.date} className="flex h-full w-2.5 items-end" title={`${day.label}: ${inr(day.revenue)}`}>
          <div
            className="w-full rounded-sm bg-[var(--adm-green)]/80"
            style={{ height: `${day.revenue > 0 ? Math.max(8, (day.revenue / peak) * 100) : 6}%` }}
          />
        </div>
      ))}
    </div>
  )
}

export default function AdminDashboard() {
  const STATS_URL = "/api/admin/stats"
  const [stats, setStats] = useState<Stats | null>(() => initialAdmin<Stats | null>(STATS_URL, null))
  const [loading, setLoading] = useState(() => !hasAdmin(STATS_URL))
  const [refreshing, setRefreshing] = useState(false)

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true)
    try {
      setStats(await adminFetch<Stats>(STATS_URL, isRefresh))
    } catch (error) {
      console.error(error)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  // One queue: every order waiting on him, oldest first, one reason each.
  const queue = useMemo(() => {
    const merged = new Map<string, { order: ActionOrder; reason: string }>()
    const add = (orders: ActionOrder[], reason: string) => {
      for (const order of orders) if (!merged.has(order.id)) merged.set(order.id, { order, reason })
    }
    add(stats?.actions.unpaid ?? [], "Unpaid")
    add(stats?.actions.to_pack ?? [], "To pack")
    add(stats?.actions.stale ?? [], "Stuck")
    return [...merged.values()].sort((a, b) => a.order.created_at.localeCompare(b.order.created_at))
  }, [stats])

  const waitingTotal =
    (stats?.actions.unpaid_total ?? 0) + (stats?.actions.to_pack_total ?? 0) + (stats?.actions.stale_total ?? 0)
  const last7 = stats?.money.last7 ?? []
  const weekTotal = last7.reduce((sum, day) => sum + day.revenue, 0)
  const topProductValue = stats?.money.top_products[0]?.value || 1

  return (
    <div className="space-y-3">
      <OrderAlerts variant="banner" />

      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] text-[var(--adm-ink-2)]">
          Today
          {stats ? ` · updated ${new Date(stats.generated_at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}` : ""}
        </p>
        <button
          type="button"
          onClick={() => load(true)}
          disabled={refreshing}
          className="flex items-center gap-1 rounded-full border border-[var(--adm-line)] bg-white px-3 py-1.5 text-[12px] font-medium text-[var(--adm-ink-2)] disabled:opacity-60"
        >
          {refreshing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
          Refresh
        </button>
      </div>

      <Card>
        <CardContent className="grid grid-cols-3 gap-2 py-3">
          <StatTile
            label="Orders today"
            value={String(stats?.today.orders ?? 0)}
            hint="placed today"
            href="/admin/orders?range=today"
            loading={loading}
          />
          <StatTile
            label="Revenue today"
            value={inr(stats?.today.revenue ?? 0)}
            hint="paid only"
            href="/admin/orders?range=today&payment=paid"
            loading={loading}
          />
          <StatTile
            label="To pack"
            value={String(stats?.today.awaiting_pack ?? 0)}
            hint={stats && stats.today.awaiting_pack > 0 ? "being packed" : "none waiting"}
            href="/admin/orders?status=processing"
            loading={loading}
            emphasis={(stats?.today.awaiting_pack ?? 0) > 0}
          />
        </CardContent>
      </Card>

      <div className="grid gap-3 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardContent className="py-3">
            <div className="mb-1 flex items-center justify-between gap-2">
              <h2 className="adm-title">Waiting on you</h2>
              <Link href="/admin/orders" className="flex items-center gap-1 text-[11px] font-medium text-[var(--adm-green)]">
                {waitingTotal} total <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
            {stats && !loading && (
              <p className="mb-1 text-[11px] text-[var(--adm-ink-2)]">
                {stats.actions.unpaid_total} unpaid ({inr(stats.today.pending_payments_amount)}) ·{" "}
                {stats.actions.to_pack_total} to pack · {stats.actions.stale_total} stuck
              </p>
            )}
            {loading ? (
              <div className="space-y-2">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
              </div>
            ) : queue.length === 0 ? (
              <p className="py-6 text-center text-[13px] text-[var(--adm-ink-2)]">Nothing waiting. All caught up.</p>
            ) : (
              <div className="divide-y divide-[var(--adm-line)]">
                {queue.slice(0, 8).map(({ order, reason }) => (
                  <QueueRow key={order.id} order={order} reason={reason} />
                ))}
                {queue.length > 8 && (
                  <Link href="/admin/orders" className="flex items-center gap-1 py-2 text-[12px] font-medium text-[var(--adm-green)]">
                    {queue.length - 8} more in Orders <ArrowRight className="h-3 w-3" />
                  </Link>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        <div className="space-y-3">
          <Card>
            <CardContent className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-[var(--adm-ink-2)]">This month</p>
                {loading ? (
                  <Skeleton className="mt-1 h-6 w-24" />
                ) : (
                  <p className="text-[19px] font-semibold tabular-nums">{inr(stats?.money.month_revenue ?? 0)}</p>
                )}
                <p className="truncate text-[11px] text-[var(--adm-ink-2)]">
                  {stats
                    ? `${stats.money.month_orders} paid · avg ${inr(stats.money.avg_order_value)} · 7d ${inr(weekTotal)}`
                    : "Paid orders only"}
                </p>
              </div>
              {!loading && <Spark days={last7} />}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="py-3">
              <p className="mb-1 text-[11px] font-medium text-[var(--adm-ink-2)]">Top products · last 30 days</p>
              {loading ? (
                <div className="space-y-2">
                  <Skeleton className="h-6 w-full" />
                  <Skeleton className="h-6 w-full" />
                </div>
              ) : (stats?.money.top_products.length ?? 0) === 0 ? (
                <p className="py-2 text-[12px] text-[var(--adm-ink-2)]">No orders in the last 30 days.</p>
              ) : (
                <div className="space-y-1.5">
                  {stats?.money.top_products.slice(0, 4).map((product) => (
                    <div key={product.name}>
                      <div className="flex items-baseline justify-between gap-2 text-[12px]">
                        <span className="truncate">{product.name}</span>
                        <span className="shrink-0 tabular-nums text-[var(--adm-ink-2)]">
                          {product.quantity.toLocaleString("en-IN")} {product.unit} ·{" "}
                          <span className="font-semibold text-[var(--adm-ink)]">{inr(product.value)}</span>
                        </span>
                      </div>
                      <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-[#eef1ec]">
                        <div
                          className="h-full rounded-full bg-[var(--adm-green)]"
                          style={{ width: `${Math.max(4, (product.value / topProductValue) * 100)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <Card>
          <CardContent className="py-3">
            <div className="mb-1 flex items-center justify-between gap-2">
              <h2 className="adm-title">Mandi rates</h2>
              <Link href="/admin/mandi-rates" className="flex items-center gap-1 text-[11px] font-medium text-[var(--adm-green)]">
                Manage <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
            {loading ? (
              <div className="space-y-2">
                <Skeleton className="h-6 w-full" />
                <Skeleton className="h-6 w-full" />
              </div>
            ) : (
              <div className="divide-y divide-[var(--adm-line)]">
                {stats?.mandi_rates.map((rate) => (
                  <div key={rate.variety} className="flex items-center justify-between gap-2 py-1.5">
                    <span className="truncate text-[12px]">{rate.variety}</span>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="text-[12px] font-semibold tabular-nums">{inr(rate.today_price)}</span>
                      {rate.change > 0 ? (
                        <span className="flex items-center gap-0.5 text-[11px] font-medium text-[var(--adm-status-done)] tabular-nums">
                          <TrendingUp className="h-3 w-3" />+{rate.change}
                        </span>
                      ) : rate.change < 0 ? (
                        <span className="flex items-center gap-0.5 text-[11px] font-medium text-[#b91c1c] tabular-nums">
                          <TrendingDown className="h-3 w-3" />
                          {rate.change}
                        </span>
                      ) : (
                        <span className="text-[11px] text-[var(--adm-ink-2)]">no change</span>
                      )}
                    </div>
                  </div>
                ))}
                {(stats?.mandi_rates.length ?? 0) === 0 && (
                  <p className="py-2 text-[12px] text-[var(--adm-ink-2)]">No rates set.</p>
                )}
              </div>
            )}
            {stats?.mandi_rates[0]?.updated_at && (
              <p className="mt-1 text-[11px] text-[var(--adm-ink-2)]">
                Last updated {shortDate(stats.mandi_rates[0].updated_at)}
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="py-3">
            <div className="mb-1 flex items-center justify-between gap-2">
              <h2 className="adm-title">Recent orders</h2>
              <Link href="/admin/orders" className="flex items-center gap-1 text-[11px] font-medium text-[var(--adm-green)]">
                All orders <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
            {loading ? (
              <div className="space-y-2">
                {Array.from({ length: 5 }).map((_, index) => (
                  <Skeleton key={index} className="h-8 w-full" />
                ))}
              </div>
            ) : (stats?.recent_orders.length ?? 0) === 0 ? (
              <p className="py-2 text-[12px] text-[var(--adm-ink-2)]">No orders yet.</p>
            ) : (
              <div className="divide-y divide-[var(--adm-line)]">
                {stats?.recent_orders.map((order) => (
                  <Link
                    key={order.id}
                    href={`/admin/orders/${order.id}`}
                    className="flex items-center justify-between gap-2 py-1.5 transition-colors active:bg-[#f6f7f4]"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-[12px] font-medium">{order.customer || "Guest"}</p>
                      <p className="truncate font-mono text-[10px] text-[var(--adm-ink-2)]">
                        {order.order_number} · {shortDate(order.created_at)}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <span className="text-[12px] font-semibold tabular-nums">{inr(order.total)}</span>
                      <span className={statusChip(order.status)}>{statusLabel(order.status)}</span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <p className="flex items-center gap-1.5 text-[11px] text-[var(--adm-ink-2)]">
        <Truck className="h-3 w-3" />
        {stats ? `${stats.totals.orders} orders and ${stats.totals.products} products in the catalogue.` : ""}
      </p>
    </div>
  )
}
