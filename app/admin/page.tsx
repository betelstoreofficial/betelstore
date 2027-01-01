"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import {
  AlertCircle,
  ArrowRight,
  ChevronRight,
  ClipboardList,
  IndianRupee,
  Loader2,
  Package,
  RefreshCw,
  TrendingDown,
  TrendingUp,
  Truck,
  Wallet,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import { Skeleton } from "@/components/ui/skeleton"
import { OrderAlerts } from "@/components/order-alerts"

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

const inr = (value: number) =>
  `\u20B9${Math.round(value).toLocaleString("en-IN")}`

const compactInr = (value: number) => {
  if (value >= 100000) return `\u20B9${(value / 100000).toFixed(1)}L`
  if (value >= 1000) return `\u20B9${(value / 1000).toFixed(1)}k`
  return `\u20B9${Math.round(value)}`
}

function shortDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
  })
}

function ageTone(days: number) {
  if (days >= 7) return "bg-red-100 text-red-800"
  if (days >= 3) return "bg-amber-100 text-amber-800"
  return "bg-muted text-muted-foreground"
}

function statusTone(status: string) {
  switch (status) {
    case "pending":
      return "bg-amber-100 text-amber-800"
    case "processing":
      return "bg-blue-100 text-blue-800"
    case "shipped":
      return "bg-violet-100 text-violet-800"
    case "delivered":
      return "bg-green-100 text-green-800"
    case "cancelled":
      return "bg-red-100 text-red-800"
    default:
      return "bg-muted text-muted-foreground"
  }
}

function paymentTone(status: string) {
  switch (status) {
    case "paid":
      return "bg-green-100 text-green-800"
    case "pending":
      return "bg-amber-100 text-amber-800"
    case "failed":
      return "bg-red-100 text-red-800"
    default:
      return "bg-muted text-muted-foreground"
  }
}

function TodayCard({
  label,
  value,
  hint,
  icon: Icon,
  loading,
  emphasis,
  href,
}: {
  label: string
  value: string
  hint?: string
  icon: React.ComponentType<{ className?: string }>
  loading: boolean
  emphasis?: boolean
  href: string
}) {
  return (
    <Link
      href={href}
      aria-label={`${label}: open orders`}
      className="group rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Card
        className={`h-full gap-2 py-4 transition-colors group-hover:border-primary/40 group-hover:bg-accent/40 group-active:bg-accent/60 ${emphasis ? "border-primary/30 bg-primary/[0.04]" : ""}`}
      >
        <CardContent className="px-4">
          <div className="flex items-start justify-between gap-2">
            <p className="text-xs font-medium text-muted-foreground">{label}</p>
            <Icon className="h-4 w-4 shrink-0 text-primary" />
          </div>
          {loading ? (
            <Skeleton className="mt-2 h-7 w-20" />
          ) : (
            <p className="mt-1 font-[family-name:var(--font-heading)] text-2xl font-bold tabular-nums">
              {value}
            </p>
          )}
          <div className="mt-0.5 flex items-end justify-between gap-2">
            <p className="text-[11px] leading-tight text-muted-foreground">{hint}</p>
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground/50 transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
          </div>
        </CardContent>
      </Card>
    </Link>
  )
}

function ActionRow({ order, showAge }: { order: ActionOrder; showAge?: boolean }) {
  return (
    <Link
      href="/admin/orders"
      className="flex items-center justify-between gap-3 rounded-md px-2 py-1.5 transition-colors hover:bg-accent/60"
    >
      <div className="min-w-0">
        <p className="truncate font-mono text-[11px] text-foreground">{order.order_number}</p>
        <p className="truncate text-xs text-muted-foreground">
          {order.customer || "Guest"} · {shortDate(order.created_at)}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <span className="text-xs font-semibold tabular-nums">{inr(order.total)}</span>
        {showAge && (
          <Badge variant="secondary" className={`text-[10px] ${ageTone(order.age_days)}`}>
            {order.age_days === 0 ? "today" : `${order.age_days}d`}
          </Badge>
        )}
      </div>
    </Link>
  )
}

function ActionGroup({
  title,
  count,
  orders,
  showAge,
  emptyText,
  loading,
}: {
  title: string
  count: number
  orders: ActionOrder[]
  showAge?: boolean
  emptyText: string
  loading: boolean
}) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {title}
        </h4>
        <span className="text-xs tabular-nums text-muted-foreground">{loading ? "-" : count}</span>
      </div>
      {loading ? (
        <div className="space-y-1.5">
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
        </div>
      ) : orders.length === 0 ? (
        <p className="px-2 py-1.5 text-xs text-muted-foreground">{emptyText}</p>
      ) : (
        <div className="-mx-2 space-y-0.5">
          {orders.map((order) => (
            <ActionRow key={order.id} order={order} showAge={showAge} />
          ))}
          {count > orders.length && (
            <Link
              href="/admin/orders"
              className="flex items-center gap-1 px-2 pt-1 text-[11px] font-medium text-primary hover:underline"
            >
              {count - orders.length} more <ArrowRight className="h-3 w-3" />
            </Link>
          )}
        </div>
      )}
    </div>
  )
}

export default function AdminDashboard() {
  const [stats, setStats] = useState<Stats | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true)
    try {
      const res = await fetch("/api/admin/stats", { cache: "no-store" })
      if (!res.ok) throw new Error("Failed to load dashboard")
      setStats(await res.json())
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

  const last7 = stats?.money.last7 ?? []
  const peak = Math.max(1, ...last7.map((d) => d.revenue))
  const weekTotal = last7.reduce((sum, d) => sum + d.revenue, 0)

  return (
    <div className="space-y-5">
      <OrderAlerts variant="banner" />
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="font-[family-name:var(--font-heading)] text-2xl font-bold">Dashboard</h2>
          <p className="text-xs text-muted-foreground">
            Live from orders{stats ? ` · updated ${new Date(stats.generated_at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}` : ""}
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => load(true)} disabled={refreshing}>
          {refreshing ? (
            <Loader2 className="mr-1 h-4 w-4 animate-spin" />
          ) : (
            <RefreshCw className="mr-1 h-4 w-4" />
          )}
          Refresh
        </Button>
      </div>

      {/* Today */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <TodayCard
          label="Orders today"
          value={String(stats?.today.orders ?? 0)}
          icon={ClipboardList}
          loading={loading}
          href="/admin/orders?range=today"
        />
        <TodayCard
          label="Revenue today"
          value={inr(stats?.today.revenue ?? 0)}
          hint="paid orders only"
          icon={IndianRupee}
          loading={loading}
          href="/admin/orders?range=today&payment=paid"
        />
        <TodayCard
          label="Payments pending"
          value={String(stats?.today.pending_payments ?? 0)}
          hint={stats ? `${inr(stats.today.pending_payments_amount)} unpaid` : undefined}
          icon={Wallet}
          loading={loading}
          emphasis={(stats?.today.pending_payments ?? 0) > 0}
          href="/admin/orders?payment=pending"
        />
        <TodayCard
          label="Waiting to be packed"
          value={String(stats?.today.awaiting_pack ?? 0)}
          hint="status: processing"
          icon={Package}
          loading={loading}
          href="/admin/orders?status=processing"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Money */}
        <Card className="lg:col-span-2">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-sm font-semibold">Money</CardTitle>
              <Badge variant="secondary" className="text-[10px]">
                this month
              </Badge>
            </div>
            <CardDescription className="text-xs">
              {stats
                ? `${stats.money.month_orders} paid order${stats.money.month_orders === 1 ? "" : "s"} · avg ${inr(stats.money.avg_order_value)}`
                : "Paid orders only"}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {loading ? (
              <Skeleton className="h-9 w-32" />
            ) : (
              <p className="font-[family-name:var(--font-heading)] text-3xl font-bold tabular-nums">
                {inr(stats?.money.month_revenue ?? 0)}
              </p>
            )}

            <div>
              <div className="mb-1 flex items-baseline justify-between">
                <p className="text-xs font-medium text-muted-foreground">Last 7 days</p>
                <p className="text-xs tabular-nums text-muted-foreground">
                  {inr(weekTotal)} total
                </p>
              </div>
              {!loading && weekTotal === 0 ? (
                <div className="flex items-center gap-3 py-1">
                  <div className="h-px flex-1 bg-border" />
                  <span className="shrink-0 text-xs text-muted-foreground">
                    No paid orders in the last 7 days
                  </span>
                </div>
              ) : (
              <div className="flex h-24 items-end gap-2">
                {loading
                  ? Array.from({ length: 7 }).map((_, i) => (
                      <Skeleton key={i} className="h-full flex-1" />
                    ))
                  : last7.map((day) => (
                      <div key={day.date} className="flex h-full flex-1 flex-col justify-end gap-1">
                        <div
                          className="group relative flex h-full w-full items-end"
                          title={`${day.label}: ${inr(day.revenue)} · ${day.orders} order${day.orders === 1 ? "" : "s"}`}
                        >
                          <div className="w-full rounded-t" style={{ height: "100%" }}>
                            <div
                              className="w-full rounded-t bg-primary"
                              style={{
                                height: `${day.revenue > 0 ? Math.max(4, (day.revenue / peak) * 100) : 2}%`,
                                marginTop: day.revenue > 0 ? "auto" : undefined,
                              }}
                            />
                          </div>
                        </div>
                        <span className="text-center text-[10px] leading-none text-muted-foreground">
                          {day.label.split(" ")[0]}
                        </span>
                      </div>
                    ))}
              </div>
              )}
            </div>

            <Separator />

            <div>
              <p className="mb-2 text-xs font-medium text-muted-foreground">
                Top products · last 30 days
              </p>
              {loading ? (
                <div className="space-y-2">
                  <Skeleton className="h-8 w-full" />
                  <Skeleton className="h-8 w-full" />
                </div>
              ) : (stats?.money.top_products.length ?? 0) === 0 ? (
                <p className="text-xs text-muted-foreground">No orders in the last 30 days.</p>
              ) : (
                <div className="space-y-2">
                  {stats?.money.top_products.map((product, index) => {
                    const top = stats.money.top_products[0]?.value || 1
                    return (
                      <div key={product.name} className="space-y-1">
                        <div className="flex items-baseline justify-between gap-2 text-xs">
                          <span className="truncate">
                            <span className="mr-1 text-muted-foreground">{index + 1}.</span>
                            {product.name}
                          </span>
                          <span className="shrink-0 tabular-nums text-muted-foreground">
                            {product.quantity.toLocaleString("en-IN")} {product.unit} ·{" "}
                            <span className="font-medium text-foreground">{inr(product.value)}</span>
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                          <div
                            className="h-full rounded-full bg-primary"
                            style={{ width: `${Math.max(4, (product.value / top) * 100)}%` }}
                          />
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Actions */}
        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 text-primary" />
              <CardTitle className="text-sm font-semibold">Needs attention</CardTitle>
            </div>
            <CardDescription className="text-xs">Oldest first</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <ActionGroup
              title="Payment pending"
              count={stats?.actions.unpaid_total ?? 0}
              orders={stats?.actions.unpaid ?? []}
              showAge
              emptyText="Nothing unpaid."
              loading={loading}
            />
            <Separator />
            <ActionGroup
              title="To pack"
              count={stats?.actions.to_pack_total ?? 0}
              orders={stats?.actions.to_pack ?? []}
              showAge
              emptyText="Nothing waiting to pack."
              loading={loading}
            />
            <Separator />
            <ActionGroup
              title="Stuck 3+ days"
              count={stats?.actions.stale_total ?? 0}
              orders={stats?.actions.stale ?? []}
              showAge
              emptyText="Everything is moving."
              loading={loading}
            />
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Mandi rates */}
        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm font-semibold">Mandi rates</CardTitle>
              <Link
                href="/admin/mandi-rates"
                className="flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
              >
                Manage <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
            <CardDescription className="text-xs">
              {stats?.mandi_rates[0]?.updated_at
                ? `Last updated ${shortDate(stats.mandi_rates[0].updated_at)}`
                : "Pricing follows these rates"}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="space-y-2">
                <Skeleton className="h-6 w-full" />
                <Skeleton className="h-6 w-full" />
                <Skeleton className="h-6 w-full" />
              </div>
            ) : (
              <div className="divide-y">
                {stats?.mandi_rates.map((rate) => (
                  <div key={rate.variety} className="flex items-center justify-between gap-2 py-1.5">
                    <span className="truncate text-xs">{rate.variety}</span>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="text-xs font-semibold tabular-nums">
                        {inr(rate.today_price)}
                      </span>
                      {rate.change > 0 ? (
                        <span className="flex items-center gap-0.5 text-[11px] font-medium text-green-700 tabular-nums">
                          <TrendingUp className="h-3 w-3" />+{rate.change}
                        </span>
                      ) : rate.change < 0 ? (
                        <span className="flex items-center gap-0.5 text-[11px] font-medium text-red-600 tabular-nums">
                          <TrendingDown className="h-3 w-3" />
                          {rate.change}
                        </span>
                      ) : (
                        <span className="text-[11px] text-muted-foreground">no change</span>
                      )}
                    </div>
                  </div>
                ))}
                {(stats?.mandi_rates.length ?? 0) === 0 && (
                  <p className="py-2 text-xs text-muted-foreground">No rates set.</p>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Recent orders */}
        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm font-semibold">Recent orders</CardTitle>
              <Link
                href="/admin/orders"
                className="flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
              >
                All orders <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
            <CardDescription className="text-xs">Last five placed</CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="space-y-2">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Skeleton key={i} className="h-8 w-full" />
                ))}
              </div>
            ) : (stats?.recent_orders.length ?? 0) === 0 ? (
              <p className="text-xs text-muted-foreground">No orders yet.</p>
            ) : (
              <div className="divide-y">
                {stats?.recent_orders.map((order) => (
                  <Link
                    key={order.id}
                    href="/admin/orders"
                    className="flex items-center justify-between gap-2 py-1.5 transition-colors hover:bg-accent/60"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium">
                        {order.customer || "Guest"}
                      </p>
                      <p className="truncate font-mono text-[10px] text-muted-foreground">
                        {order.order_number} · {shortDate(order.created_at)}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <span className="text-xs font-semibold tabular-nums">{inr(order.total)}</span>
                      <Badge variant="secondary" className={`text-[10px] ${paymentTone(order.payment_status)}`}>
                        {order.payment_status}
                      </Badge>
                      <Badge variant="secondary" className={`hidden text-[10px] sm:inline-flex ${statusTone(order.status)}`}>
                        {order.status}
                      </Badge>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
        <Truck className="h-3 w-3" />
        {stats ? `${stats.totals.orders} orders and ${stats.totals.products} products in the catalogue.` : ""}
      </p>
    </div>
  )
}
