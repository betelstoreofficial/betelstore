import { NextResponse } from 'next/server'
import { verifyAdmin } from '@/lib/admin-api'
import { createAdminClient } from '@/lib/supabase/admin'

/**
 * Admin dashboard metrics.
 *
 * Everything here is computed from live tables (orders, order_items, products,
 * profiles, mandi_rates). Nothing is sampled or estimated. Day and month
 * boundaries are IST, because that is where the business runs.
 */

const IST_OFFSET_MS = 330 * 60 * 1000

function istDayStart(now: Date): Date {
  const shifted = new Date(now.getTime() + IST_OFFSET_MS)
  shifted.setUTCHours(0, 0, 0, 0)
  return new Date(shifted.getTime() - IST_OFFSET_MS)
}

function istMonthStart(now: Date): Date {
  const shifted = new Date(now.getTime() + IST_OFFSET_MS)
  shifted.setUTCDate(1)
  shifted.setUTCHours(0, 0, 0, 0)
  return new Date(shifted.getTime() - IST_OFFSET_MS)
}

function istDayKey(date: Date): string {
  const shifted = new Date(date.getTime() + IST_OFFSET_MS)
  return shifted.toISOString().slice(0, 10)
}

function daysBetween(from: Date, to: Date): number {
  return Math.floor((to.getTime() - from.getTime()) / (24 * 60 * 60 * 1000))
}

interface OrderRow {
  id: string
  user_id: string
  order_number: string
  total: number
  subtotal: number
  status: string
  payment_status: string
  created_at: string
  admin_hidden: boolean | null
}

interface ItemRow {
  order_id: string | null
  product_id: string
  product_name: string
  quantity: number | string
  price_per_unit: number | string
  is_bulk: boolean
}

interface ProfileRow {
  id: string
  full_name: string | null
  email: string | null
  phone: string | null
  business_name: string | null
}

/** Calcutta is sold per bharti (1 unit); everything else is priced per 100 leaves. */
function itemDivisor(productName: string): number {
  return /calcutta/i.test(productName) ? 1 : 100
}

function itemUnit(productName: string): string {
  return /calcutta/i.test(productName) ? 'bharti' : 'leaves'
}

function lineValue(item: ItemRow): number {
  return (Number(item.quantity) * Number(item.price_per_unit)) / itemDivisor(item.product_name)
}

export async function GET() {
  const auth = await verifyAdmin()
  if (auth.error) return auth.error

  const supabase = createAdminClient()
  const now = new Date()
  const todayStart = istDayStart(now)
  const monthStart = istMonthStart(now)
  const last30Start = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)

  const [recentRes, unpaidRes, productCountRes] = await Promise.all([
    supabase
      .from('orders')
      .select('id, user_id, order_number, total, subtotal, status, payment_status, created_at, admin_hidden')
      .neq('admin_hidden', true)
      .order('created_at', { ascending: false }),
    supabase
      .from('orders')
      .select('id, user_id, order_number, total, subtotal, status, payment_status, created_at, admin_hidden')
      .neq('admin_hidden', true)
      .eq('payment_status', 'pending')
      .neq('status', 'cancelled')
      .order('created_at', { ascending: true }),
    supabase.from('products').select('id', { count: 'exact', head: true }),
  ])

  if (recentRes.error) {
    return NextResponse.json({ error: recentRes.error.message }, { status: 500 })
  }

  const byId = new Map<string, OrderRow>()
  for (const row of [...(recentRes.data ?? []), ...(unpaidRes.data ?? [])] as OrderRow[]) {
    byId.set(row.id, row)
  }
  const orders = [...byId.values()]
  const orderIds = orders.map((o) => o.id)

  const [itemsRes, profilesRes, mandiRes] = await Promise.all([
    orderIds.length
      ? supabase
          .from('order_items')
          .select('order_id, product_id, product_name, quantity, price_per_unit, is_bulk')
          .in('order_id', orderIds)
      : Promise.resolve({ data: [] as ItemRow[], error: null }),
    supabase.from('profiles').select('id, full_name, email, phone, business_name'),
    supabase
      .from('mandi_rates')
      .select('variety, today_price, yesterday_price, change, updated_at')
      .order('variety'),
  ])

  const items = (itemsRes.data ?? []) as ItemRow[]
  const profileMap = new Map(((profilesRes.data ?? []) as ProfileRow[]).map((p) => [p.id, p]))

  const isLive = (o: OrderRow) => o.status !== 'cancelled'
  const isPaid = (o: OrderRow) => o.payment_status === 'paid' && isLive(o)

  // Today
  const todayOrders = orders.filter((o) => new Date(o.created_at) >= todayStart)
  const revenueToday = todayOrders.filter(isPaid).reduce((sum, o) => sum + (o.total ?? 0), 0)
  const unpaid = orders
    .filter((o) => o.payment_status === 'pending' && isLive(o))
    .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())
  const pendingAmount = unpaid.reduce((sum, o) => sum + (o.total ?? 0), 0)
  const toPack = orders
    .filter((o) => o.status === 'processing')
    .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())

  // Money, this month
  const monthOrders = orders.filter((o) => new Date(o.created_at) >= monthStart && isLive(o))
  const monthPaid = monthOrders.filter(isPaid)
  const monthRevenue = monthPaid.reduce((sum, o) => sum + (o.total ?? 0), 0)
  const avgOrderValue = monthPaid.length ? Math.round(monthRevenue / monthPaid.length) : 0

  // Last seven days (oldest first), IST day buckets
  const last7 = Array.from({ length: 7 }, (_, i) => {
    const dayStart = istDayStart(new Date(now.getTime() - (6 - i) * 24 * 60 * 60 * 1000))
    const key = istDayKey(dayStart)
    const dayOrders = orders.filter((o) => istDayKey(new Date(o.created_at)) === key && isLive(o))
    return {
      date: key,
      label: new Date(dayStart.getTime() + IST_OFFSET_MS).toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        timeZone: 'UTC',
      }),
      orders: dayOrders.length,
      revenue: dayOrders.filter(isPaid).reduce((sum, o) => sum + (o.total ?? 0), 0),
    }
  })

  // Top products, last 30 days
  const last30OrderIds = new Set(
    orders
      .filter((o) => new Date(o.created_at) >= last30Start && isLive(o))
      .map((o) => o.id),
  )
  const productTotals = new Map<string, { name: string; quantity: number; value: number; orders: Set<string> }>()
  for (const item of items) {
    if (!item.order_id || !last30OrderIds.has(item.order_id)) continue
    const key = item.product_name
    const entry = productTotals.get(key) ?? {
      name: item.product_name,
      quantity: 0,
      value: 0,
      orders: new Set<string>(),
    }
    entry.quantity += Number(item.quantity)
    entry.value += lineValue(item)
    entry.orders.add(item.order_id)
    productTotals.set(key, entry)
  }
  const topProducts = [...productTotals.values()]
    .sort((a, b) => b.value - a.value)
    .slice(0, 3)
    .map((p) => ({
      name: p.name,
      quantity: p.quantity,
      unit: itemUnit(p.name),
      value: Math.round(p.value),
      orders: p.orders.size,
    }))

  // Action lists
  const withCustomer = (o: OrderRow) => {
    const profile = profileMap.get(o.user_id)
    return {
      id: o.id,
      order_number: o.order_number,
      total: o.total,
      status: o.status,
      payment_status: o.payment_status,
      created_at: o.created_at,
      age_days: daysBetween(new Date(o.created_at), now),
      customer: profile?.full_name || profile?.business_name || profile?.email || null,
    }
  }

  const stale = orders
    .filter(
      (o) =>
        isLive(o) &&
        o.status !== 'delivered' &&
        new Date(o.created_at) < new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000),
    )
    .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())

  const recentOrders = (recentRes.data ?? [])
    .slice(0, 5)
    .map((o) => withCustomer(o as OrderRow))

  return NextResponse.json({
    generated_at: now.toISOString(),
    today: {
      orders: todayOrders.length,
      revenue: revenueToday,
      pending_payments: unpaid.length,
      pending_payments_amount: pendingAmount,
      awaiting_pack: toPack.length,
    },
    money: {
      month_revenue: monthRevenue,
      month_orders: monthPaid.length,
      avg_order_value: avgOrderValue,
      last7,
      top_products: topProducts,
    },
    actions: {
      unpaid: unpaid.slice(0, 6).map(withCustomer),
      unpaid_total: unpaid.length,
      to_pack: toPack.slice(0, 6).map(withCustomer),
      to_pack_total: toPack.length,
      stale: stale.slice(0, 6).map(withCustomer),
      stale_total: stale.length,
    },
    mandi_rates: (mandiRes.data ?? []).map((r) => ({
      variety: r.variety as string,
      today_price: Number(r.today_price),
      yesterday_price: Number(r.yesterday_price),
      change: Number(r.change),
      updated_at: r.updated_at as string | null,
    })),
    recent_orders: recentOrders,
    totals: {
      orders: orders.length,
      products: productCountRes.count ?? 0,
    },
    // kept for any older consumer
    totalProducts: productCountRes.count ?? 0,
    totalOrders: orders.length,
    revenue: orders.filter(isPaid).reduce((sum, o) => sum + (o.total ?? 0), 0),
    pendingOrders: orders.filter((o) => o.status === 'pending').length,
  })
}
