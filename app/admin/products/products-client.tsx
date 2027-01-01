"use client"

import { isCalcutta, quantityRules } from "@/lib/product-units"
import { adminFetch, hasAdmin, seedAdmin } from "@/lib/admin-cache"

import { useEffect, useState, useCallback, useRef } from "react"
import Image from "next/image"
import { ImageIcon, Plus, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Skeleton } from "@/components/ui/skeleton"
import { toast } from "sonner"
import { createClient } from "@/lib/supabase/client"
import { emptyProduct, type Product, type ProductForm } from "./product-types"
import dynamic from "next/dynamic"
import { proxyImageUrl } from "@/lib/utils"

// The add / edit sheet is only fetched when he opens it.
const ProductDialog = dynamic(() => import("./product-dialog"), { ssr: false })

export default function ProductsClient({ initialProducts }: { initialProducts: Product[] }) {
  const PRODUCTS_URL = "/api/admin/products"
  const [products, setProducts] = useState<Product[]>(() => {
    seedAdmin(PRODUCTS_URL, initialProducts)
    return initialProducts
  })
  const [loading, setLoading] = useState(false)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [editingProduct, setEditingProduct] = useState<Product | null>(null)
  const [form, setForm] = useState(emptyProduct)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [imagePreview, setImagePreview] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const fetchProducts = useCallback((force = false) => {
    if (!hasAdmin(PRODUCTS_URL)) setLoading(true)
    adminFetch<Product[]>(PRODUCTS_URL, force)
      .then((data) => {
        if (Array.isArray(data)) setProducts(data)
        else throw new Error("Invalid response")
      })
      .catch((err) => {
        console.error(err)
        toast.error("Failed to load products")
      })
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => { fetchProducts() }, [fetchProducts])

  function openCreate() {
    setEditingProduct(null)
    setForm(emptyProduct)
    setImagePreview(null)
    setDialogOpen(true)
  }

  function openEdit(product: Product) {
    setEditingProduct(product)
    setForm({
      name: product.name,
      origin: product.origin,
      grade: product.grade,
      price_per_100: product.price_per_100,
      bulk_price_per_1000: product.bulk_price_per_1000,
      bulk_min_qty: product.bulk_min_qty,
      unit: product.unit,
      available: product.available,
      description: product.description,
      tag: product.tag ?? null,
      image_url: product.image_url ?? null,
    })
    setImagePreview(product.image_url ?? null)
    setDialogOpen(true)
  }

  async function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return

    // Validate file
    if (!file.type.startsWith("image/")) {
      toast.error("Please select an image file")
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Image must be less than 5MB")
      return
    }

    setUploading(true)
    try {
      const supabase = createClient()
      const fileExt = file.name.split(".").pop()
      const fileName = `${Date.now()}-${Math.random().toString(36).substring(2, 7)}.${fileExt}`

      const { error } = await supabase.storage
        .from("product-images")
        .upload(fileName, file, { cacheControl: "3600", upsert: false })

      if (error) throw error

      const { data: urlData } = supabase.storage
        .from("product-images")
        .getPublicUrl(fileName)

      setForm({ ...form, image_url: urlData.publicUrl })
      setImagePreview(urlData.publicUrl)
      toast.success("Image uploaded")
    } catch (err) {
      console.error("Upload error:", err)
      toast.error("Failed to upload image")
    } finally {
      setUploading(false)
    }
  }

  function removeImage() {
    setForm({ ...form, image_url: null })
    setImagePreview(null)
    if (fileInputRef.current) fileInputRef.current.value = ""
  }

  async function handleSave() {
    if (!isCalcutta(form) && form.bulk_price_per_1000 > 0 && form.price_per_100 > 0 && form.bulk_price_per_1000 / 10 >= form.price_per_100) {
      toast.error("Bulk price per 1000 must be cheaper than 10× daily price per 100")
      return
    }
    setSaving(true)
    try {
      const isEdit = !!editingProduct
      const res = await fetch("/api/admin/products", {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(isEdit ? { id: editingProduct.id, ...form } : form),
      })

      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || "Failed to save product")
      }

      toast.success(isEdit ? "Product updated" : "Product created")
      setDialogOpen(false)
      fetchProducts(true)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to save product")
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleteId) return
    try {
      const res = await fetch(`/api/admin/products?id=${deleteId}`, { method: "DELETE" })
      if (!res.ok) throw new Error("Failed to delete")
      toast.success("Product deleted")
      fetchProducts(true)
    } catch {
      toast.error("Failed to delete product")
    } finally {
      setDeleteId(null)
    }
  }

  async function toggleAvailability(product: Product) {
    try {
      const res = await fetch("/api/admin/products", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: product.id, available: !product.available }),
      })
      if (!res.ok) throw new Error("Failed to update")
      fetchProducts(true)
    } catch {
      toast.error("Failed to toggle availability")
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-end">
        <Button onClick={openCreate} size="sm">
          <Plus className="mr-1 h-4 w-4" />
          Add Product
        </Button>
      </div>

      {loading ? (
        <div className="space-y-2">
          {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-16 w-full rounded-xl" />)}
        </div>
      ) : products.length === 0 ? (
        <p className="py-8 text-center text-[13px] text-[var(--adm-ink-2)]">No products yet. Add your first product.</p>
      ) : (
        <div className="space-y-2">
          {products.map((product) => (
            <div key={product.id} className="flex items-center gap-3 rounded-xl border border-[var(--adm-line)] bg-white px-3 py-2.5">
              {product.image_url ? (
                <Image
                  src={proxyImageUrl(product.image_url)!}
                  alt={product.name}
                  width={36}
                  height={36}
                  className="h-9 w-9 shrink-0 rounded-lg object-cover"
                />
              ) : (
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#f1f3ee]">
                  <ImageIcon className="h-4 w-4 text-[var(--adm-ink-2)]" />
                </div>
              )}
              <button type="button" onClick={() => openEdit(product)} className="min-w-0 flex-1 text-left">
                <div className="text-[13px] font-medium leading-tight">{product.name}</div>
                <div className="mt-0.5 text-[11px] leading-snug text-[var(--adm-ink-2)]">
                  {product.origin} · {product.grade}
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                  <span className="text-[12px] font-semibold tabular-nums">
                    {"\u20B9"}{product.price_per_100.toLocaleString("en-IN")}
                    <span className="text-[11px] font-normal text-[var(--adm-ink-2)]"> / {quantityRules(product).rate}</span>
                  </span>
                  {product.tag && product.tag !== "none" && (
                    <span className="rounded-full bg-[#edf4ed] px-2 py-0.5 text-[10px] font-medium text-[var(--adm-green)]">
                      {product.tag}
                    </span>
                  )}
                </div>
              </button>
              {/* 44px tap target, the switch itself stays small and aligned */}
              <label className="-m-2 flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center">
                <Switch
                  className="shrink-0"
                  checked={product.available}
                  onCheckedChange={() => toggleAvailability(product)}
                  aria-label={`Available: ${product.name}`}
                />
              </label>
            </div>
          ))}
        </div>
      )}

      {dialogOpen && (
        <ProductDialog
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          editing={editingProduct}
          form={form}
          setForm={setForm}
          imagePreview={imagePreview}
          uploading={uploading}
          fileInputRef={fileInputRef}
          onImageUpload={handleImageUpload}
          onRemoveImage={removeImage}
          onSave={handleSave}
          onRequestDelete={(id) => {
            setDialogOpen(false)
            setDeleteId(id)
          }}
          saving={saving}
        />
      )}

      {/* Delete Confirmation */}
      <AlertDialog open={!!deleteId} onOpenChange={(open) => !open && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Product</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete this product? This will also remove it from mandi rates. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
