// The hearing date as a small diary tile: the month in the mono hand above
// the day in the serif, on ledger paper. Used wherever a case is listed (chat,
// My cases), so a date always looks the same. Today or tomorrow: the tile
// turns marigold, the one colour that says "this matters now". Disposed cases
// show a scale instead.

import { Scale } from "lucide-react";
import { cn } from "@/lib/utils";

export function DateTile({ date, bcp47, soon, disposed, className }: { date?: string; bcp47: string; soon?: boolean; disposed?: boolean; className?: string }) {
  if (!date) {
    return (
      <span className={cn("grid size-16 shrink-0 place-items-center rounded-xl", disposed ? "bg-forest-soft text-forest" : "bg-ledger text-ink2", className)} aria-hidden>
        <Scale className="size-6" />
      </span>
    );
  }
  const d = new Date(`${date}T00:00:00+05:30`);
  const month = new Intl.DateTimeFormat(bcp47, { month: "short", timeZone: "Asia/Kolkata" }).format(d);
  const day = new Intl.DateTimeFormat(bcp47, { day: "numeric", timeZone: "Asia/Kolkata" }).format(d);
  return (
    <span
      className={cn("flex size-16 shrink-0 flex-col items-center justify-center overflow-hidden rounded-xl border", soon ? "border-marigold bg-marigold text-on-marigold" : "bg-ledger text-ink", className)}
      aria-hidden
    >
      <span className={cn("max-w-full truncate px-1 font-mono text-[0.6875rem] leading-none uppercase", soon ? "text-on-marigold" : "text-ink2")}>{month}</span>
      <span className="display tnum mt-1 text-[2rem] leading-none">{day}</span>
    </span>
  );
}
