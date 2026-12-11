// Provenance, as a small pill: where this information came from and when it
// was checked. Sample (demo) cases carry no stamp.

import { cn } from "@/lib/utils";

export function SourceStamp({
  kind,
  observedAt,
  bcp47,
  labels,
  outdated,
  className,
}: {
  kind: "live" | "cache" | "sample" | "mine";
  observedAt: string;
  bcp47: string;
  labels: { liveData: string; savedCopy: string; checked: string };
  outdated?: boolean;
  className?: string;
}) {
  // Sample cases carry no stamp; a case the person added shows "added by you" elsewhere.
  if (kind === "sample" || kind === "mine") return null;
  const when = new Intl.DateTimeFormat(bcp47, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(new Date(observedAt));
  const label = kind === "live" && !outdated ? labels.liveData : labels.savedCopy;
  const tone = outdated ? "bg-tareekh/10 text-tareekh" : "bg-seal-soft text-seal";
  return (
    <span className={cn("inline-flex max-w-full flex-wrap items-center gap-x-1.5 rounded-md px-2.5 py-1 text-xs leading-tight", tone, className)}>
      <span className="size-1.5 shrink-0 rounded-full bg-current" aria-hidden />
      <span className="font-semibold">{label}</span>
      <span className="tnum" suppressHydrationWarning>
        · {labels.checked} {when}
      </span>
    </span>
  );
}
