import { createClient } from '@/lib/supabase/client'
import type { DeliveryDetails } from '@/lib/delivery'
import type { DeliveryMode } from '@/lib/delivery-zones'

function getSupabase() {
  return createClient()
}

export interface Product {
  id: string
  name: string
  origin: string
  grade: string
  price_per_100: number
  bulk_price_per_1000: number
  bulk_min_qty: number
  unit: string
  available: boolean
  description: string
  tag?: string | null
  image_url?: string | null
  created_at?: string
}

export interface Order {
  id: string
  user_id: string
  order_number: string
  items: unknown[]
  subtotal: number
  discount: number
  total: number
  status: string
  razorpay_order_id?: string
  razorpay_payment_id?: string
  payment_status?: string
  created_at: string
  updated_at: string
}

export interface OrderItem {
  pricing_unit?: string
  id: string
  order_id: string
  product_id: string
  product_name: string
  quantity: number
  price_per_unit: number
  is_bulk: boolean
  created_at: string
}

export async function getProducts(): Promise<Product[]> {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('products')
    .select('*')
    .order('name')

  if (error) {
    console.error('Error fetching products:', error)
    return []
  }

  return data || []
}

export async function getOrders(userId: string): Promise<Order[]> {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('orders')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })

  if (error) {
    console.error('Error fetching orders:', error)
    return []
  }

  return data || []
}

export async function getOrderItems(orderId: string): Promise<OrderItem[]> {
  const supabase = getSupabase()
  const { data, error } = await supabase
    .from('order_items')
    .select('*')
    .eq('order_id', orderId)

  if (error) {
    console.error('Error fetching order items:', error)
    return []
  }

  const { data: order } = await supabase.from('orders').select('items').eq('id', orderId).single()
  const snapshots = (order?.items || []) as { product_id: string; pricing_unit?: string }[]
  return (data || []).map(item => ({ ...item, pricing_unit: snapshots.find(s => s.product_id === item.product_id)?.pricing_unit }))
}

export interface CreateOrderResponse {
  orderId: string
  razorpayOrderId: string
  keyId: string
  amount: number
  currency: string
}

export async function createOrder(
  items: { productId: string; productName: string; quantity: number; pricePerUnit: number; isBulk: boolean }[],
  subtotal: number,
  discount: number,
  total: number,
  delivery: DeliveryDetails,
  deliveryMode: DeliveryMode
): Promise<CreateOrderResponse> {
  const res = await fetch('/api/orders/create', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items, subtotal, discount, total, delivery, deliveryMode }),
  })

  if (!res.ok) {
    const data = await res.json().catch(() => ({}))
    throw new Error(data.error || 'Failed to create order')
  }

  return res.json()
}

export async function verifyPayment(body: {
  orderId: string
  razorpay_order_id: string
  razorpay_payment_id: string
  razorpay_signature: string
}): Promise<{ verified: boolean }> {
  const res = await fetch('/api/orders/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })

  if (!res.ok) {
    const data = await res.json().catch(() => ({}))
    throw new Error(data.error || 'Payment verification failed')
  }

  return res.json()
}
