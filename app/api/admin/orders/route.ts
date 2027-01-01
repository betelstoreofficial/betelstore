import { NextRequest, NextResponse } from 'next/server'
import { verifyAdmin } from '@/lib/admin-api'
import { createAdminClient } from '@/lib/supabase/admin'
import { sendOrderStatusUpdateToUser } from '@/lib/email'
import { getAdminOrders, getFailedCheckouts } from '@/lib/admin-orders'

export async function GET(request: NextRequest) {
  const auth = await verifyAdmin()
  if (auth.error) return auth.error

  try {
    const params = new URL(request.url).searchParams
    if (params.get('failed') === '1') return NextResponse.json(await getFailedCheckouts())

    const orders = await getAdminOrders()
    const status = params.get('status')
    return NextResponse.json(status && status !== 'all' ? orders.filter((o) => o.status === status) : orders)
  } catch (error) {
    console.error('Failed to load orders:', error)
    return NextResponse.json({ error: 'Failed to load orders' }, { status: 500 })
  }
}

export async function PATCH(request: NextRequest) {
  const auth = await verifyAdmin()
  if (auth.error) return auth.error

  const supabase = createAdminClient()
  const body = await request.json()

  if (!body.id || !body.status) {
    return NextResponse.json({ error: 'Order id and status required' }, { status: 400 })
  }

  const { data, error } = await supabase
    .from('orders')
    .update({ status: body.status, updated_at: new Date().toISOString() })
    .eq('id', body.id)
    .select()
    .single()

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  // Send status update email to user (non-blocking)
  if (data) {
    const { data: profile } = await supabase
      .from('profiles')
      .select('email, full_name')
      .eq('id', data.user_id)
      .single()

    if (profile?.email) {
      sendOrderStatusUpdateToUser(
        profile.email,
        profile.full_name,
        data.order_number,
        body.status
      ).catch(err => console.error('Failed to send status update email:', err))
    }
  }

  return NextResponse.json(data)
}

export async function DELETE(request: NextRequest) {
  const auth = await verifyAdmin()
  if (auth.error) return auth.error

  const supabase = createAdminClient()
  const body = await request.json()
  const ids: string[] = Array.isArray(body.ids) ? body.ids : [body.id].filter(Boolean)

  if (ids.length === 0) {
    return NextResponse.json({ error: 'Order id(s) required' }, { status: 400 })
  }

  // Soft delete — hide from admin listing, keep in DB
  const { error } = await supabase
    .from('orders')
    .update({ admin_hidden: true })
    .in('id', ids)

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ hidden: ids.length })
}
