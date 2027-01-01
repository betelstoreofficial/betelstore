import { redirect } from "next/navigation"
import { verifyAdmin } from "@/lib/admin-api"
import { getAdminSiteSettings } from "@/lib/admin-data"
import SettingsClient from "./settings-client"

export const dynamic = "force-dynamic"

export default async function Page() {
  const auth = await verifyAdmin()
  if (auth.error) redirect("/auth/login?error=Please%20sign%20in%20as%20an%20admin")

  // Rendered on the server so the first paint already has this screen's data.
  const data = await getAdminSiteSettings()
  return <SettingsClient initialSettings={data as Parameters<typeof SettingsClient>[0]["initialSettings"]} />
}
