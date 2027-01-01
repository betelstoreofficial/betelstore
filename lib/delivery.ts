// The delivery details a customer fills in at checkout, and the rules that keep
// them the same in the cart and in the order API.
//
// Where a delivery goes (local courier or transport) is decided in
// ./delivery-zones.ts from the pincode's road distance from the store.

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
