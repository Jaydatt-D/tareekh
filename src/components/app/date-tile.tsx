// The hearing date as a small calendar tile: the day large, the month short
// above it. Used wherever a case is listed (chat, My cases), so a date always
// looks the same. Disposed cases show a scale instead.

import { Scale } from "lucide-react";
import { cn } from "@/lib/utils";

export function DateTile({ date, bcp47, soon, disposed, className }: { date?: string; bcp47: string; soon?: boolean; disposed?: boolean; className?: string }) {
  if (!date) {
    return (
      <span className={cn("grid size-16 shrink-0 place-items-center rounded-xl", disposed ? "bg-seal-soft text-seal" : "bg-muted text-muted-foreground", className)} aria-hidden>
        <Scale className="size-6" />
      </span>
    );
  }
  const d = new Date(`${date}T00:00:00+05:30`);
  const month = new Intl.DateTimeFormat(bcp47, { month: "short", timeZone: "Asia/Kolkata" }).format(d);
  const day = new Intl.DateTimeFormat(bcp47, { day: "numeric", timeZone: "Asia/Kolkata" }).format(d);
  return (
    <span className={cn("flex size-16 shrink-0 flex-col items-center justify-center overflow-hidden rounded-xl", soon ? "bg-tareekh text-tareekh-foreground" : "bg-board text-board-ink", className)} aria-hidden>
      <span className="text-[0.72rem] leading-none font-semibold opacity-85">{month}</span>
      <span className="tnum mt-0.5 text-[1.75rem] leading-none font-extrabold [font-stretch:115%]">{day}</span>
    </span>
  );
}
