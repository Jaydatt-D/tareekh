// The tareekh itself: the one thing a litigant came for, so it is the one
// bold element on the screen. A wide, heavy red numeral with the month and
// weekday beside it, revealed once when a new answer arrives.

import { cn } from "@/lib/utils";

type Props = {
  date: string;
  bcp47: string;
  weekday: string;
  relative: string;
  daysAway: number;
  label: string;
  className?: string;
  size?: "md" | "lg";
};

export function CalendarLeaf({ date, bcp47, weekday, relative, daysAway, label, className, size = "lg" }: Props) {
  const d = new Date(`${date}T00:00:00+05:30`);
  const month = new Intl.DateTimeFormat(bcp47, { month: "long", timeZone: "Asia/Kolkata" }).format(d);
  const day = new Intl.DateTimeFormat(bcp47, { day: "numeric", timeZone: "Asia/Kolkata" }).format(d);
  const year = new Intl.DateTimeFormat(bcp47, { year: "numeric", timeZone: "Asia/Kolkata" }).format(d);
  const soon = daysAway >= 0 && daysAway <= 3;
  return (
    <figure className={cn("min-w-0", className)} aria-label={`${label}: ${weekday} ${day} ${month} ${year}`}>
      <p className="label text-sm text-file-muted" aria-hidden>
        {label}
      </p>
      <div className="reveal mt-1 flex items-end gap-3" aria-hidden>
        <span className={cn("date-numeral tnum text-tareekh", size === "lg" ? "text-[6.5rem] sm:text-[7.5rem]" : "text-[5rem]")}>{day}</span>
        <span className="flex min-w-0 flex-col pb-1">
          <span className={cn("display text-file-ink", size === "lg" ? "text-2xl sm:text-[1.7rem]" : "text-xl")}>{month}</span>
          <span className="text-base font-medium text-file-ink/80">
            {weekday} <span className="tnum text-file-muted">{year}</span>
          </span>
        </span>
      </div>
      <figcaption className="mt-3">
        <span className={cn("inline-flex h-8 items-center rounded-full px-3 text-sm font-semibold", soon ? "bg-tareekh text-white" : "bg-white/70 text-file-ink")}>{relative}</span>
      </figcaption>
    </figure>
  );
}
