import { Skeleton } from "@/components/ui/skeleton";

// Console pages query the database on the server: show their shape meanwhile.
export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <Skeleton className="h-8 w-48 rounded-lg" />
      <Skeleton className="mt-3 h-4 w-96 max-w-full rounded" />
      <div className="mt-7 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-28 rounded-2xl" />
        ))}
      </div>
      <Skeleton className="mt-6 h-80 rounded-2xl" />
    </div>
  );
}
