"use client"

/**
 * One small client cache for admin data.
 *
 * Every admin screen reads through here, so a tab the owner already opened paints
 * from memory straight away and refreshes in the background instead of showing a
 * skeleton again. Writes go through `invalidateAdmin` so nothing goes stale.
 */

type Entry = { data: unknown; at: number }

const cache = new Map<string, Entry>()
const inflight = new Map<string, Promise<unknown>>()

/** How long a cached read is trusted without a background refresh. */
export const ADMIN_FRESH_MS = 30_000

export function peekAdmin<T>(url: string): T | undefined {
  return cache.get(url)?.data as T | undefined
}

/** Put server-rendered data in the cache so the first client render is already warm. */
export function seedAdmin<T>(url: string, data: T) {
  cache.set(url, { data, at: Date.now() })
}

export function isFresh(url: string) {
  const entry = cache.get(url)
  return !!entry && Date.now() - entry.at < ADMIN_FRESH_MS
}

export function invalidateAdmin(prefix?: string) {
  if (!prefix) {
    cache.clear()
    return
  }
  for (const key of [...cache.keys()]) if (key.startsWith(prefix)) cache.delete(key)
}

/** Cached GET: instant when fresh, deduped while in flight, refreshed in the background when stale. */
export async function adminFetch<T>(url: string, force = false): Promise<T> {
  if (!force && isFresh(url)) return cache.get(url)!.data as T
  const running = inflight.get(url)
  if (running) return running as Promise<T>
  const request = fetch(url, { cache: "no-store" })
    .then((res) => {
      if (!res.ok) throw new Error(`Failed to load ${url}`)
      return res.json() as Promise<T>
    })
    .then((data) => {
      cache.set(url, { data, at: Date.now() })
      return data
    })
    .finally(() => inflight.delete(url))
  inflight.set(url, request)
  return request
}

/** The value to paint with on first render: whatever was cached, even if old. */
export function initialAdmin<T>(url: string, fallback: T): T {
  return peekAdmin<T>(url) ?? fallback
}

export function hasAdmin(url: string) {
  return cache.has(url)
}
