// The tareekh itself, as a leaf torn from a wall calendar: month band,
// a big red numeral, the weekday, and how far away it is. This is the one
// thing a litigant came for, so it is the one bold element on the screen.

import { cn } from "@/lib/utils";

type Props = {
  date: string;
  bcp47: string;
  weekday: string;
  relative: string;
  daysAway: number;
  className?: string;
  size?: "md" | "lg";
};

export function CalendarLeaf({ date, bcp47, weekday, relative, daysAway, className, size = "lg" }: Props) {
  const d = new Date(`${date}T00:00:00+05:30`);
  const month = new Intl.DateTimeFormat(bcp47, { month: "long", timeZone: "Asia/Kolkata" }).format(d);
  const day = new Intl.DateTimeFormat(bcp47, { day: "numeric", timeZone: "Asia/Kolkata" }).format(d);
  const year = d.getFullYear();
  const soon = daysAway >= 0 && daysAway <= 3;
  return (
    <figure
      className={cn(
        "leaf-in relative shrink-0 select-none overflow-hidden rounded-lg bg-white text-center shadow-[0_1px_0_#dde0ea,0_10px_24px_-14px_rgba(22,28,56,0.35)] ring-1 ring-border",
        size === "lg" ? "w-[9.5rem] sm:w-[11rem]" : "w-[7.5rem]",
        className,
      )}
      aria-label={`${weekday} ${day} ${month} ${year}`}
    >
      <div className="relative bg-stamp px-3 pt-3 pb-2 text-white">
        <span aria-hidden className="absolute top-1.5 left-5 size-2 rounded-full bg-paper/90" />
        <span aria-hidden className="absolute top-1.5 right-5 size-2 rounded-full bg-paper/90" />
        <div className={cn("font-semibold leading-tight", size === "lg" ? "text-base sm:text-lg" : "text-sm")}>{month}</div>
        <div className="tnum text-xs text-white/75">{year}</div>
      </div>
      <div className={cn("date-numeral tnum text-tareekh", size === "lg" ? "pt-3 text-[5.25rem] sm:text-[6.25rem]" : "pt-2 text-[3.75rem]")}>{day}</div>
      <figcaption className="px-2 pt-1 pb-3">
        <div className={cn("font-semibold text-ink", size === "lg" ? "text-base" : "text-sm")}>{weekday}</div>
        <div
          className={cn(
            "mx-auto mt-1.5 inline-block rounded-full px-2.5 py-0.5 text-sm font-medium",
            soon ? "bg-tareekh/10 text-tareekh" : "bg-seal-soft text-seal",
          )}
        >
          {relative}
        </div>
      </figcaption>
    </figure>
  );
}
