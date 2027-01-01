export interface DeliveryInfo {
  type: "same-day" | "next-day"
  label: string
  deliveryDay: string
  feeNote: string
}

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]
const SHORT_DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]

// Same-day delivery (Ahmedabad & Gandhinagar): Mon(1), Wed(3), Fri(5),
// for orders placed before 7 PM IST, subject to availability.
const SAME_DAY_DAYS = new Set([1, 3, 5])
const SAME_DAY_CUTOFF_HOUR_IST = 19 // 7 PM IST

// When same-day is not available (other days, or after the 7 PM cutoff),
// the order goes out on the next delivery day.
const NEXT_DELIVERY_DAY: Record<number, number> = {
  0: 1, // Sun -> Mon
  1: 3, // Mon (after cutoff) -> Wed
  2: 3, // Tue -> Wed
  3: 5, // Wed (after cutoff) -> Fri
  4: 5, // Thu -> Fri
  5: 1, // Fri (after cutoff) -> Mon
  6: 1, // Sat -> Mon
}

const FEE_NOTE =
  "Delivery day and charges are confirmed when you place your order."

function nowAsIST(): Date {
  const now = new Date()
  const utcMs = now.getTime() + now.getTimezoneOffset() * 60000
  return new Date(utcMs + 5.5 * 3600000)
}

// The optional date is interpreted as IST wall-clock time (used for testing).
export function getDeliveryInfo(date?: Date): DeliveryInfo {
  const ist = date ?? nowAsIST()
  const dayOfWeek = ist.getDay()
  const beforeCutoff = ist.getHours() < SAME_DAY_CUTOFF_HOUR_IST

  if (SAME_DAY_DAYS.has(dayOfWeek) && beforeCutoff) {
    return {
      type: "same-day",
      label: "Delivery timing confirmed for each order",
      deliveryDay: DAY_NAMES[dayOfWeek],
      feeNote: FEE_NOTE,
    }
  }

  const nextDay = NEXT_DELIVERY_DAY[dayOfWeek]
  return {
    type: "next-day",
    label: "Delivery timing confirmed for each order",
    deliveryDay: DAY_NAMES[nextDay],
    feeNote: FEE_NOTE,
  }
}

export const DELIVERY_POLICY =
  "Delivery timing and charges are confirmed for each order."

export interface DeliveryDetails {
  address: string
  city: string
  pincode: string
  phone: string
  // Defaults to India. Anything else is an export order and cannot be checked out.
  country: string
}

export type DeliveryField = keyof DeliveryDetails

export const DELIVERY_MAX_LENGTH = {
  address: 200,
  city: 80,
  country: 60,
} as const

// Keeps the stored phone as 10 digits, whether the customer typed +91 or not.
export function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, "")
  return digits.length === 12 && digits.startsWith("91") ? digits.slice(2) : digits
}

export function normalizePincode(raw: string): string {
  return raw.replace(/\D/g, "")
}

// Shared by the cart checkout and the order API so both agree on what is valid.
export function validateDeliveryDetails(input: Partial<Record<DeliveryField, unknown>>): {
  value: DeliveryDetails
  errors: Partial<Record<DeliveryField, string>>
} {
  const address = typeof input.address === "string" ? input.address.trim() : ""
  const city = typeof input.city === "string" ? input.city.trim() : ""
  const pincode = typeof input.pincode === "string" ? normalizePincode(input.pincode) : ""
  const phone = typeof input.phone === "string" ? normalizePhone(input.phone) : ""
  const country = typeof input.country === "string" && input.country.trim() ? input.country.trim() : "India"

  const errors: Partial<Record<DeliveryField, string>> = {}

  if (!address) {
    errors.address = "Enter the delivery address"
  } else if (address.length > DELIVERY_MAX_LENGTH.address) {
    errors.address = `Keep the address under ${DELIVERY_MAX_LENGTH.address} characters`
  }

  if (!city) {
    errors.city = "Enter the city"
  } else if (city.length > DELIVERY_MAX_LENGTH.city) {
    errors.city = `Keep the city under ${DELIVERY_MAX_LENGTH.city} characters`
  }

  if (!/^\d{6}$/.test(pincode)) {
    errors.pincode = "Enter a 6-digit pincode"
  }

  if (!/^\d{10}$/.test(phone)) {
    errors.phone = "Enter a 10-digit phone number"
  }

  if (country.length > DELIVERY_MAX_LENGTH.country) {
    errors.country = "Keep the country name short"
  }

  return { value: { address, city, pincode, phone, country }, errors }
}
