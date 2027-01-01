import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'

/**
 * Closes abandoned checkouts.
 *
 * A row whose payment was never captured is not an order. It is already hidden
 * from the admin when it is created; after 24 hours with no payment it is closed
 * as cancelled so the books stay clean. The row itself is kept for debugging, and
 * if a payment ever lands the verify route still marks it paid and unhides it.
 *
 * Runs from the Vercel cron in vercel.json. A manual call needs the same bearer.
 */
export async function GET(request: Request) {
  // Only Vercel's scheduler (or a caller holding the secret) may run this.
  const secret = process.env.CRON_SECRET
  const isScheduler = Boolean(request.headers.get('x-vercel-cron'))
  const hasSecret = Boolean(secret) && request.headers.get('authorization') === `Bearer ${secret}`
  if (!isScheduler && !hasSecret) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabase = createAdminClient()
  const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()

  const { data, error } = await supabase
    .from('orders')
    .update({ status: 'cancelled', admin_hidden: true })
    .eq('payment_status', 'pending')
    .neq('status', 'cancelled')
    .lt('created_at', cutoff)
    .select('id')

  if (error) {
    console.error('Failed to close abandoned checkouts:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ closed: data?.length ?? 0, cutoff })
}
