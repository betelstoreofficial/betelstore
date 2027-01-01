import { redirect } from "next/navigation"
import { verifyAdmin } from "@/lib/admin-api"
import { getAdminEnquiries } from "@/lib/admin-data"
import EnquiriesClient from "./enquiries-client"

export const dynamic = "force-dynamic"

export default async function Page() {
  const auth = await verifyAdmin()
  if (auth.error) redirect("/auth/login?error=Please%20sign%20in%20as%20an%20admin")

  // Rendered on the server so the first paint already has this screen's data.
  const data = await getAdminEnquiries()
  return <EnquiriesClient initialEnquiries={data as Parameters<typeof EnquiriesClient>[0]["initialEnquiries"]} />
}
