import { createAdminClient } from '@/lib/supabase/admin'

/**
 * Server-side reads for the admin screens.
 *
 * Every screen renders its first paint from here and the API routes use the same
 * functions, so there is one definition of each query and the browser never has
 * to fetch what the server already had.
 */

export async function getAdminProducts() {
  const supabase = createAdminClient()
  const { data, error } = await supabase.from('products').select('*').order('name')
  if (error) throw new Error(error.message)
  return data ?? []
}

export type AdminProduct = Awaited<ReturnType<typeof getAdminProducts>>[number]

export async function getAdminCustomers() {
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

  if (profilesRes.error) throw new Error(profilesRes.error.message)
  if (ordersRes.error) throw new Error(ordersRes.error.message)

  type Stats = {
    orders_count: number
    total_spent: number
    last_order_at: string | null
    city: string | null
  }
  const stats = new Map<string, Stats>()
  for (const o of ordersRes.data ?? []) {
    const s = stats.get(o.user_id) ?? ({ orders_count: 0, total_spent: 0, last_order_at: null, city: null } as Stats)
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

  return (profilesRes.data ?? [])
    .map((p) => {
      const s = stats.get(p.id)
      return {
        ...p,
        orders_count: s?.orders_count ?? 0,
        total_spent: s?.total_spent ?? 0,
        last_order_at: s?.last_order_at ?? null,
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
}

export type AdminCustomer = Awaited<ReturnType<typeof getAdminCustomers>>[number]

export async function getAdminEnquiries() {
  const supabase = createAdminClient()
  const { data, error } = await supabase
    .from('export_enquiries')
    .select('*')
    .order('created_at', { ascending: false })
  if (error) throw new Error(error.message)
  return data ?? []
}

export type AdminEnquiry = Awaited<ReturnType<typeof getAdminEnquiries>>[number]

export async function getAdminSiteSettings() {
  const supabase = createAdminClient()
  const { data, error } = await supabase.from('site_settings').select('*').limit(1).single()
  if (error) throw new Error(error.message)
  return data
}

export type AdminSiteSettings = Awaited<ReturnType<typeof getAdminSiteSettings>>

export async function getAdminOrderDetail(orderId: string) {
  const supabase = createAdminClient()

  const { data: order, error } = await supabase.from('orders').select('*').eq('id', orderId).single()
  if (error || !order) return null

  const { data: items } = await supabase.from('order_items').select('*').eq('order_id', orderId)
  const { data: profile } = await supabase
    .from('profiles')
    .select('id, full_name, email, phone, address, city, business_name, gst_number')
    .eq('id', order.user_id)
    .single()

  return {
    ...order,
    order_items: (items ?? []).map((item) => ({
      ...item,
      pricing_unit: (order.items ?? []).find(
        (s: { product_id: string }) => s.product_id === item.product_id,
      )?.pricing_unit,
    })),
    customer: profile ?? null,
  }
}

export type AdminOrderDetail = NonNullable<Awaited<ReturnType<typeof getAdminOrderDetail>>>
