import { Skeleton } from "@/components/ui/skeleton"

/**
 * Shown for the instant between a tap and the next screen's content, so the
 * admin never sits on a blank page or a frozen frame.
 */
export default function AdminLoading() {
  return (
    <div className="space-y-3" aria-busy="true">
      <Skeleton className="h-9 w-40 rounded-lg" />
      <div className="space-y-2">
        <Skeleton className="h-16 w-full rounded-xl" />
        <Skeleton className="h-16 w-full rounded-xl" />
        <Skeleton className="h-16 w-full rounded-xl" />
        <Skeleton className="h-16 w-full rounded-xl" />
        <Skeleton className="h-16 w-full rounded-xl" />
      </div>
    </div>
  )
}
