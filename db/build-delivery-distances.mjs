// Builds lib/delivery-distances.json: the road distance from the store to each
// pincode it can reach.
//
// Run this only when the store moves or the pincode list needs refreshing:
//   node db/build-delivery-distances.mjs
//
// It uses two free OpenStreetMap services and needs no API key or paid plan:
//   - Nominatim, for the centre of each pincode (1 request a second, as its
//     usage policy requires)
//   - OSRM's public routing server, for the driving distance from the store
// The pincode list itself comes from the India Post directory (the CSV that
// lists every post office with its pincode and coordinates).
//
// The result is a plain table that ships with the app, so the cart, the order
// API and the admin never call a geocoding or routing service at runtime.
// Which side of the cut-off a distance falls on is decided in lib/delivery-zones.ts.

import { readFile, writeFile } from "node:fs/promises"
import { existsSync } from "node:fs"

const STORE = { latitude: 23.0263, longitude: 72.601 } // Kalupur, Ahmedabad
const PINCODE_CSV =
  "https://raw.githubusercontent.com/dropdevrahul/pincodes-india/main/pincode.csv"
const CANDIDATE_RADIUS_KM = 60 // a pincode with any post office this close is measured
const NOMINATIM = "https://nominatim.openstreetmap.org/search"
const OSRM = "https://router.project-osrm.org/table/v1/driving"
const USER_AGENT = "betelstore-delivery-distances/1.0 (info@thebetelstore.com)"
const CACHE = "/tmp/betelstore-pincode-cache.json" // geocodes, so a rerun is quick
const OUT = new URL("../lib/delivery-distances.json", import.meta.url)

function kmBetween(a, b) {
  const R = 6371
  const rad = (d) => (d * Math.PI) / 180
  const dLat = rad(b.latitude - a.latitude)
  const dLon = rad(b.longitude - a.longitude)
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

function parseCsv(text) {
  const rows = []
  let field = ""
  let row = []
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++ }
      else if (c === '"') quoted = false
      else field += c
    } else if (c === '"') quoted = true
    else if (c === ",") { row.push(field); field = "" }
    else if (c === "\n") { row.push(field); rows.push(row); row = []; field = "" }
    else if (c !== "\r") field += c
  }
  if (field || row.length) { row.push(field); rows.push(row) }
  return rows
}

async function main() {
  console.log("reading the pincode directory")
  const csv = await (await fetch(PINCODE_CSV)).text()
  const rows = parseCsv(csv)
  const head = rows.shift().map((h) => h.trim())
  const iPincode = head.indexOf("Pincode")
  const iLat = head.indexOf("Latitude")
  const iLon = head.indexOf("Longitude")

  const officesByPincode = new Map()
  for (const r of rows) {
    const pincode = (r[iPincode] ?? "").trim()
    const lat = Number(r[iLat])
    const lon = Number(r[iLon])
    if (!/^\d{6}$/.test(pincode) || !Number.isFinite(lat) || !Number.isFinite(lon)) continue
    if (lat < 8 || lat > 37 || lon < 68 || lon > 98) continue
    if (!officesByPincode.has(pincode)) officesByPincode.set(pincode, [])
    officesByPincode.get(pincode).push({ latitude: lat, longitude: lon })
  }

  const candidates = [...officesByPincode.keys()].filter((pincode) =>
    officesByPincode.get(pincode).some((o) => kmBetween(STORE, o) <= CANDIDATE_RADIUS_KM),
  )
  console.log(`${candidates.length} pincodes within ${CANDIDATE_RADIUS_KM} km`)

  const cache = existsSync(CACHE) ? JSON.parse(await readFile(CACHE, "utf8")) : {}
  for (const pincode of candidates) {
    if (pincode in cache) continue
    const url = `${NOMINATIM}?postalcode=${pincode}&country=India&format=json&limit=1`
    try {
      const res = await fetch(url, { headers: { "User-Agent": USER_AGENT } })
      const found = await res.json()
      cache[pincode] = found.length
        ? { latitude: Number(found[0].lat), longitude: Number(found[0].lon) }
        : null
    } catch {
      cache[pincode] = null
    }
    await sleep(1100) // Nominatim allows one request a second
  }
  await writeFile(CACHE, JSON.stringify(cache))

  // The pincode's centre: Nominatim's postcode centre when it has one nearby,
  // otherwise the median of the post offices in that pincode (some directory
  // coordinates are wrong, so the median, not the mean).
  const points = new Map()
  for (const pincode of candidates) {
    const offices = officesByPincode.get(pincode)
    const lat = offices.map((o) => o.latitude).sort((a, b) => a - b)
    const lon = offices.map((o) => o.longitude).sort((a, b) => a - b)
    const median = { latitude: lat[Math.floor(lat.length / 2)], longitude: lon[Math.floor(lon.length / 2)] }
    const geocoded = cache[pincode]
    points.set(
      pincode,
      geocoded && kmBetween(STORE, geocoded) <= CANDIDATE_RADIUS_KM ? geocoded : median,
    )
  }

  console.log("measuring road distances")
  const km = {}
  const all = [...points.keys()].sort()
  for (let i = 0; i < all.length; i += 90) {
    const batch = all.slice(i, i + 90)
    const coords = [STORE, ...batch.map((p) => points.get(p))]
      .map((p) => `${p.longitude},${p.latitude}`)
      .join(";")
    const res = await fetch(`${OSRM}/${coords}?sources=0&annotations=distance`, {
      headers: { "User-Agent": USER_AGENT },
    })
    const data = await res.json()
    const distances = data.distances?.[0] ?? []
    batch.forEach((pincode, index) => {
      const metres = distances[index + 1]
      if (typeof metres === "number") km[pincode] = Math.round(metres / 100) / 10
    })
    await sleep(1000)
  }

  const table = {
    note: "Road distance in km from the store to each pincode within reach of it. Generated by scripts/build-delivery-distances.mjs - do not edit by hand.",
    store: { ...STORE, address: "Kalupur, Ahmedabad" },
    generatedAt: new Date().toISOString().slice(0, 10),
    source:
      "OpenStreetMap Nominatim postcode centres and OSRM driving distances; India Post pincode directory for the pincode list",
    km: Object.fromEntries(Object.entries(km).sort(([a], [b]) => a.localeCompare(b))),
  }
  await writeFile(OUT, `${JSON.stringify(table, null, 0)}\n`)
  console.log(`wrote ${Object.keys(km).length} pincodes to lib/delivery-distances.json`)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
