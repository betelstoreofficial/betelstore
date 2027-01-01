"use client"

import { useCallback, useEffect, useState } from "react"
import { Bell, BellRing, Loader2, Smartphone } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { VAPID_PUBLIC_KEY } from "@/lib/push-public"

type AlertState = "loading" | "unsupported" | "ios-install" | "denied" | "off" | "on"

type OrderAlertsProps = {
  variant?: "icon" | "banner"
}

function applicationServerKey(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/")
  const raw = atob(base64)
  const bytes = new Uint8Array(new ArrayBuffer(raw.length))
  for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i)
  return bytes
}

function isIOSDevice(): boolean {
  if (typeof navigator === "undefined") return false
  const ua = navigator.userAgent
  const iOS = /iPad|iPhone|iPod/.test(ua)
  const iPadOS = navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1
  return iOS || iPadOS
}

function isStandaloneApp(): boolean {
  if (typeof window === "undefined") return false
  const displayMode = window.matchMedia("(display-mode: standalone)").matches
  const legacy = (navigator as Navigator & { standalone?: boolean }).standalone === true
  return displayMode || legacy
}

async function saveSubscription(subscription: PushSubscription): Promise<boolean> {
  const response = await fetch("/api/admin/push", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(subscription.toJSON()),
  })
  return response.ok
}

export function OrderAlerts({ variant = "icon" }: OrderAlertsProps) {
  const [state, setState] = useState<AlertState>("loading")
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let cancelled = false

    const detect = async () => {
      if (typeof window === "undefined") return
      if (!("serviceWorker" in navigator)) {
        if (!cancelled) setState("unsupported")
        return
      }
      if (isIOSDevice() && !isStandaloneApp()) {
        if (!cancelled) setState("ios-install")
        return
      }
      if (!("PushManager" in window) || typeof Notification === "undefined") {
        if (!cancelled) setState("unsupported")
        return
      }
      if (Notification.permission === "denied") {
        if (!cancelled) setState("denied")
        return
      }
      try {
        const registration = await navigator.serviceWorker.getRegistration()
        const subscription = registration ? await registration.pushManager.getSubscription() : null
        if (subscription) {
          await saveSubscription(subscription).catch(() => false)
          if (!cancelled) setState("on")
          return
        }
      } catch {
        /* fall through to the off state */
      }
      if (!cancelled) setState("off")
    }

    detect()
    return () => {
      cancelled = true
    }
  }, [])

  const enable = useCallback(async () => {
    setBusy(true)
    try {
      const permission = await Notification.requestPermission()
      if (permission !== "granted") {
        setState(permission === "denied" ? "denied" : "off")
        if (permission === "denied") {
          toast.error("Notifications are blocked for this site in your phone settings")
        }
        return
      }

      const registration = await navigator.serviceWorker.register("/sw.js")
      await navigator.serviceWorker.ready
      const existing = await registration.pushManager.getSubscription()
      const subscription =
        existing ??
        (await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: applicationServerKey(VAPID_PUBLIC_KEY),
        }))

      const saved = await saveSubscription(subscription)
      if (!saved) throw new Error("Could not save the subscription")

      setState("on")
      toast.success("Order alerts are on for this phone")
    } catch (error) {
      console.error(error)
      toast.error("Could not turn on alerts. Please try again.")
    } finally {
      setBusy(false)
    }
  }, [])

  const disable = useCallback(async () => {
    setBusy(true)
    try {
      const registration = await navigator.serviceWorker.getRegistration()
      const subscription = registration ? await registration.pushManager.getSubscription() : null
      if (subscription) {
        await fetch("/api/admin/push", {
          method: "DELETE",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ endpoint: subscription.endpoint }),
        }).catch(() => undefined)
        await subscription.unsubscribe()
      }
      setState("off")
      toast.success("Order alerts are off for this phone")
    } catch (error) {
      console.error(error)
      toast.error("Could not turn off alerts. Please try again.")
    } finally {
      setBusy(false)
    }
  }, [])

  const sendTest = useCallback(async () => {
    setBusy(true)
    try {
      const response = await fetch("/api/admin/push/test", { method: "POST" })
      const result = (await response.json()) as { sent?: number }
      if (response.ok && (result.sent ?? 0) > 0) {
        toast.success("Test alert sent. Check your phone.")
      } else {
        toast.error("The test alert could not be delivered to this device")
      }
    } catch {
      toast.error("The test alert could not be sent")
    } finally {
      setBusy(false)
    }
  }, [])

  const trigger =
    variant === "banner" ? (
      state === "off" || state === "denied" || state === "ios-install" ? (
        <Card className="border-primary/25 bg-primary/5 shadow-none">
          <CardContent className="flex items-center gap-3 p-3">
            <Smartphone className="h-5 w-5 shrink-0 text-primary" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">Turn on order alerts</p>
              <p className="text-xs text-muted-foreground">
                Get a notification on this phone when a new order comes in.
              </p>
            </div>
            <Button size="sm" onClick={() => setOpen(true)}>
              Set up
            </Button>
          </CardContent>
        </Card>
      ) : null
    ) : (
      <Button
        variant="ghost"
        size="icon"
        aria-label="Order alerts"
        onClick={() => setOpen(true)}
        className="relative"
      >
        {state === "on" ? <BellRing className="h-4 w-4" /> : <Bell className="h-4 w-4" />}
        {state !== "on" && state !== "loading" ? (
          <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-destructive" />
        ) : null}
      </Button>
    )

  return (
    <>
      {trigger}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Order alerts</DialogTitle>
            <DialogDescription>
              {state === "on"
                ? "This phone gets a notification whenever a new order comes in, even when the admin panel is closed."
                : state === "ios-install"
                  ? "On iPhone, alerts only work for the admin added to your Home Screen."
                  : state === "denied"
                    ? "Notifications are blocked for this site, so alerts cannot reach this phone yet."
                    : state === "unsupported"
                      ? "This browser cannot show notifications."
                      : "Get a notification on this phone when a new order comes in."}
            </DialogDescription>
          </DialogHeader>

          {state === "loading" ? (
            <div className="flex items-center gap-2 py-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Checking this phone…
            </div>
          ) : null}

          {state === "ios-install" ? (
            <ol className="list-decimal space-y-2 pl-5 text-sm">
              <li>Open thebetelstore.com/admin in Safari.</li>
              <li>Tap the Share button, then Add to Home Screen.</li>
              <li>Open Betel Admin from the Home Screen.</li>
              <li>Tap the bell and choose Enable alerts.</li>
            </ol>
          ) : null}

          {state === "denied" ? (
            <p className="text-sm text-muted-foreground">
              Open your phone settings, allow notifications for Betel Admin, then come back
              and tap Enable alerts.
            </p>
          ) : null}

          {state === "unsupported" ? (
            <p className="text-sm text-muted-foreground">
              Open the admin on your phone: on iPhone use Safari and add it to the Home
              Screen, on Android use Chrome.
            </p>
          ) : null}

          <DialogFooter className="flex-row justify-end gap-2">
            {state === "on" ? (
              <>
                <Button variant="outline" size="sm" onClick={disable} disabled={busy}>
                  Turn off
                </Button>
                <Button size="sm" onClick={sendTest} disabled={busy}>
                  {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                  Send test alert
                </Button>
              </>
            ) : null}
            {state === "off" || state === "denied" ? (
              <Button size="sm" onClick={enable} disabled={busy}>
                {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                Enable alerts
              </Button>
            ) : null}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
