import { redirect } from "next/navigation"
import { verifyAdmin } from "@/lib/admin-api"
import { countFailedCheckouts, getAdminOrders } from "@/lib/admin-orders"
import OrdersClient from "./orders-client"

export const dynamic = "force-dynamic"

export default async function AdminOrdersPage() {
  const auth = await verifyAdmin()
  if (auth.error) redirect("/auth/login?error=Please%20sign%20in%20as%20an%20admin")

  // Rendered on the server so the first paint already has the order list.
  const [orders, failedCount] = await Promise.all([getAdminOrders(), countFailedCheckouts()])
  return <OrdersClient initialOrders={orders} initialFailedCount={failedCount} />
}
