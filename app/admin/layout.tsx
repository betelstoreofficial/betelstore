import type { Metadata, Viewport } from "next"
import AdminShell from "@/components/admin-shell"
import "./admin.css"

export const metadata: Metadata = {
  title: "Betel Admin",
  description: "Betel Store orders, catalogue and customers",
  manifest: "/admin.webmanifest",
  appleWebApp: {
    capable: true,
    title: "Betel Admin",
    statusBarStyle: "default",
  },
  icons: {
    apple: "/android-chrome-192x192.png",
  },
}

export const viewport: Viewport = {
  themeColor: "#1a5c2a",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <AdminShell>{children}</AdminShell>
}
