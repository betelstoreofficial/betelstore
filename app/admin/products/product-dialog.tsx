"use client"

import type { ChangeEvent, RefObject } from "react"
import Image from "next/image"
import { Trash2, Upload } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Switch } from "@/components/ui/switch"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { isCalcutta, quantityRules } from "@/lib/product-units"
import { grades, tags, type Product, type ProductForm } from "./product-types"

/**
 * The add / edit sheet. Loaded only when it is opened, so the product list
 * does not carry the form's code on first paint.
 */
export default function ProductDialog({
  open,
  onOpenChange,
  editing,
  form,
  setForm,
  imagePreview,
  uploading,
  fileInputRef,
  onImageUpload,
  onRemoveImage,
  onSave,
  onRequestDelete,
  saving,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  editing: Product | null
  form: ProductForm
  setForm: (form: ProductForm) => void
  imagePreview: string | null
  uploading: boolean
  fileInputRef: RefObject<HTMLInputElement | null>
  onImageUpload: (event: ChangeEvent<HTMLInputElement>) => void
  onRemoveImage: () => void
  onSave: () => void
  onRequestDelete: (id: string) => void
  saving: boolean
}) {
  return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Product" : "Add Product"}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            {/* Image Upload */}
            <div className="grid gap-2">
              <Label>Product Image</Label>
              {imagePreview ? (
                <div className="relative w-full">
                  <Image
                    src={imagePreview}
                    alt="Product preview"
                    width={400}
                    height={200}
                    className="h-48 w-full rounded-lg border border-border object-cover"
                  />
                  <button
                    onClick={onRemoveImage}
                    className="absolute right-2 top-2 rounded-full bg-black/70 p-1.5 text-white shadow-md hover:bg-black/90"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="flex h-36 cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-border bg-secondary/30 transition-colors hover:border-primary/50 hover:bg-secondary/50"
                >
                  {uploading ? (
                    <div className="flex flex-col items-center gap-2">
                      <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                      <span className="text-xs text-muted-foreground">Uploading...</span>
                    </div>
                  ) : (
                    <>
                      <Upload className="h-8 w-8 text-muted-foreground/50" />
                      <span className="text-xs text-muted-foreground">Click to upload image</span>
                      <span className="text-[10px] text-muted-foreground/70">JPG, PNG, WebP - max 5MB</span>
                    </>
                  )}
                </div>
              )}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={onImageUpload}
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="name">Name</Label>
              <Input id="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-2">
                <Label htmlFor="origin">Origin</Label>
                <Input id="origin" value={form.origin} onChange={(e) => setForm({ ...form, origin: e.target.value })} />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="grade">Grade</Label>
                <Select value={form.grade} onValueChange={(v) => setForm({ ...form, grade: v })}>
                  <SelectTrigger id="grade"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {grades.map((g) => (
                      <SelectItem key={g} value={g}>{g}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-2">
                <Label htmlFor="price">Price {quantityRules(form).rate}</Label>
                <Input id="price" type="number" value={form.price_per_100} onChange={(e) => {
                  const price = Number(e.target.value)
                  setForm({ ...form, price_per_100: price, bulk_price_per_1000: Math.round(price * 9.5) })
                }} />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="bulk_price">{isCalcutta(form) ? "Bharti bulk price: 5% off at 4+ bhartis" : "Bulk Price per 1000 leaves"}</Label>
                <Input id="bulk_price" disabled={isCalcutta(form)} type="number" value={form.bulk_price_per_1000} onChange={(e) => setForm({ ...form, bulk_price_per_1000: Number(e.target.value) })} />
              </div>
            </div>
            {!isCalcutta(form) && form.price_per_100 > 0 && form.bulk_price_per_1000 > 0 && (
              <p className={`text-xs ${form.bulk_price_per_1000 / 10 >= form.price_per_100 ? "text-destructive font-medium" : "text-muted-foreground"}`}>
                {form.bulk_price_per_1000 / 10 >= form.price_per_100
                  ? `⚠ Bulk rate (₹${(form.bulk_price_per_1000 / 10).toFixed(0)}/100) is not cheaper than daily (₹${form.price_per_100}/100)`
                  : `Bulk rate: ₹${(form.bulk_price_per_1000 / 10).toFixed(0)} per 100 leaves (${Math.round((1 - form.bulk_price_per_1000 / 10 / form.price_per_100) * 100)}% off)`}
              </p>
            )}
            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-2">
                <Label htmlFor="bulk_min">{isCalcutta(form) ? "Bharti threshold: 4 (automatic)" : "Bulk Min (leaves)"}</Label>
                <Input id="bulk_min" disabled={isCalcutta(form)} type="number" value={form.bulk_min_qty} onChange={(e) => setForm({ ...form, bulk_min_qty: Number(e.target.value) })} />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="tag">Tag</Label>
                <Select value={form.tag ?? ""} onValueChange={(v) => setForm({ ...form, tag: v || null })}>
                  <SelectTrigger id="tag"><SelectValue placeholder="None" /></SelectTrigger>
                  <SelectContent>
                    {tags.map((t) => (
                      <SelectItem key={t} value={t || "none"}>{t || "None"}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="description">Description</Label>
              <Textarea id="description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={3} />
            </div>
            <div className="flex items-center gap-2">
              <Switch id="available" checked={form.available} onCheckedChange={(v) => setForm({ ...form, available: v })} />
              <Label htmlFor="available">Available</Label>
            </div>
          </div>
          <DialogFooter>
            {editing && (
              <Button
                variant="ghost"
                className="mr-auto text-destructive hover:bg-destructive/10 hover:text-destructive"
                onClick={() => {
                  const id = editing.id
                  onOpenChange(false)
                  onRequestDelete(id)
                }}
              >
                <Trash2 className="mr-1 h-4 w-4" /> Delete
              </Button>
            )}
            <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button onClick={onSave} disabled={saving || uploading || !form.name}>
              {saving ? "Saving..." : editing ? "Update" : "Create"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>  )
}
