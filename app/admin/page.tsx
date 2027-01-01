import { redirect } from "next/navigation"
import { verifyAdmin } from "@/lib/admin-api"
import { getAdminStats } from "@/lib/admin-stats"
import DashboardClient from "./dashboard-client"

export const dynamic = "force-dynamic"

export default async function AdminHomePage() {
  const auth = await verifyAdmin()
  if (auth.error) redirect("/auth/login?error=Please%20sign%20in%20as%20an%20admin")

  // Rendered on the server so the first paint has today's numbers already in it.
  const stats = await getAdminStats()
  return <DashboardClient initialStats={stats} />
}
