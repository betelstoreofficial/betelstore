/** Shapes shared by the product list and its add / edit sheet. */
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
}

export type ProductForm = Omit<Product, "id">

export const emptyProduct: ProductForm = {
  name: "",
  origin: "",
  grade: "Grade A",
  price_per_100: 0,
  bulk_price_per_1000: 0,
  bulk_min_qty: 1000,
  unit: "leaves",
  available: true,
  description: "",
  tag: null,
  image_url: null,
}

export const grades = ["Premium A+", "Premium A", "Grade A", "Grade B+", "Grade B"]
export const tags = ["", "Best Seller", "Premium", "New Arrival"]
