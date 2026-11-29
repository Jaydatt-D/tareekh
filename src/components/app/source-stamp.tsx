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
        "stamp-mark inline-flex items-center gap-1.5 px-2.5 py-0.5 text-xs font-medium",
        kind === "sample" ? "text-amber" : outdated ? "text-tareekh" : "text-seal",
        className,
      )}
    >
      <span>{label}</span>
      <span aria-hidden className="opacity-50">|</span>
      <span className="tnum" suppressHydrationWarning>
        {labels.checked} {when}
      </span>
    </span>
  );
}
