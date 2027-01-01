"use client"

import { useCallback, useState } from "react"
import { OrderDetail, type OrderDetailData } from "@/components/admin/order-detail"
import { adminFetch, seedAdmin } from "@/lib/admin-cache"

/** The order page's data is server-rendered; this only re-reads after a change. */
export default function OrderView({ initialOrder }: { initialOrder: OrderDetailData }) {
  const url = `/api/admin/orders/${initialOrder.id}`
  const [order, setOrder] = useState<OrderDetailData>(() => {
    seedAdmin(url, initialOrder)
    return initialOrder
  })

  const reload = useCallback(() => {
    adminFetch<OrderDetailData>(url, true)
      .then(setOrder)
      .catch(console.error)
  }, [url])

  return <OrderDetail order={order} onChanged={reload} />
}
