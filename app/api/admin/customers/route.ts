import { NextResponse } from 'next/server'
import { verifyAdmin } from '@/lib/admin-api'
import { createAdminClient } from '@/lib/supabase/admin'

/**
 * Admin customer list: every row in profiles, with order stats computed from
 * the live orders table (hidden/soft-deleted orders excluded).
 */
export async function GET() {
  const auth = await verifyAdmin()
  if (auth.error) return auth.error

  const supabase = createAdminClient()

  const [profilesRes, ordersRes] = await Promise.all([
    supabase
      .from('profiles')
      .select('id, full_name, business_name, email, phone, gst_number, address, city, created_at')
      .order('created_at', { ascending: false }),
    supabase
      .from('orders')
      .select('id, user_id, order_number, total, status, payment_status, created_at, delivery_city')
      .neq('admin_hidden', true)
      .order('created_at', { ascending: false }),
  ])

  if (profilesRes.error) {
    return NextResponse.json({ error: profilesRes.error.message }, { status: 500 })
  }
  if (ordersRes.error) {
    return NextResponse.json({ error: ordersRes.error.message }, { status: 500 })
  }

  type Stats = {
    orders_count: number
    total_spent: number
    last_order_at: string | null
    city: string | null
  }
  const stats = new Map<string, Stats>()
  for (const o of ordersRes.data ?? []) {
    const s =
      stats.get(o.user_id) ??
      ({ orders_count: 0, total_spent: 0, last_order_at: null, city: null } as Stats)
    s.orders_count += 1
    // Total spent = paid, non-cancelled orders.
    if (o.payment_status === 'paid' && o.status !== 'cancelled') {
      s.total_spent += Number(o.total) || 0
    }
    if (!s.last_order_at || new Date(o.created_at) > new Date(s.last_order_at)) {
      s.last_order_at = o.created_at
    }
    if (!s.city && o.delivery_city) s.city = o.delivery_city
    stats.set(o.user_id, s)
  }

  const customers = (profilesRes.data ?? [])
    .map((p) => {
      const s = stats.get(p.id)
      return {
        ...p,
        orders_count: s?.orders_count ?? 0,
        total_spent: s?.total_spent ?? 0,
        last_order_at: s?.last_order_at ?? null,
        // Profile city is the customer's own value; fall back to the latest
        // order's delivery city for profiles that have not set one yet.
        city: (p.city && p.city.trim()) || s?.city || null,
      }
    })
    .sort((a, b) => {
      if (a.last_order_at && b.last_order_at) {
        return new Date(b.last_order_at).getTime() - new Date(a.last_order_at).getTime()
      }
      if (a.last_order_at) return -1
      if (b.last_order_at) return 1
      return new Date(b.created_at ?? 0).getTime() - new Date(a.created_at ?? 0).getTime()
    })

  return NextResponse.json(customers)
}
