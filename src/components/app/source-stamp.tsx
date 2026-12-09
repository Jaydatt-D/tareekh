// Provenance, shaped like a rubber stamp: where this information came from
// and when it was checked. Sample data is never mistaken for a real case.

import { cn } from "@/lib/utils";

export function SourceStamp({
  kind,
  observedAt,
  bcp47,
  labels,
  outdated,
  className,
}: {
  kind: "live" | "cache" | "sample";
  observedAt: string;
  bcp47: string;
  labels: { sampleData: string; liveData: string; savedCopy: string; checked: string };
  outdated?: boolean;
  className?: string;
}) {
  const when = new Intl.DateTimeFormat(bcp47, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(new Date(observedAt));
  const label = kind === "sample" ? labels.sampleData : kind === "live" && !outdated ? labels.liveData : labels.savedCopy;
  return (
    <span
      className={cn(
        "stamp-mark inline-flex max-w-full -rotate-2 flex-col items-center bg-white/70 px-3 py-1 text-center leading-tight",
        kind === "sample" ? "text-amber" : outdated ? "text-tareekh" : "text-seal",
        className,
      )}
    >
      <span className="label text-sm">{label}</span>
      <span className="tnum text-[0.72rem]" suppressHydrationWarning>
        {labels.checked} {when}
      </span>
    </span>
  );
}
