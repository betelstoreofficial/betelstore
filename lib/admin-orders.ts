import { createAdminClient } from '@/lib/supabase/admin'

/**
 * The admin order list: every order whose payment was captured, newest first.
 * Rows with no captured payment are hidden at creation and are not orders here.
 */
export async function getAdminOrders() {
  const auth = await verifyAdmin()
  if (auth.error) return auth.error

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

export type AdminOrder = Awaited<ReturnType<typeof getAdminOrders>>[number]


