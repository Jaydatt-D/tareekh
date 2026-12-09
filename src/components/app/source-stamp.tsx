// Provenance, as a small outlined tag: where this information came from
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
        "inline-flex max-w-full flex-col items-end rounded-lg border-[1.5px] border-current px-2 py-1 text-right leading-tight",
        kind === "sample" ? "text-amber" : outdated ? "text-tareekh" : "text-seal",
        className,
      )}
    >
      <span className="text-[0.82rem] font-bold">{label}</span>
      <span className="tnum text-[0.72rem] font-medium" suppressHydrationWarning>
        {labels.checked} {when}
      </span>
    </span>
  );
}
