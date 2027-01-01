import { createAdminClient } from '@/lib/supabase/admin'

export interface AdminOrder {
  id: string
  user_id: string
  order_number: string
  total: number
  subtotal: number
  discount: number
  status: string
  payment_status: string
  created_at: string
  updated_at?: string | null
  delivery_address?: string | null
  delivery_city?: string | null
  delivery_pincode?: string | null
  delivery_phone?: string | null
  delivery_mode?: string | null
  razorpay_payment_id?: string | null
  customer: {
    full_name: string | null
    email: string | null
    phone: string | null
    address?: string | null
    city?: string | null
  } | null
}

/**
 * The admin order list: every order whose payment was captured, newest first.
 * Rows with no captured payment are hidden at creation and are not orders here.
 */
export async function getAdminOrders(): Promise<AdminOrder[]> {
  const supabase = createAdminClient()

  const { data: orders, error } = await supabase
    .from('orders')
    .select('*')
    .neq('admin_hidden', true)
    .order('created_at', { ascending: false })

  if (error) {
    throw new Error(error.message)
  }

  // Fetch profiles for all unique user_ids
  const userIds = [...new Set((orders ?? []).map((o) => o.user_id))]
  const { data: profiles } = await supabase
    .from('profiles')
    .select('id, full_name, email, phone, address, city')
    .in('id', userIds)

  const profileMap = new Map(
    (profiles ?? []).map((p) => [p.id, p]),
  )

  const enriched = (orders ?? []).map((order) => ({
    ...order,
    customer: profileMap.get(order.user_id) ?? null,
  }))

  return enriched
}




/**
 * Checkouts whose payment was never captured. They are not orders and stay out
 * of every list and count; this is the diagnostic view behind the Failed filter.
 */
export async function getFailedCheckouts(): Promise<AdminOrder[]> {
  const supabase = createAdminClient()
  const { data, error } = await supabase
    .from('orders')
    .select('*')
    .neq('payment_status', 'paid')
    .order('created_at', { ascending: false })
    .limit(100)

  if (error) throw new Error(error.message)

  const userIds = [...new Set((data ?? []).map((o) => o.user_id))]
  const { data: profiles } = await supabase
    .from('profiles')
    .select('id, full_name, email, phone, address, city')
    .in('id', userIds)

  const profileMap = new Map((profiles ?? []).map((p) => [p.id, p]))
  return (data ?? []).map((order) => ({ ...order, customer: profileMap.get(order.user_id) ?? null })) as AdminOrder[]
}

export async function countFailedCheckouts(): Promise<number> {
  const supabase = createAdminClient()
  const { count } = await supabase
    .from('orders')
    .select('id', { count: 'exact', head: true })
    .neq('payment_status', 'paid')
  return count ?? 0
}
