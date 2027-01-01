import { NextRequest, NextResponse } from 'next/server'
import { verifyAdmin } from '@/lib/admin-api'
import { getAdminOrderDetail } from '@/lib/admin-data'

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ orderId: string }> },
) {
  const auth = await verifyAdmin()
  if (auth.error) return auth.error

  const { orderId } = await params
  const order = await getAdminOrderDetail(orderId)
  if (!order) return NextResponse.json({ error: 'Order not found' }, { status: 404 })
  return NextResponse.json(order)
}
