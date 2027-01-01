"use client"

import { useState, useEffect, type ComponentProps } from "react"
import { Minus, Plus, Trash2, ShoppingCart, ArrowLeft, Leaf, Loader2, Truck, Check } from "lucide-react"
import Image from "next/image"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Separator } from "@/components/ui/separator"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { useCart } from "@/lib/cart-context"
import { useAuth } from "@/lib/auth-context"
import { createOrder, verifyPayment } from "@/lib/db"
import { proxyImageUrl } from "@/lib/utils"
import { normalizePhone, validateDeliveryDetails, type DeliveryDetails, type DeliveryField } from "@/lib/delivery"
import {
  DELIVERY_COUNTRIES,
  DELIVERY_MODE_INFO,
  DELIVERY_MODES,
  deliveryModeLine,
  isIndia,
  zoneFromPincode,
  type DeliveryMode,
} from "@/lib/delivery-zones"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

import { packagingDescription, quantityRules, linePricing, validQuantity } from "@/lib/product-units"

function DeliveryInput({
  id,
  label,
  value,
  onChange,
  onBlur,
  error,
  placeholder,
  autoComplete,
  type = "text",
  inputMode,
}: {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  onBlur: () => void
  error?: string
  placeholder?: string
  autoComplete?: string
  type?: ComponentProps<typeof Input>["type"]
  inputMode?: ComponentProps<typeof Input>["inputMode"]
}) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id} className="text-xs">
        {label}
      </Label>
      <Input
        id={id}
        type={type}
        inputMode={inputMode}
        autoComplete={autoComplete}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-error` : undefined}
      />
      {error && (
        <p id={`${id}-error`} className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}

export default function CartPage() {
  const { items, updateQuantity, removeItem, clearCart, subtotal, discount, total } = useCart()
  const { user, loading: authLoading } = useAuth()
  const router = useRouter()
  const [placing, setPlacing] = useState(false)
  const [deleteItemId, setDeleteItemId] = useState<string | null>(null)
  const [showClearConfirm, setShowClearConfirm] = useState(false)
  const [deliveryForm, setDeliveryForm] = useState<DeliveryDetails>({
    address: "",
    city: "",
    pincode: "",
    phone: "",
    country: "India",
  })
  const [deliveryTouched, setDeliveryTouched] = useState<Partial<Record<DeliveryField, boolean>>>({})
  // The customer's own pick, when they disagree with what the pincode suggests.
  const [modeOverride, setModeOverride] = useState<DeliveryMode | null>(null)
  const [showModePicker, setShowModePicker] = useState(false)

  const deliveryValidation = validateDeliveryDetails(deliveryForm)
  const deliveryComplete = Object.keys(deliveryValidation.errors).length === 0
  const outsideIndia = !isIndia(deliveryForm.country)
  const suggestedMode = zoneFromPincode(deliveryForm.pincode)
  const deliveryMode = modeOverride ?? suggestedMode
  const pincodeReady = /^\d{6}$/.test(deliveryForm.pincode)

  // Prefill what the account already knows, without overwriting anything typed here.
  useEffect(() => {
    if (!user) return
    const savedAddress = user.user_metadata?.address ?? ""
    const savedPhone = user.user_metadata?.phone ?? ""
    if (!savedAddress && !savedPhone) return
    setDeliveryForm((form) => ({
      ...form,
      address: form.address || savedAddress,
      phone: form.phone || normalizePhone(savedPhone),
    }))
  }, [user])

  function deliveryError(field: DeliveryField): string | undefined {
    const message = deliveryValidation.errors[field]
    if (!message) return undefined
    if (!deliveryTouched[field] && !deliveryForm[field]) return undefined
    return message
  }

  function loadRazorpayScript(): Promise<void> {
    return new Promise((resolve, reject) => {
      if (document.querySelector('script[src="https://checkout.razorpay.com/v1/checkout.js"]')) {
        resolve()
        return
      }
      const script = document.createElement("script")
      script.src = "https://checkout.razorpay.com/v1/checkout.js"
      script.onload = () => resolve()
      script.onerror = () => reject(new Error("Failed to load Razorpay SDK"))
      document.body.appendChild(script)
    })
  }

  async function handlePlaceOrder() {
    if (authLoading) {
      toast.info("Please wait, checking authentication...")
      return
    }
    if (!user) {
      toast.info("Please sign in to place your order")
      router.push("/auth/login?redirectTo=/cart")
      return
    }

    if (items.length === 0) return
    if (items.some(i => !validQuantity(i.product, i.quantity))) {
      toast.error("Check quantities: Calcutta minimum 1 bharti; others minimum 100 leaves in steps of 50.")
      return
    }

    if (!deliveryComplete) {
      setDeliveryTouched({ address: true, city: true, pincode: true, phone: true })
      return
    }

    if (outsideIndia) {
      toast.info("Export orders need a confirmed freight and availability quote")
      return
    }

    setPlacing(true)
    try {
      const orderItems = items.map((item) => {
        const pricing = linePricing(item.product, item.quantity, item.isBulk)
        return {
          productId: item.product.id,
          productName: item.product.name,
          quantity: item.quantity,
          pricePerUnit: pricing.rate,
          isBulk: pricing.bulk,
        }
      })

      const { orderId, razorpayOrderId, keyId, amount, currency } = await createOrder(
        orderItems,
        subtotal,
        discount,
        total,
        deliveryValidation.value,
        deliveryMode
      )

      await loadRazorpayScript()

      const rzp = new window.Razorpay({
        key: keyId,
        amount,
        currency,
        name: "The Betel Store",
        description: "Order Payment",
        order_id: razorpayOrderId,
        handler: async (response: RazorpayResponse) => {
          try {
            const result = await verifyPayment({
              orderId,
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            })

            if (result.verified) {
              clearCart()
              toast.success("Payment successful!", {
                description: "Your order has been confirmed.",
              })
              router.push("/orders")
            } else {
              toast.error("Payment verification failed", {
                description: "Please contact support.",
              })
            }
          } catch {
            toast.error("Payment verification failed", {
              description: "Please contact support.",
            })
          } finally {
            setPlacing(false)
          }
        },
        modal: {
          ondismiss: async () => {
            setPlacing(false)
            // Cancel the pending order since payment was not completed
            try {
              await fetch("/api/orders/verify", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  orderId,
                  razorpay_order_id: razorpayOrderId,
                  razorpay_payment_id: "",
                  razorpay_signature: "",
                }),
              })
            } catch {}
            toast.info("Payment cancelled", {
              description: "Your order has been cancelled. Please try again when ready.",
            })
          },
        },
        theme: {
          color: "#1a5c2a",
        },
      })

      rzp.open()
    } catch {
      setPlacing(false)
      toast.error("Failed to place order", {
        description: "Something went wrong. Please try again.",
      })
    }
  }

  function handleDeleteConfirm() {
    if (deleteItemId) {
      removeItem(deleteItemId)
      setDeleteItemId(null)
    }
  }

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-6 md:py-10">
        <div className="flex flex-col items-center gap-6 py-20">
          <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-secondary">
            <ShoppingCart className="h-10 w-10 text-muted-foreground" />
          </div>
          <div className="text-center">
            <h1 className="font-[family-name:var(--font-heading)] text-2xl font-bold text-foreground">
              Your cart is empty
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Browse our betel leaf varieties and add items to get started.
            </p>
          </div>
          <Button asChild>
            <Link href="/shop">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Continue Shopping
            </Link>
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 md:py-10">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="font-[family-name:var(--font-heading)] text-2xl font-bold text-foreground md:text-3xl">
            Your Cart
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {items.length} {items.length === 1 ? "item" : "items"}
          </p>
        </div>
        <Button variant="ghost" size="sm" onClick={() => setShowClearConfirm(true)} className="text-destructive hover:text-destructive">
          Clear all
        </Button>
      </div>

      <div className="flex flex-col gap-6 lg:flex-row">
        {/* Cart Items */}
        <div className="flex-1">
          {items.map((item) => {
            const rules = quantityRules(item.product)
            const pricing = linePricing(item.product, item.quantity, item.isBulk)
            const isBulkActive = pricing.bulk
            const effectivePrice = pricing.rate
            const itemTotal = pricing.total
            const step = rules.step

            return (
              <div
                key={item.product.id}
                className="mb-3 rounded-xl border border-border bg-card p-4 transition-all hover:border-primary/20"
              >
                <div className="flex gap-4">
                  {/* Product Image */}
                  <div className="flex h-16 w-16 flex-shrink-0 items-center justify-center overflow-hidden rounded-lg bg-accent/40">
                    {item.product.image_url ? (
                      <Image
                        src={proxyImageUrl(item.product.image_url)!}
                        alt={item.product.name}
                        width={64}
                        height={64}
                        className="h-16 w-16 rounded-lg object-cover"
                      />
                    ) : (
                      <Leaf className="h-8 w-8 text-primary/30" />
                    )}
                  </div>

                  <div className="flex min-w-0 flex-1 flex-col gap-2">
                    <div className="flex items-start justify-between">
                      <div>
                        <h3 className="font-[family-name:var(--font-heading)] text-sm font-bold text-card-foreground">
                          {item.product.name}
                        </h3>
                        <p className="text-xs text-muted-foreground">
                          {item.product.origin} &middot; {item.product.grade}<span className="block">{packagingDescription(item.product)}</span>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setDeleteItemId(item.product.id)}
                        className="cursor-pointer rounded-lg p-2 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive active:bg-destructive/10"
                        aria-label={`Remove ${item.product.name}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <div className="flex items-center rounded-lg border border-border">
                        <button
                          type="button"
                          onClick={() => updateQuantity(item.product.id, Math.max(rules.min, item.quantity - step))}
                          className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-l-lg text-muted-foreground transition-all hover:bg-secondary active:bg-secondary active:scale-95"
                          disabled={item.quantity <= rules.min}
                          aria-label={`Decrease ${item.product.name} quantity`}
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="flex w-12 items-center justify-center text-sm font-semibold text-card-foreground tabular-nums">
                          {item.quantity.toLocaleString("en-IN")}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateQuantity(item.product.id, item.quantity + step)}
                          className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-r-lg text-muted-foreground transition-all hover:bg-secondary active:bg-secondary active:scale-95"
                          aria-label={`Increase ${item.product.name} quantity`}
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <span className="text-xs text-muted-foreground">{rules.unit}</span>

                      <div className="ml-auto text-right">
                        <p className="text-sm font-bold text-card-foreground tabular-nums">
                          {"\u20B9"}{itemTotal.toLocaleString("en-IN")}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {"\u20B9"}{effectivePrice.toLocaleString("en-IN")}/{rules.shortRate}
                        </p>
                      </div>
                    </div>

                    {isBulkActive && (
                      <div className="rounded-lg bg-success/10 px-3 py-1.5 text-[11px] font-medium text-success">
                        Bulk pricing applied - saving {"\u20B9"}
                        {(pricing.discount).toLocaleString("en-IN")}
                      </div>
                    )}


                  </div>
                </div>
              </div>
            )
          })}
        </div>

        {/* Order Summary */}
        <aside className="h-fit rounded-xl border border-border bg-card p-5 shadow-sm lg:w-80">
          <h2 className="font-[family-name:var(--font-heading)] text-lg font-bold text-card-foreground">
            Order Summary
          </h2>

          <div className="mt-4 flex flex-col gap-2.5 text-sm">
            <div className="flex justify-between text-muted-foreground">
              <span>Subtotal</span>
              <span className="tabular-nums">{"\u20B9"}{subtotal.toLocaleString("en-IN")}</span>
            </div>
            {discount > 0 && (
              <div className="flex justify-between text-success">
                <span>Bulk Discount</span>
                <span className="tabular-nums">-{"\u20B9"}{discount.toLocaleString("en-IN")}</span>
              </div>
            )}
            {!outsideIndia && pincodeReady && (
              <div className="flex items-start justify-between gap-3">
                <span className="flex items-start gap-1.5 text-muted-foreground">
                  <Truck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{deliveryModeLine(deliveryMode)}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setShowModePicker(true)}
                  className="shrink-0 text-xs font-medium text-primary hover:underline"
                >
                  Change
                </button>
              </div>
            )}
            <p className="text-muted-foreground">
              Delivery charges are extra, confirmed with you after the order.
            </p>
            <Separator />
            <div className="flex justify-between text-base font-bold text-card-foreground">
              <span>Total</span>
              <span className="tabular-nums">{"\u20B9"}{total.toLocaleString("en-IN")}</span>
            </div>
          </div>

          <Separator className="my-4" />

          {/* Delivery details - snapshotted on the order */}
          <div>
            <h3 className="font-[family-name:var(--font-heading)] text-sm font-bold text-card-foreground">
              Delivery details
            </h3>
            <p className="mt-1 text-xs text-muted-foreground">Where should we deliver this order?</p>

            <div className="mt-3 flex flex-col gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor="delivery-country" className="text-xs">
                  Country
                </Label>
                <select
                  id="delivery-country"
                  value={deliveryForm.country}
                  onChange={(e) => setDeliveryForm({ ...deliveryForm, country: e.target.value })}
                  className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] md:text-sm"
                >
                  {DELIVERY_COUNTRIES.map((country) => (
                    <option key={country} value={country}>
                      {country}
                    </option>
                  ))}
                </select>
              </div>
              <DeliveryInput
                id="delivery-address"
                label="Address"
                value={deliveryForm.address}
                onChange={(value) => setDeliveryForm({ ...deliveryForm, address: value })}
                onBlur={() => setDeliveryTouched((t) => ({ ...t, address: true }))}
                error={deliveryError("address")}
                placeholder="House, street, area"
                autoComplete="street-address"
              />
              <div className="grid grid-cols-2 gap-3">
                <DeliveryInput
                  id="delivery-city"
                  label="City"
                  value={deliveryForm.city}
                  onChange={(value) => {
                    setDeliveryForm({ ...deliveryForm, city: value })
                    setModeOverride(null)
                  }}
                  onBlur={() => setDeliveryTouched((t) => ({ ...t, city: true }))}
                  error={deliveryError("city")}
                  placeholder="Ahmedabad"
                  autoComplete="address-level2"
                />
                <DeliveryInput
                  id="delivery-pincode"
                  label="Pincode"
                  value={deliveryForm.pincode}
                  onChange={(value) => {
                    setDeliveryForm({ ...deliveryForm, pincode: value })
                    setModeOverride(null)
                  }}
                  onBlur={() => setDeliveryTouched((t) => ({ ...t, pincode: true }))}
                  error={deliveryError("pincode")}
                  placeholder="380001"
                  autoComplete="postal-code"
                  inputMode="numeric"
                />
              </div>
              <DeliveryInput
                id="delivery-phone"
                label="Phone"
                value={deliveryForm.phone}
                onChange={(value) => setDeliveryForm({ ...deliveryForm, phone: value })}
                onBlur={() => setDeliveryTouched((t) => ({ ...t, phone: true }))}
                error={deliveryError("phone")}
                placeholder="10-digit number"
                autoComplete="tel"
                type="tel"
                inputMode="tel"
              />
            </div>

            {!user && !authLoading && !deliveryComplete && (
              <p className="mt-3 text-xs text-muted-foreground">
                <Link href="/auth/login?redirectTo=/cart" className="font-medium text-primary hover:underline">
                  Sign in
                </Link>{" "}
                to fill this in from your saved address.
              </p>
            )}
          </div>

          {outsideIndia ? (
            <div className="mt-5 rounded-xl border border-amber-300 bg-amber-50 p-3.5">
              <p className="text-sm font-semibold text-amber-900">
                Export orders need a confirmed freight and availability quote.
              </p>
              <p className="mt-1 text-xs text-amber-800">
                We ship outside India by air cargo. Send an export enquiry and we will confirm freight,
                packing and availability with you first.
              </p>
              <Button asChild size="sm" className="mt-3 w-full">
                <Link href="/export">Send an export enquiry</Link>
              </Button>
            </div>
          ) : (
            <>
              <Button
                className="mt-5 w-full shadow-lg shadow-primary/20"
                size="lg"
                onClick={handlePlaceOrder}
                disabled={placing || !deliveryComplete}
              >
                {placing ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Placing Order...
                  </>
                ) : (
                  "Place Order"
                )}
              </Button>

              {!deliveryComplete && (
                <p className="mt-2 text-center text-xs text-muted-foreground">
                  Add your delivery details to pay.
                </p>
              )}
            </>
          )}

          <Button variant="ghost" className="mt-2 w-full" asChild>
            <Link href="/shop">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Continue Shopping
            </Link>
          </Button>
        </aside>
      </div>

      {/* Clear All Confirmation Dialog */}
      <AlertDialog open={showClearConfirm} onOpenChange={setShowClearConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Clear Cart</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to remove all items from your cart?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => { clearCart(); setShowClearConfirm(false) }} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Clear All
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delivery mode picker */}
      <Dialog open={showModePicker} onOpenChange={setShowModePicker}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Delivery mode</DialogTitle>
            <DialogDescription>
              We picked this from how far your pincode is from our store. Change it if it is wrong.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            {DELIVERY_MODES.map((mode) => {
              const info = DELIVERY_MODE_INFO[mode]
              const active = deliveryMode === mode
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => {
                    setModeOverride(mode)
                    setShowModePicker(false)
                  }}
                  className={
                    "flex items-start justify-between gap-3 rounded-lg border p-3 text-left transition-colors " +
                    (active ? "border-primary bg-primary/5" : "border-border hover:bg-secondary")
                  }
                >
                  <span>
                    <span className="block text-sm font-medium text-card-foreground">{info.label}</span>
                    <span className="block text-xs text-muted-foreground">{info.time}</span>
                  </span>
                  {active && <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />}
                </button>
              )
            })}
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={!!deleteItemId} onOpenChange={(open) => !open && setDeleteItemId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove Item</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to remove this item from your cart?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteConfirm} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
