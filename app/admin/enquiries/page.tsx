"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import {
  Clock,
  FileText,
  Package,
  RefreshCw,
  User,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  Dialog,
  DialogContent,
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
import { toast } from "sonner"

type EnquiryStatus = "new" | "contacted" | "quoted" | "closed"

interface Enquiry {
  id: string
  name: string
  business: string | null
  destination: string
  contact: string
  email: string | null
  variety: string | null
  quantity: string | null
  unit: string | null
  frequency: string | null
  needed_by: string | null
  airport: string | null
  notes: string | null
  status: EnquiryStatus
  created_at: string
  updated_at: string | null
}

const STATUSES: EnquiryStatus[] = ["new", "contacted", "quoted", "closed"]

function statusColor(status: string) {
  switch (status) {
    case "new": return "bg-sky-100 text-sky-800"
    case "contacted": return "bg-amber-100 text-amber-800"
    case "quoted": return "bg-violet-100 text-violet-800"
    case "closed": return "bg-green-100 text-green-800"
    default: return "bg-gray-100 text-gray-800"
  }
}

function formatDate(iso?: string | null, withTime = false) {
  if (!iso) return "-"
  return new Date(iso).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
  })
}

function GlassCard({
  icon: Icon,
  title,
  children,
  className = "",
}: {
  icon: React.ComponentType<{ className?: string }>
  title: string
  children: React.ReactNode
  className?: string
}) {
  return (
    <section
      className={`rounded-xl border border-white/70 bg-white/70 p-3.5 shadow-sm ring-1 ring-black/[0.04] backdrop-blur-md ${className}`}
    >
      <h4 className="mb-2 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        <Icon className="h-3.5 w-3.5" />
        {title}
      </h4>
      {children}
    </section>
  )
}

function FieldRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1">
      <dt className="shrink-0 text-[11px] uppercase tracking-wide text-muted-foreground">
        {label}
      </dt>
      <dd className="min-w-0 text-right text-sm break-words">{children}</dd>
    </div>
  )
}

export default function AdminEnquiriesPage() {
  const [enquiries, setEnquiries] = useState<Enquiry[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [filter, setFilter] = useState<"all" | EnquiryStatus>("all")
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [updatingId, setUpdatingId] = useState<string | null>(null)

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true)
    else setLoading(true)
    try {
      const res = await fetch("/api/admin/enquiries", { cache: "no-store" })
      if (!res.ok) throw new Error("Failed to load enquiries")
      const data = await res.json()
      setEnquiries(Array.isArray(data) ? data : [])
    } catch (err) {
      console.error(err)
      toast.error("Could not load export enquiries")
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: enquiries.length }
    for (const s of STATUSES) c[s] = 0
    for (const e of enquiries) c[e.status] = (c[e.status] ?? 0) + 1
    return c
  }, [enquiries])

  const filtered = useMemo(
    () => (filter === "all" ? enquiries : enquiries.filter((e) => e.status === filter)),
    [enquiries, filter]
  )

  const selected = enquiries.find((e) => e.id === selectedId) ?? null

  async function updateStatus(id: string, status: EnquiryStatus) {
    const previous = enquiries
    setUpdatingId(id)
    setEnquiries((prev) => prev.map((e) => (e.id === id ? { ...e, status } : e)))
    try {
      const res = await fetch("/api/admin/enquiries", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status }),
      })
      if (!res.ok) throw new Error("Failed to update status")
      const updated = await res.json()
      setEnquiries((prev) => prev.map((e) => (e.id === id ? { ...e, ...updated } : e)))
      toast.success(`Status set to ${status}`)
    } catch {
      setEnquiries(previous)
      toast.error("Failed to update status")
    } finally {
      setUpdatingId(null)
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-[family-name:var(--font-heading)] text-2xl font-bold">
            Export Enquiries
          </h2>
          <p className="text-xs text-muted-foreground">
            {loading
              ? "Loading enquiries..."
              : `${enquiries.length} enquir${enquiries.length === 1 ? "y" : "ies"} · newest first`}
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => load(true)} disabled={refreshing}>
          <RefreshCw className={`mr-1 h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {(["all", ...STATUSES] as const).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setFilter(s)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium capitalize transition-colors ${
              filter === s
                ? "border-primary/30 bg-primary text-primary-foreground"
                : "border-border bg-background/60 text-muted-foreground hover:bg-accent"
            }`}
          >
            {s}
            <span className="tabular-nums opacity-70">{counts[s] ?? 0}</span>
          </button>
        ))}
      </div>

      {/* Desktop table */}
      <div className="hidden overflow-hidden rounded-xl border border-white/70 bg-white/70 shadow-sm ring-1 ring-black/[0.04] backdrop-blur-md md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Enquiry</TableHead>
              <TableHead>Destination</TableHead>
              <TableHead>Requirement</TableHead>
              <TableHead>Contact</TableHead>
              <TableHead>Received</TableHead>
              <TableHead className="w-[150px]">Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <TableRow key={i}>
                  {Array.from({ length: 6 }).map((_, j) => (
                    <TableCell key={j}><Skeleton className="h-4 w-20" /></TableCell>
                  ))}
                </TableRow>
              ))
            ) : filtered.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="py-10 text-center text-muted-foreground">
                  {enquiries.length === 0
                    ? "No export enquiries yet. Submissions from the Export page will appear here."
                    : `No ${filter} enquiries.`}
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((e) => (
                <TableRow
                  key={e.id}
                  className="cursor-pointer transition-colors hover:bg-accent/50"
                  onClick={() => setSelectedId(e.id)}
                >
                  <TableCell className="max-w-[220px]">
                    <p className="truncate font-medium">{e.name}</p>
                    {e.business && (
                      <p className="truncate text-xs text-muted-foreground">{e.business}</p>
                    )}
                  </TableCell>
                  <TableCell className="max-w-[160px]">
                    <p className="truncate">{e.destination}</p>
                  </TableCell>
                  <TableCell className="max-w-[200px]">
                    <p className="truncate text-sm">{e.variety || "-"}</p>
                    {(e.quantity || e.unit) && (
                      <p className="truncate text-xs text-muted-foreground">
                        {[e.quantity, e.unit].filter(Boolean).join(" ")}
                      </p>
                    )}
                  </TableCell>
                  <TableCell className="max-w-[180px]">
                    <p className="truncate text-sm tabular-nums">{e.contact}</p>
                    {e.email && (
                      <p className="truncate text-xs text-muted-foreground">{e.email}</p>
                    )}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-muted-foreground">
                    {formatDate(e.created_at)}
                  </TableCell>
                  <TableCell onClick={(ev) => ev.stopPropagation()}>
                    <Select
                      value={e.status}
                      onValueChange={(v) => updateStatus(e.id, v as EnquiryStatus)}
                      disabled={updatingId === e.id}
                    >
                      <SelectTrigger
                        className={`h-8 w-[128px] border-0 text-xs font-medium ${statusColor(e.status)}`}
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {STATUSES.map((s) => (
                          <SelectItem key={s} value={s} className="capitalize">
                            {s}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {/* Phone cards */}
      <div className="space-y-2.5 md:hidden">
        {loading ? (
          Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28 w-full rounded-xl" />
          ))
        ) : filtered.length === 0 ? (
          <p className="rounded-xl border border-white/70 bg-white/70 p-6 text-center text-sm text-muted-foreground">
            {enquiries.length === 0
              ? "No export enquiries yet. Submissions from the Export page will appear here."
              : `No ${filter} enquiries.`}
          </p>
        ) : (
          filtered.map((e) => (
            <div
              key={e.id}
              role="button"
              tabIndex={0}
              onClick={() => setSelectedId(e.id)}
              onKeyDown={(ev) => ev.key === "Enter" && setSelectedId(e.id)}
              className="w-full rounded-xl border border-white/70 bg-white/70 p-3.5 text-left shadow-sm ring-1 ring-black/[0.04] backdrop-blur-md transition-colors hover:bg-white/90"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-semibold">{e.name}</p>
                  {e.business && (
                    <p className="truncate text-xs text-muted-foreground">{e.business}</p>
                  )}
                </div>
                <Badge variant="secondary" className={`shrink-0 capitalize ${statusColor(e.status)}`}>
                  {e.status}
                </Badge>
              </div>
              <div className="mt-1.5 space-y-0.5 text-xs text-muted-foreground">
                <p className="truncate">{e.destination}</p>
                <p className="truncate">
                  {[e.variety, [e.quantity, e.unit].filter(Boolean).join(" ")]
                    .filter(Boolean)
                    .join(" · ") || "-"}
                </p>
              </div>
              <div className="mt-2 flex items-center justify-between gap-2 border-t border-dashed border-black/5 pt-2 text-[11px] text-muted-foreground">
                <span className="tabular-nums">{e.contact}</span>
                <span>{formatDate(e.created_at)}</span>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Enquiry detail */}
      <Dialog open={!!selected} onOpenChange={(open) => !open && setSelectedId(null)}>
        <DialogContent className="max-h-[92vh] w-[calc(100vw-1.5rem)] gap-0 overflow-y-auto p-0 sm:max-w-2xl lg:max-w-3xl">
          <DialogHeader className="sticky top-0 z-10 gap-2 border-b bg-background/95 px-4 py-3 backdrop-blur sm:px-5">
            <div className="pr-8">
              <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                Export enquiry
              </p>
              <DialogTitle className="break-words text-base font-semibold leading-snug sm:text-lg">
                {selected?.name}
                {selected?.business ? ` · ${selected.business}` : ""}
              </DialogTitle>
            </div>
            {selected && (
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="secondary" className={`capitalize ${statusColor(selected.status)}`}>
                  {selected.status}
                </Badge>
                <span className="text-[11px] text-muted-foreground">
                  Received {formatDate(selected.created_at, true)}
                </span>
              </div>
            )}
          </DialogHeader>

          {selected && (
            <div className="space-y-4 bg-gradient-to-br from-primary/[0.06] via-background to-secondary/40 px-4 py-4 sm:px-5">
              <div className="grid gap-3 sm:grid-cols-2">
                <GlassCard icon={User} title="Who">
                  <dl className="divide-y divide-dashed divide-black/5">
                    <FieldRow label="Name">
                      <span className="font-medium">{selected.name}</span>
                    </FieldRow>
                    {selected.business && (
                      <FieldRow label="Business">{selected.business}</FieldRow>
                    )}
                    <FieldRow label="WhatsApp / phone">
                      <a
                        href={`tel:${selected.contact}`}
                        className="tabular-nums text-primary hover:underline"
                      >
                        {selected.contact}
                      </a>
                    </FieldRow>
                    {selected.email && (
                      <FieldRow label="Email">
                        <a
                          href={`mailto:${selected.email}`}
                          className="break-all text-primary hover:underline"
                        >
                          {selected.email}
                        </a>
                      </FieldRow>
                    )}
                    <FieldRow label="Destination">{selected.destination}</FieldRow>
                  </dl>
                </GlassCard>

                <GlassCard icon={Package} title="Requirement">
                  <dl className="divide-y divide-dashed divide-black/5">
                    <FieldRow label="Variety">{selected.variety || "-"}</FieldRow>
                    <FieldRow label="Quantity">
                      {[selected.quantity, selected.unit].filter(Boolean).join(" ") || "-"}
                    </FieldRow>
                    <FieldRow label="How often">{selected.frequency || "-"}</FieldRow>
                    <FieldRow label="Needed by">{selected.needed_by || "-"}</FieldRow>
                    <FieldRow label="Nearest airport">{selected.airport || "-"}</FieldRow>
                  </dl>
                </GlassCard>
              </div>

              <GlassCard icon={FileText} title="Notes">
                {selected.notes ? (
                  <p className="whitespace-pre-wrap text-sm leading-snug break-words">
                    {selected.notes}
                  </p>
                ) : (
                  <p className="text-sm text-muted-foreground">No notes.</p>
                )}
              </GlassCard>

              <section className="grid gap-3 rounded-xl border border-white/70 bg-white/70 p-3.5 shadow-sm ring-1 ring-black/[0.04] backdrop-blur-md sm:grid-cols-2">
                <div>
                  <h4 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    Status
                  </h4>
                  <Select
                    value={selected.status}
                    onValueChange={(v) => updateStatus(selected.id, v as EnquiryStatus)}
                    disabled={updatingId === selected.id}
                  >
                    <SelectTrigger className="h-9 w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {STATUSES.map((s) => (
                        <SelectItem key={s} value={s} className="capitalize">
                          {s}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-0.5 text-[11px] text-muted-foreground sm:self-end sm:text-right">
                  <p className="flex items-center gap-1 sm:justify-end">
                    <Clock className="h-3 w-3" /> Received {formatDate(selected.created_at, true)}
                  </p>
                  {selected.updated_at && (
                    <p>Updated {formatDate(selected.updated_at, true)}</p>
                  )}
                </div>
              </section>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
