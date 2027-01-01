// How delivery is decided for an order.
//
// local      Ahmedabad and Gandhinagar: a local courier (Rapido or Porter),
//            same day or next day.
// transport  The rest of Gujarat and the rest of India: transport by rail or
//            bus, 2 to 4 days.
//
// Outside India nothing is ordered here: export orders need freight and
// availability confirmed first, so the cart sends them to the export form.
//
// The pincode and city lists below are the only place a zone is defined.
// Edit them here; the cart, the order API, the emails and the admin all read
// from this module.

export type DeliveryMode = "local" | "transport"

export const DELIVERY_MODES: DeliveryMode[] = ["local", "transport"]

export const DELIVERY_MODE_INFO: Record<DeliveryMode, { label: string; time: string }> = {
  local: { label: "Local courier (Rapido/Porter)", time: "same day or next day" },
  transport: { label: "Transport (rail or bus)", time: "2 to 4 days" },
}

// Ahmedabad city: 380001-380060. Gandhinagar: 382006-382055 (the sectors,
// GIFT City, IIT Gandhinagar, BSF Gandhinagar, Thermal Power Station).
export const LOCAL_PINCODE_PREFIXES = ["3800", "3820"]

// Only used when the pincode is missing or incomplete.
export const LOCAL_CITIES = ["ahmedabad", "gandhinagar", "gandhi nagar", "amdavad"]

// India first: everything else is an export order and goes through the
// export enquiry form instead of checkout.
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

export function deliveryModeLine(mode: DeliveryMode): string {
  const info = DELIVERY_MODE_INFO[mode]
  return `${info.label}, ${info.time}`
}

export function isLocalPincode(pincode: string | null | undefined): boolean {
  const digits = (pincode ?? "").replace(/\D/g, "")
  if (digits.length !== 6) return false
  return LOCAL_PINCODE_PREFIXES.some((prefix) => digits.startsWith(prefix))
}

function normalizeCity(city: string | null | undefined): string {
  return (city ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z\s]/g, "")
    .replace(/\s+/g, " ")
}

export function isLocalCity(city: string | null | undefined): boolean {
  return LOCAL_CITIES.includes(normalizeCity(city))
}

// The zone the address points at. The pincode decides; the city is only used
// when the pincode is missing or incomplete.
export function zoneFromLocation(location: { pincode?: string | null; city?: string | null }): DeliveryMode {
  const digits = (location.pincode ?? "").replace(/\D/g, "")
  if (digits.length === 6) {
    return isLocalPincode(digits) ? "local" : "transport"
  }
  return isLocalCity(location.city) ? "local" : "transport"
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
