import crypto from 'crypto'
import { createAdminClient } from '@/lib/supabase/admin'
import { VAPID_PUBLIC_KEY } from '@/lib/push-public'

/**
 * Web Push for the admin panel.
 *
 * The public VAPID key is safe to ship to the browser; it is the application
 * server key the browser subscribes with. The private key lives in the
 * VAPID_PRIVATE_KEY environment variable on the server only.
 */
export { VAPID_PUBLIC_KEY }

const VAPID_SUBJECT = 'mailto:betelstoreofficial@gmail.com'

export type PushPayload = {
  title: string
  body: string
  url?: string
  tag?: string
  orderId?: string
}

type StoredSubscription = {
  id: string
  endpoint: string
  p256dh: string
  auth: string
}

function toBase64Url(value: string): string {
  return Buffer.from(value, 'utf8').toString('base64url')
}

function vapidAuthorization(endpoint: string): string {
  const privateKey = process.env.VAPID_PRIVATE_KEY
  if (!privateKey) throw new Error('VAPID_PRIVATE_KEY is not configured')

  const publicKey = Buffer.from(VAPID_PUBLIC_KEY, 'base64url')
  const jwk = {
    kty: 'EC',
    crv: 'P-256',
    d: privateKey,
    x: publicKey.subarray(1, 33).toString('base64url'),
    y: publicKey.subarray(33, 65).toString('base64url'),
  }
  const key = crypto.createPrivateKey({ key: jwk, format: 'jwk' })

  const header = toBase64Url(JSON.stringify({ typ: 'JWT', alg: 'ES256' }))
  const claims = toBase64Url(
    JSON.stringify({
      aud: new URL(endpoint).origin,
      exp: Math.floor(Date.now() / 1000) + 12 * 60 * 60,
      sub: VAPID_SUBJECT,
    }),
  )
  const signingInput = `${header}.${claims}`
  const signature = crypto.sign('sha256', Buffer.from(signingInput, 'utf8'), {
    key,
    dsaEncoding: 'ieee-p1363',
  })

  return `vapid t=${signingInput}.${signature.toString('base64url')}, k=${VAPID_PUBLIC_KEY}`
}

/** RFC 8291 (aes128gcm) encryption of one push message. */
function encryptPayload(payload: PushPayload, p256dh: string, auth: string): Buffer {
  const userPublicKey = Buffer.from(p256dh, 'base64url')
  const authSecret = Buffer.from(auth, 'base64url')

  const ecdh = crypto.createECDH('prime256v1')
  ecdh.generateKeys()
  const serverPublicKey = ecdh.getPublicKey()
  const sharedSecret = ecdh.computeSecret(userPublicKey)

  const salt = crypto.randomBytes(16)
  const keyInfo = Buffer.concat([
    Buffer.from('WebPush: info\u0000', 'utf8'),
    userPublicKey,
    serverPublicKey,
  ])
  const ikm = Buffer.from(crypto.hkdfSync('sha256', sharedSecret, authSecret, keyInfo, 32))
  const contentEncryptionKey = Buffer.from(
    crypto.hkdfSync(
      'sha256',
      ikm,
      salt,
      Buffer.from('Content-Encoding: aes128gcm\u0000', 'utf8'),
      16,
    ),
  )
  const nonce = Buffer.from(
    crypto.hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: nonce\u0000', 'utf8'), 12),
  )

  const plaintext = Buffer.concat([
    Buffer.from(JSON.stringify(payload), 'utf8'),
    Buffer.from([2]),
  ])
  const cipher = crypto.createCipheriv('aes-128-gcm', contentEncryptionKey, nonce)
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final(), cipher.getAuthTag()])

  const recordSize = Buffer.alloc(4)
  recordSize.writeUInt32BE(4096, 0)
  return Buffer.concat([
    salt,
    recordSize,
    Buffer.from([serverPublicKey.length]),
    serverPublicKey,
    ciphertext,
  ])
}

async function sendToSubscription(subscription: StoredSubscription, payload: PushPayload): Promise<number> {
  const body = encryptPayload(payload, subscription.p256dh, subscription.auth)
  const response = await fetch(subscription.endpoint, {
    method: 'POST',
    headers: {
      Authorization: vapidAuthorization(subscription.endpoint),
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: '43200',
      Urgency: 'high',
    },
    body: new Uint8Array(body),
  })
  return response.status
}

/**
 * Send one alert to every phone/browser subscribed to admin order alerts.
 * Dead subscriptions (404/410 from the push service) are removed.
 */
export async function notifyAdminSubscribers(
  payload: PushPayload,
): Promise<{ sent: number; removed: number; failed: number }> {
  const result = { sent: 0, removed: 0, failed: 0 }
  try {
    const supabase = createAdminClient()
    const { data, error } = await supabase
      .from('push_subscriptions')
      .select('id, endpoint, p256dh, auth')

    if (error) {
      console.error('push: could not read subscriptions', error.message)
      return result
    }

    for (const row of (data ?? []) as StoredSubscription[]) {
      try {
        const status = await sendToSubscription(row, payload)
        if (status === 404 || status === 410) {
          await supabase.from('push_subscriptions').delete().eq('id', row.id)
          result.removed += 1
        } else if (status >= 200 && status < 300) {
          result.sent += 1
        } else {
          result.failed += 1
          console.error('push: push service returned', status)
        }
      } catch (sendError) {
        result.failed += 1
        console.error('push: send failed', sendError)
      }
    }
  } catch (error) {
    console.error('push: notify failed', error)
  }
  return result
}

/** Send an alert, waiting at most `timeoutMs` so a slow push service never stalls checkout. */
export async function notifyAdminSubscribersWithin(
  payload: PushPayload,
  timeoutMs = 4000,
): Promise<{ sent: number; removed: number; failed: number } | null> {
  const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), timeoutMs))
  try {
    return await Promise.race([notifyAdminSubscribers(payload), timeout])
  } catch (error) {
    console.error('push: notify failed', error)
    return null
  }
}

export function buildOrderAlert(input: {
  orderId: string
  orderNumber: string | null
  total: number | null
  itemCount: number
  customerName?: string | null
  city?: string | null
  paymentStatus?: string | null
}): PushPayload {
  const amount =
    typeof input.total === 'number' ? `\u20b9${input.total.toLocaleString('en-IN')}` : ''
  const paid = (input.paymentStatus ?? '').toLowerCase() === 'paid'
  const parts = [
    input.orderNumber || 'New order',
    `${input.itemCount} item${input.itemCount === 1 ? '' : 's'}`,
  ]
  if (input.customerName) parts.push(input.customerName)
  if (input.city) parts.push(input.city)
  parts.push(paid ? 'Paid' : 'Payment pending')

  return {
    title: `${paid ? 'Paid order' : 'New order'} ${amount}`.trim(),
    body: parts.join(' \u00b7 '),
    url: '/admin/orders',
    tag: `order-${input.orderId}`,
    orderId: input.orderId,
  }
}
