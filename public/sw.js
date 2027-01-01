/* Betel Store admin — order alert service worker.
   Receives Web Push messages from the store's own server and shows them as
   notifications, even when the admin panel is closed. */

const PUSH_LOG_CACHE = 'tbs-push-log'

self.addEventListener('install', () => {
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim())
})

self.addEventListener('push', (event) => {
  let data = {}
  try {
    data = event.data ? event.data.json() : {}
  } catch (err) {
    data = { title: 'New order', body: event.data ? event.data.text() : '' }
  }

  const title = data.title || 'New order'
  const url = data.url || '/admin/orders'
  const options = {
    body: data.body || '',
    icon: '/android-chrome-192x192.png',
    badge: '/android-chrome-192x192.png',
    tag: data.tag || 'new-order',
    data: { url: url, orderId: data.orderId || null },
  }

  event.waitUntil(
    (async () => {
      let shown = false
      let showError = null
      try {
        await self.registration.showNotification(title, options)
        shown = true
      } catch (err) {
        showError = String((err && err.message) || err)
      }
      try {
        const cache = await caches.open(PUSH_LOG_CACHE)
        await cache.put(
          new Request('/__push-received/' + Date.now()),
          new Response(
            JSON.stringify({
              at: Date.now(),
              title: title,
              body: options.body,
              url: url,
              shown: shown,
              showError: showError,
            }),
            { headers: { 'content-type': 'application/json' } },
          ),
        )
      } catch (err) {
        /* the log is a diagnostic aid only */
      }
    })(),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const target =
    (event.notification.data && event.notification.data.url) || '/admin/orders'
  event.waitUntil(
    (async () => {
      const clientList = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      })
      for (const client of clientList) {
        if (client.url.indexOf('/admin') !== -1) {
          await client.focus()
          if ('navigate' in client) await client.navigate(target)
          return
        }
      }
      await self.clients.openWindow(target)
    })(),
  )
})
