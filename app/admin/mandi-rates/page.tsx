"use client"

import { quantityRules } from "@/lib/product-units"

import { useEffect, useState, useCallback } from "react"
import { Save, TrendingUp, TrendingDown, Minus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { adminFetch, hasAdmin, initialAdmin } from "@/lib/admin-cache"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { inr } from "@/lib/order-display"
import { cn } from "@/lib/utils"
import { toast } from "sonner"

interface MandiRate {
  id: string
  variety: string
  today_price: number
  yesterday_price: number
  change: number
  updated_at: string
}

interface EditableRate extends MandiRate {
  new_today_price: number
}

export default function AdminMandiRatesPage() {
  const RATES_URL = "/api/admin/mandi-rates"
  const [rates, setRates] = useState<EditableRate[]>(() =>
    initialAdmin<MandiRate[]>(RATES_URL, []).map((r) => ({ ...r, new_today_price: r.today_price })),
  )
  const [loading, setLoading] = useState(() => !hasAdmin(RATES_URL))
  const [saving, setSaving] = useState(false)

  const fetchRates = useCallback((force = false) => {
    if (!hasAdmin(RATES_URL)) setLoading(true)
    adminFetch<MandiRate[]>(RATES_URL, force)
      .then((data: MandiRate[]) => setRates(data.map((r) => ({ ...r, new_today_price: r.today_price }))))
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    fetchRates()
  }, [fetchRates])

  function updatePrice(id: string, value: number) {
    setRates((prev) => prev.map((r) => (r.id === id ? { ...r, new_today_price: value } : r)))
  }

  const hasChanges = rates.some((r) => r.new_today_price !== r.today_price)
  const lastChanged = rates.reduce<string | null>(
    (latest, r) => (r.updated_at && (!latest || r.updated_at > latest) ? r.updated_at : latest),
    null,
  )

  async function handleSave() {
    const changed = rates.filter((r) => r.new_today_price !== r.today_price)
    if (changed.length === 0) return

    setSaving(true)
    try {
      const res = await fetch("/api/admin/mandi-rates", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rates: changed.map((r) => ({ id: r.id, today_price: r.new_today_price })),
        }),
      })
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || "Failed to update rates")
      }
      toast.success(`Updated ${changed.length} rate(s)`)
      fetchRates(true)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to save rates")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] text-[var(--adm-ink-2)]">Set today&apos;s price for each variety.</p>
        <Button onClick={handleSave} disabled={saving || !hasChanges} size="sm">
          <Save className="mr-1 h-4 w-4" />
          {saving ? "Saving..." : "Save"}
        </Button>
      </div>

      {loading ? (
        <div className="space-y-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-16 w-full rounded-xl" />
          ))}
        </div>
      ) : rates.length === 0 ? (
        <p className="py-8 text-center text-[13px] text-[var(--adm-ink-2)]">No rates yet.</p>
      ) : (
        <div className="space-y-2">
          {rates.map((rate) => {
            const change = rate.new_today_price - rate.today_price
            const isChanged = change !== 0
            return (
              <div
                key={rate.id}
                className={cn(
                  "rounded-xl border border-[var(--adm-line)] bg-white px-2.5 py-2.5",
                  isChanged && "border-[var(--adm-green)]/40 bg-[#f6f9f4]",
                )}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-[13px] font-semibold">{rate.variety}</span>
                  <span className="shrink-0 text-[13px] font-semibold tabular-nums">{inr(rate.today_price)}</span>
                </div>
                <div className="mt-1.5 flex items-center justify-between gap-2">
                  <span className="truncate text-[11px] text-[var(--adm-ink-2)]">
                    {quantityRules({ name: rate.variety }).rate}
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    {isChanged ? (
                      <span
                        className={cn(
                          "adm-chip tabular-nums",
                          change > 0 ? "adm-chip-done" : "adm-chip-stuck",
                        )}
                      >
                        {change > 0 ? (
                          <TrendingUp className="h-3 w-3" />
                        ) : (
                          <TrendingDown className="h-3 w-3" />
                        )}
                        {change > 0 ? "+" : "-"}
                        {inr(Math.abs(change))}
                      </span>
                    ) : (
                      <span className="adm-chip adm-chip-cancelled tabular-nums">
                        <Minus className="h-3 w-3" />
                        no change
                      </span>
                    )}
                    <Input
                      type="number"
                      inputMode="numeric"
                      aria-label={`New price for ${rate.variety}`}
                      value={rate.new_today_price}
                      onChange={(e) => updatePrice(rate.id, Number(e.target.value))}
                      className="h-8 w-20 text-right text-[13px] tabular-nums"
                    />
                  </span>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {lastChanged && (
        <p className="text-[11px] text-[var(--adm-ink-2)]">
          Last changed{" "}
          {new Date(lastChanged).toLocaleDateString("en-IN", {
            day: "numeric",
            month: "long",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          })}
        </p>
      )}
    </div>
  )
}
