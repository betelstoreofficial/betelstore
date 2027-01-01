"use client"

import { useCallback, useEffect, useState } from "react"
import { useParams } from "next/navigation"
import { OrderDetail, type OrderDetailData } from "@/components/admin/order-detail"
import { Skeleton } from "@/components/ui/skeleton"

/** Reserves the order layout while it loads, so nothing jumps when it arrives. */
function OrderSkeleton() {
  return (
    <div className="space-y-3" aria-busy="true">
      <div className="flex items-start gap-2">
        <Skeleton className="h-6 w-6 rounded-md" />
        <div className="flex-1 space-y-1">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-3 w-28" />
        </div>
      </div>
      <div className="flex items-center gap-2">
        <Skeleton className="h-9 flex-1 rounded-md" />
        <Skeleton className="h-9 w-9 rounded-md" />
        <Skeleton className="h-9 w-9 rounded-md" />
        <Skeleton className="h-9 w-[132px] rounded-md" />
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <div className="space-y-3">
          <Skeleton className="h-44 w-full rounded-xl" />
          <Skeleton className="h-36 w-full rounded-xl" />
        </div>
        <div className="space-y-3">
          <Skeleton className="h-32 w-full rounded-xl" />
          <Skeleton className="h-12 w-full rounded-xl" />
        </div>
      </div>
    </div>
  )
}

export default function AdminOrderPage() {
  const params = useParams<{ id: string }>()
  const id = params?.id
  const [order, setOrder] = useState<OrderDetailData | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(() => {
    if (!id) return
    fetch(`/api/admin/orders/${id}`)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("not found"))))
      .then(setOrder)
      .catch(() => setError("That order could not be loaded."))
  }, [id])

  useEffect(() => {
    load()
  }, [load])

  if (error) return <p className="text-[13px] text-[var(--adm-ink-2)]">{error}</p>
  if (!order) return <OrderSkeleton />
  return <OrderDetail order={order} onChanged={load} />
}
