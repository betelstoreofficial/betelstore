"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { ArrowLeft, ClipboardList, Home, Package, Settings, Store, Users } from "lucide-react"
import { OrderAlerts } from "@/components/order-alerts"
import { cn } from "@/lib/utils"

type Section = {
  key: string
  label: string
  icon: typeof Home
  pages: { href: string; label: string }[]
}

const sections: Section[] = [
  { key: "home", label: "Home", icon: Home, pages: [{ href: "/admin", label: "Home" }] },
  { key: "orders", label: "Orders", icon: ClipboardList, pages: [{ href: "/admin/orders", label: "Orders" }] },
  {
    key: "catalogue",
    label: "Catalogue",
    icon: Package,
    pages: [
      { href: "/admin/products", label: "Products" },
      { href: "/admin/mandi-rates", label: "Daily rates" },
    ],
  },
  {
    key: "people",
    label: "People",
    icon: Users,
    pages: [
      { href: "/admin/customers", label: "Customers" },
      { href: "/admin/enquiries", label: "Enquiries" },
    ],
  },
  { key: "settings", label: "Settings", icon: Settings, pages: [{ href: "/admin/site-settings", label: "Settings" }] },
]

function isPage(pathname: string, href: string) {
  return href === "/admin" ? pathname === "/admin" : pathname.startsWith(href)
}

function current(pathname: string) {
  for (const section of sections) {
    const page = section.pages.find((item) => isPage(pathname, item.href))
    if (page) return { section, page }
  }
  return { section: sections[0], page: sections[0].pages[0] }
}

export default function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const { section, page } = current(pathname)

  return (
    <div className="admin-app min-h-screen md:flex">
      <aside className="hidden shrink-0 border-r border-[var(--adm-line)] bg-white md:sticky md:top-0 md:flex md:h-screen md:w-52 md:flex-col md:overflow-y-auto">
        <div className="flex items-center gap-2 px-3 py-4">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--adm-green)] text-[11px] font-bold text-white">
            B
          </span>
          <span className="adm-title">Betel Admin</span>
        </div>
        <nav className="flex-1 px-2 pb-4">
          {sections.map((item) => (
            <div key={item.key} className="mb-0.5">
              <Link
                prefetch
                href={item.pages[0].href}
                className={cn(
                  "flex items-center gap-2 rounded-lg px-2 py-2 text-[13px] font-medium",
                  item.key === section.key ? "bg-[#edf4ed] text-[var(--adm-green)]" : "text-[var(--adm-ink-2)] hover:bg-[#f3f5f1]",
                )}
              >
                <item.icon className="h-4 w-4" />
                {item.label}
              </Link>
              {item.pages.length > 1 && (
                <div className="mt-0.5 flex flex-col">
                  {item.pages.map((sub) => (
                    <Link
                      prefetch
                      key={sub.href}
                      href={sub.href}
                      className={cn(
                        "rounded-md py-1 pl-8 pr-2 text-[12px]",
                        isPage(pathname, sub.href) ? "font-semibold text-[var(--adm-ink)]" : "text-[var(--adm-ink-2)]",
                      )}
                    >
                      {sub.label}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          ))}
        </nav>
        <div className="border-t border-[var(--adm-line)] px-2 py-2">
          <Link
            prefetch
            href="/"
            className="flex items-center gap-2 rounded-lg px-2 py-2 text-[13px] font-medium text-[var(--adm-ink-2)] hover:bg-[#f3f5f1]"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to store
          </Link>
        </div>
      </aside>

      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b border-[var(--adm-line)] bg-white/95 px-3 backdrop-blur md:px-6">
          <span className="adm-title flex-1">{page.label}</span>
          <Link
            prefetch
            href="/"
            aria-label="Back to store"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--adm-ink-2)] md:hidden"
          >
            <Store className="h-5 w-5" />
          </Link>
          <OrderAlerts />
        </header>

        {section.pages.length > 1 && (
          <div className="flex border-b border-[var(--adm-line)] bg-white px-2 py-1.5 md:hidden">
            {section.pages.map((sub) => (
              <div key={sub.href} className="min-w-0 flex-1 px-1">
                <Link
                  prefetch
                  href={sub.href}
                  className={cn(
                    "flex min-h-[44px] w-full items-center justify-center rounded-lg text-center text-[12px] font-medium",
                    isPage(pathname, sub.href) ? "bg-[#edf4ed] text-[var(--adm-green)]" : "text-[var(--adm-ink-2)]",
                  )}
                >
                  {sub.label}
                </Link>
              </div>
            ))}
          </div>
        )}

        <main className="adm-main min-w-0 flex-1 px-3 py-3 md:px-6 md:py-5">{children}</main>
      </div>

      <nav className="adm-bottom-nav fixed inset-x-0 bottom-0 z-20 flex border-t border-[var(--adm-line)] bg-white md:hidden">
        {sections.map((item) => (
          <Link
            prefetch
            key={item.key}
            href={item.pages[0].href}
            className={cn(
              "flex min-h-[56px] flex-1 flex-col items-center justify-center gap-1 pt-2 pb-1.5",
              item.key === section.key ? "text-[var(--adm-green)]" : "text-[var(--adm-ink-2)]",
            )}
          >
            <item.icon className="h-5 w-5" />
            <span className="text-[10px] font-medium leading-none">{item.label}</span>
          </Link>
        ))}
      </nav>
    </div>
  )
}
