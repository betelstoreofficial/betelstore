import type { Metadata, Viewport } from "next"
import { Inter, Space_Grotesk } from "next/font/google"
import { CartProvider } from "@/lib/cart-context"
import { AuthProvider } from "@/lib/auth-context"
import { NavWrapper } from "@/components/nav-wrapper"
import { MainWrapper } from "@/components/main-wrapper"
import { Toaster } from "@/components/ui/sonner"
import "./globals.css"

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" })
const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-space-grotesk",
})

export const metadata: Metadata = {
  metadataBase: new URL("https://thebetelstore.com"),
  alternates: { canonical: "/" },
  title: "The Betel Store - Premium Betel Leaf B2B Marketplace | Paan Leaves Wholesale India",
  description:
    "India's trusted B2B wholesale marketplace for premium betel leaves (paan patta). Real-time mandi rates, bulk discounts, and fast delivery across India.",
  keywords: [
    "betel leaves wholesale",
    "paan patta wholesale",
    "betel leaf supplier India",
    "bulk betel leaves",
    "B2B paan marketplace",
    "mandi rates betel",
    "wholesale paan leaves online",
    "fresh betel leaves delivery",
  ],
  openGraph: {
    title: "The Betel Store - Premium Betel Leaf B2B Marketplace",
    description:
      "Source premium betel leaves at wholesale prices. Real-time mandi rates, bulk discounts, and fast delivery across India.",
    type: "website",
    locale: "en_IN",
    siteName: "The Betel Store",
  },
  twitter: {
    card: "summary_large_image",
    title: "The Betel Store - Premium Betel Leaf B2B Marketplace",
    description:
      "Source premium betel leaves at wholesale prices. Real-time mandi rates, bulk discounts, and fast delivery across India.",
  },
  icons: {
    icon: [
      { url: "/favicon-16x16.png", sizes: "16x16", type: "image/png" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
    ],
    apple: "/apple-touch-icon.png",
  },
  manifest: "/site.webmanifest",
}

export const viewport: Viewport = {
  themeColor: "#1a5c2a",
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  userScalable: true,
  viewportFit: "cover",
}

const orgJsonLd = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: "The Betel Store",
  url: "https://thebetelstore.com/",
  email: "info@thebetelstore.com",
  telephone: "+91 8401603903",
  address: {
    "@type": "PostalAddress",
    addressLocality: "Kalupur, Ahmedabad",
    addressRegion: "GJ",
    addressCountry: "IN",
  },
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" className={`${inter.variable} ${spaceGrotesk.variable}`}>
      <body className="font-sans antialiased">
        <AuthProvider>
          <CartProvider>
            <NavWrapper />
            <MainWrapper>{children}</MainWrapper>
            <Toaster />
            <script
              type="application/ld+json"
              dangerouslySetInnerHTML={{ __html: JSON.stringify(orgJsonLd) }}
            />
          </CartProvider>
        </AuthProvider>
      </body>
    </html>
  )
}
