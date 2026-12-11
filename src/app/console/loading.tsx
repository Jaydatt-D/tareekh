import { Skeleton } from "@/components/ui/skeleton";

// Console pages query the database on the server: show their shape meanwhile.
export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <Skeleton className="h-8 w-48 rounded-lg" />
      <Skeleton className="mt-3 h-4 w-96 max-w-full rounded" />
      <Skeleton className="mt-7 h-32 rounded-xl" />
      <Skeleton className="mt-6 h-20 rounded-xl" />
      <div className="mt-6 grid gap-6 xl:grid-cols-[3fr_2fr]">
        <Skeleton className="h-80 rounded-xl" />
        <Skeleton className="h-80 rounded-xl" />
      </div>
    </div>
  );
}
