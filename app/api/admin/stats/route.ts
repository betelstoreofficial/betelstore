import { NextResponse } from 'next/server'
import { verifyAdmin } from '@/lib/admin-api'
import { getAdminStats } from '@/lib/admin-stats'

/** Same numbers the Home screen renders on the server. */
export async function GET() {
  const auth = await verifyAdmin()
  if (auth.error) return auth.error

  try {
    return NextResponse.json(await getAdminStats())
  } catch (error) {
    console.error('Failed to load dashboard stats:', error)
    return NextResponse.json({ error: 'Failed to load stats' }, { status: 500 })
  }
}
