"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import { ArrowLeft } from "lucide-react"
import { OrderDetail, type OrderDetailData } from "@/components/admin/order-detail"
import { Skeleton } from "@/components/ui/skeleton"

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

  return (
    <div className="space-y-3">
      <Link href="/admin/orders" className="inline-flex items-center gap-1 text-[12px] text-[var(--adm-ink-2)]">
        <ArrowLeft className="h-3.5 w-3.5" /> Orders
      </Link>
      {error && <p className="text-[13px] text-[var(--adm-ink-2)]">{error}</p>}
      {!error && !order && <Skeleton className="h-40 w-full rounded-xl" />}
      {order && <OrderDetail order={order} onChanged={load} />}
    </div>
  )
}
