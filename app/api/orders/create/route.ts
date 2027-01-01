import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getRazorpay } from '@/lib/razorpay'
import { rateLimit } from '@/lib/rate-limit'

import { quantityRules, validQuantity, linePricing } from "@/lib/product-units"
import { validateDeliveryDetails, type DeliveryDetails } from "@/lib/delivery"
import { isIndia, parseDeliveryMode, zoneFromPincode, type DeliveryMode } from "@/lib/delivery-zones"
import { sendNewOrderAlertToAdmin } from '@/lib/email'
import { buildOrderAlert, notifyAdminSubscribersWithin } from '@/lib/push'

interface OrderItemInput {
  productId: string
  productName: string
  quantity: number
  pricePerUnit: number
  isBulk: boolean
}

interface CreateOrderBody {
  items: OrderItemInput[]
  subtotal: number
  discount: number
  total: number
  delivery?: Partial<DeliveryDetails>
  // What the customer saw in the cart; defaults to the zone the pincode gives.
  deliveryMode?: string
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient()
    const { data: { user }, error: authError } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // Rate limit: max 5 orders per minute per user
    const { allowed, resetIn } = rateLimit(`order:${user.id}`, { maxRequests: 5, windowSeconds: 60 })
    if (!allowed) {
      return NextResponse.json(
        { error: `Too many requests. Try again in ${resetIn} seconds.` },
        { status: 429 }
      )
    }

    const body: CreateOrderBody = await request.json()
    const { items } = body

    // Delivery address is required and validated server-side; it is snapshotted
    // onto the order so later profile edits never rewrite order history.
    const delivery = validateDeliveryDetails(body.delivery ?? {})
    const deliveryError = Object.values(delivery.errors)[0]
    if (deliveryError) {
      return NextResponse.json({ error: deliveryError }, { status: 400 })
    }

    // Nothing is orderable from outside India: export orders need freight and
    // availability confirmed first, so they go through the export enquiry form.
    if (!isIndia(delivery.value.country)) {
      return NextResponse.json(
        {
          error:
            'Export orders need a confirmed freight and availability quote. Send an export enquiry and we will confirm both with you first.',
        },
        { status: 400 }
      )
    }

    // The customer's chosen mode is saved with the order; without a choice the
    // pincode's road distance from the store decides.
    const deliveryMode: DeliveryMode = parseDeliveryMode(body.deliveryMode) ?? zoneFromPincode(delivery.value.pincode)

    if (!items || items.length === 0) {
      return NextResponse.json({ error: 'No items provided' }, { status: 400 })
    }

    // Validate quantities
    for (const item of items) {
      if (!item.productId || !Number.isSafeInteger(item.quantity) || item.quantity <= 0) {
        return NextResponse.json({ error: 'Invalid item data' }, { status: 400 })
      }
    }

    // Fetch actual product prices from database (NEVER trust client prices)
    const productIds = items.map(item => item.productId)
    const { data: products, error: productsError } = await supabase
      .from('products')
      .select('id, name, price_per_100, bulk_price_per_1000, bulk_min_qty, available')
      .in('id', productIds)

    if (productsError || !products) {
      return NextResponse.json({ error: 'Failed to fetch products' }, { status: 500 })
    }

    // Verify all products exist and are available
    const productMap = new Map(products.map(p => [p.id, p]))
    for (const item of items) {
      const product = productMap.get(item.productId)
      if (!product) {
        return NextResponse.json({ error: `Product not found: ${item.productId}` }, { status: 400 })
      }
      if (!validQuantity(product, item.quantity)) {
        const rules = quantityRules(product)
        return NextResponse.json({ error: `${product.name}: minimum ${rules.min} ${rules.unit}, in steps of ${rules.step}.` }, { status: 400 })
      }
      if (!product.available) {
        return NextResponse.json({ error: `Product unavailable: ${product.name}` }, { status: 400 })
      }
    }

    // Calculate prices server-side using database values
    // quantity = number of leaves, price_per_100 = price for 100 leaves
    let serverSubtotal = 0
    let serverDiscount = 0

    const itemsJson = items.map(item => {
      const product = productMap.get(item.productId)!
      const pricing = linePricing(product, item.quantity, item.isBulk)
      serverSubtotal += pricing.subtotal
      serverDiscount += pricing.discount

      return {
        product_id: item.productId,
        product_name: product.name,
        quantity: item.quantity,
        price_per_unit: pricing.rate,
        is_bulk: pricing.bulk,
        pricing_unit: quantityRules(product).unit,
      }
    })

    const serverTotal = serverSubtotal - serverDiscount

    // Sanity check
    if (serverTotal <= 0) {
      return NextResponse.json({ error: 'Invalid order total' }, { status: 400 })
    }

    // Generate a unique order number
    const orderNumber = `ORD-${Date.now()}-${Math.random().toString(36).substring(2, 7).toUpperCase()}`

    // Create order in Supabase using SERVER-CALCULATED values
    const { data: order, error: orderError } = await supabase
      .from('orders')
      .insert({
        user_id: user.id,
        order_number: orderNumber,
        items: itemsJson,
        subtotal: Math.round(serverSubtotal * 100) / 100,
        discount: Math.round(serverDiscount * 100) / 100,
        total: Math.round(serverTotal * 100) / 100,
        delivery_address: delivery.value.address,
        delivery_city: delivery.value.city,
        delivery_pincode: delivery.value.pincode,
        delivery_phone: delivery.value.phone,
        delivery_mode: deliveryMode,
        status: 'pending',
        payment_status: 'pending',
        // A row with no captured payment is not an order: it stays out of every
        // admin list and count until the verify route marks it paid. The row is
        // kept for debugging and is closed automatically after 24 hours.
        admin_hidden: true,
      })
      .select()
      .single()

    if (orderError || !order) {
      console.error('Error creating order:', orderError)
      return NextResponse.json({ error: 'Failed to create order' }, { status: 500 })
    }

    // Create order items
    const orderItems = itemsJson.map(item => ({
      order_id: order.id,
      product_id: item.product_id,
      product_name: item.product_name,
      quantity: item.quantity,
      price_per_unit: item.price_per_unit,
      is_bulk: item.is_bulk,
    }))

    const { error: itemsError } = await supabase
      .from('order_items')
      .insert(orderItems)

    if (itemsError) {
      console.error('Error creating order items:', itemsError)
    }

    // Push alert to the owner's phone(s). Scheduled after the response so the
    // customer's checkout is never held up by the notification.
    const orderAlert = buildOrderAlert({
      orderId: order.id,
      orderNumber: order.order_number,
      total: order.total,
      itemCount: itemsJson.length,
      customerName: user.user_metadata?.full_name || user.user_metadata?.name || null,
      city: order.delivery_city,
      paymentStatus: 'pending',
    })
    await notifyAdminSubscribersWithin(orderAlert)

    // Create Razorpay order (amount in paise)
    let razorpayOrder
    try {
      const razorpay = getRazorpay()
      razorpayOrder = await razorpay.orders.create({
        amount: Math.round(serverTotal * 100),
        currency: 'INR',
        receipt: order.id,
      })
    } catch (rzpError) {
      console.error('Razorpay order creation failed:', rzpError)
      return NextResponse.json({ error: 'Payment gateway error. Please check Razorpay configuration.' }, { status: 500 })
    }

    // Save razorpay_order_id back to order
    await supabase
      .from('orders')
      .update({ razorpay_order_id: razorpayOrder.id })
      .eq('id', order.id)

    // Alert the admin as soon as the order exists, before payment, so an unpaid
    // order can be chased. The paid alert is sent from the verify route.
    sendNewOrderAlertToAdmin({
      orderId: order.id,
      orderNumber: order.order_number,
      items: itemsJson,
      subtotal: order.subtotal,
      discount: order.discount,
      total: order.total,
      userEmail: user.email!,
      userName: user.user_metadata?.full_name || user.user_metadata?.name,
      orderCreatedAt: order.created_at,
      deliveryAddress: order.delivery_address,
      deliveryCity: order.delivery_city,
      deliveryPincode: order.delivery_pincode,
      deliveryPhone: order.delivery_phone,
      deliveryMode,
      paymentStatus: 'pending',
    }).catch(err => console.error('Failed to send pending order alert email:', err))

    return NextResponse.json({
      orderId: order.id,
      razorpayOrderId: razorpayOrder.id,
      keyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID,
      amount: razorpayOrder.amount,
      currency: razorpayOrder.currency,
    })
  } catch (error) {
    console.error('Order creation error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
