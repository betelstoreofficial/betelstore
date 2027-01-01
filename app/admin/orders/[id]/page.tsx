import { notFound, redirect } from "next/navigation"
import { verifyAdmin } from "@/lib/admin-api"
import { getAdminOrderDetail } from "@/lib/admin-data"
import type { OrderDetailData } from "@/components/admin/order-detail"
import OrderView from "./order-view"

export const dynamic = "force-dynamic"

export default async function AdminOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const auth = await verifyAdmin()
  if (auth.error) redirect("/auth/login?error=Please%20sign%20in%20as%20an%20admin")

  const { id } = await params
  // Rendered on the server: the order is on screen with the first paint.
  const order = await getAdminOrderDetail(id)
  if (!order) notFound()

  return <OrderView initialOrder={order as unknown as OrderDetailData} />
}
