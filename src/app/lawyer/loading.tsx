import { Skeleton } from "@/components/ui/skeleton";

// Lawyer pages read the database on the server: their shape shows at once,
// fading in only if the wait lasts, so a quick page change never flashes it.
export default function Loading() {
  return (
    <div className="late-in" aria-busy="true" aria-label="Loading">
      <Skeleton className="h-11 w-64 max-w-full rounded-lg" />
      <Skeleton className="mt-3 h-4 w-96 max-w-full rounded" />
      <div className="mt-8 grid gap-4 sm:grid-cols-3">
        <Skeleton className="h-28 rounded-xl" />
        <Skeleton className="h-28 rounded-xl" />
        <Skeleton className="h-28 rounded-xl" />
      </div>
      <div className="mt-6 space-y-2.5">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-14 rounded-xl" />
        ))}
      </div>
    </div>
  );
}
