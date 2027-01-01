// How delivery is decided for an order.
//
// local      The delivery pincode is within LOCAL_DELIVERY_MAX_KM of the store
//            by road: a local bike courier (Rapido or Porter), same day or
//            next day.
// transport  Everything further: transport by rail or bus, 2 to 4 days.
//
// Outside India nothing is ordered here: export orders need freight and
// availability confirmed first, so the cart sends them to the export form.
//
// The distance is measured once, by road, from the store to each pincode and
// kept in ./delivery-distances.json (built by db/build-delivery-distances.mjs).
// To move where local ends, change LOCAL_DELIVERY_MAX_KM below. Nothing else
// in the app decides local versus transport.

import distances from "./delivery-distances.json"

export type DeliveryMode = "local" | "transport"

export const DELIVERY_MODES: DeliveryMode[] = ["local", "transport"]

export const DELIVERY_MODE_INFO: Record<DeliveryMode, { label: string; time: string }> = {
  local: { label: "Local courier (Rapido/Porter)", time: "same day or next day" },
  transport: { label: "Transport (rail or bus)", time: "2 to 4 days" },
}

// Shown on product cards. We never promise a day before the order is confirmed.
export const DELIVERY_TIMING_NOTE = "Delivery timing confirmed for each order"

// The store the distance is measured from: Kalupur, Ahmedabad.
export const STORE_LOCATION = {
  latitude: 23.0263,
  longitude: 72.601,
  address: "Kalupur, Ahmedabad",
}

// The one cut-off. At or under this many km of road distance from the store the
// order goes by local courier; beyond it, by transport.
//
// 18 km keeps the whole of Ahmedabad city on Rapido or Porter, which is the
// delivery rule the store runs on: Ahmedabad and Gandhinagar by local courier,
// the rest of Gujarat and India by transport. Bopal and Chandkheda, the two
// city pincodes furthest out, sit at 17.6 and 16.1 km.
//
// The edge also takes in Changodar at 17 km. That is accepted: delivery charges
// are confirmed with the customer after the order, so a wrongly labelled order
// costs a phone call, not money.
export const LOCAL_DELIVERY_MAX_KM = 18

// Road distance in km from the store to each pincode it can reach. Pincodes
// missing here are further than the table covers, so they are transport.
const ROAD_KM_BY_PINCODE: Record<string, number> = distances.km

export function deliveryModeLine(mode: DeliveryMode): string {
  const info = DELIVERY_MODE_INFO[mode]
  return `${info.label}, ${info.time}`
}

// Road distance from the store to a pincode, or null when the pincode is not
// one we have measured (it is then far away, or not a 6-digit pincode yet).
export function distanceKmFromPincode(pincode: string | null | undefined): number | null {
  const digits = (pincode ?? "").replace(/\D/g, "")
  if (digits.length !== 6) return null
  const km = ROAD_KM_BY_PINCODE[digits]
  return typeof km === "number" ? km : null
}

// The zone a delivery pincode falls in. Distance decides; there is no list of
// local pincodes or city names to keep up to date.
export function zoneFromPincode(pincode: string | null | undefined): DeliveryMode {
  const km = distanceKmFromPincode(pincode)
  return km !== null && km <= LOCAL_DELIVERY_MAX_KM ? "local" : "transport"
}

export function parseDeliveryMode(value: unknown): DeliveryMode | null {
  return value === "local" || value === "transport" ? value : null
}

// An empty country means the customer never touched the field, which defaults
// to India.
export function isIndia(country: string | null | undefined): boolean {
  const normalized = (country ?? "").trim().toLowerCase()
  return normalized === "" || normalized === "india" || normalized === "in" || normalized === "bharat"
}

// India first: everything else is an export order and goes through the export
// enquiry form instead of checkout.
export const DELIVERY_COUNTRIES = [
  "India",
  "Australia",
  "Bahrain",
  "Bangladesh",
  "Canada",
  "Germany",
  "Hong Kong",
  "Indonesia",
  "Kenya",
  "Kuwait",
  "Malaysia",
  "Maldives",
  "Mauritius",
  "Nepal",
  "Netherlands",
  "New Zealand",
  "Oman",
  "Qatar",
  "Saudi Arabia",
  "Singapore",
  "South Africa",
  "Sri Lanka",
  "Thailand",
  "United Arab Emirates",
  "United Kingdom",
  "United States",
  "Vietnam",
]
