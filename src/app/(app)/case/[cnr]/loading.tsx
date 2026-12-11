import { Skeleton } from "@/components/ui/skeleton";

// While the court record is fetched: the case page's shape, in grey.
export default function Loading() {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-4 pb-16 sm:px-6" aria-busy="true" aria-label="Loading the case">
      <Skeleton className="h-10 w-36 rounded-full" />
      <div className="mt-3 grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-8">
        <div className="space-y-5">
          <Skeleton className="h-40 rounded-3xl" />
          <Skeleton className="h-[34rem] rounded-3xl" />
        </div>
        <div className="space-y-5">
          <Skeleton className="h-64 rounded-3xl" />
          <Skeleton className="h-28 rounded-3xl" />
        </div>
      </div>
    </div>
  );
}
