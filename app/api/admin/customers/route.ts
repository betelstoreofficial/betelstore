import { NextResponse } from 'next/server'
import { verifyAdmin } from '@/lib/admin-api'
import { getAdminCustomers } from '@/lib/admin-data'

/** Admin customer list: profiles with order stats, newest activity first. */
export async function GET() {
  const auth = await verifyAdmin()
  if (auth.error) return auth.error

  try {
    return NextResponse.json(await getAdminCustomers())
  } catch (error) {
    console.error('[admin/customers] GET failed:', error)
    return NextResponse.json({ error: 'Failed to load' }, { status: 500 })
  }
}
