import { NextRequest, NextResponse } from 'next/server'
import { verifyAdmin } from '@/lib/admin-api'
import { createAdminClient } from '@/lib/supabase/admin'

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await verifyAdmin()
  if (auth.error) return auth.error

  const { id } = await params
  const supabase = createAdminClient()

  const [profileRes, ordersRes] = await Promise.all([
    supabase
      .from('profiles')
      .select('id, full_name, business_name, email, phone, gst_number, address, city, created_at')
      .eq('id', id)
      .single(),
    supabase
      .from('orders')
      .select('id, order_number, total, status, payment_status, created_at, delivery_address, delivery_city, delivery_pincode')
      .eq('user_id', id)
      .neq('admin_hidden', true)
      .order('created_at', { ascending: false }),
  ])

  if (profileRes.error || !profileRes.data) {
    return NextResponse.json({ error: 'Customer not found' }, { status: 404 })
  }
  if (ordersRes.error) {
    return NextResponse.json({ error: ordersRes.error.message }, { status: 500 })
  }

  return NextResponse.json({
    profile: profileRes.data,
    orders: ordersRes.data ?? [],
  })
}
