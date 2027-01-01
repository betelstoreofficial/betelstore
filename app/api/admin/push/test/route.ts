import { NextResponse } from 'next/server'
import { verifyAdmin } from '@/lib/admin-api'
import { notifyAdminSubscribers } from '@/lib/push'

/** Send a test alert to every subscribed device, so the owner can confirm. */
export async function POST() {
  const auth = await verifyAdmin()
  if (auth.error) return auth.error

  const result = await notifyAdminSubscribers({
    title: 'Test alert from Betel Admin',
    body: 'Order alerts are working on this phone. You will get this for every new order.',
    url: '/admin/orders',
    tag: 'admin-test',
  })

  return NextResponse.json({ ok: result.sent > 0, ...result })
}
