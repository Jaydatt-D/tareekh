// The tareekh itself, as the hero of a case file: the day and month set
// large in the serif with a marigold band behind them (the diary's
// highlighter), the weekday and year under it, and how far away it is as a
// vermillion stamp that lands like the court's own: the one thing on the page
// that says "this matters now".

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
  const month = new Intl.DateTimeFormat(bcp47, { month: "short", timeZone: "Asia/Kolkata" }).format(d);
  const monthLong = new Intl.DateTimeFormat(bcp47, { month: "long", timeZone: "Asia/Kolkata" }).format(d);
  const day = new Intl.DateTimeFormat(bcp47, { day: "numeric", timeZone: "Asia/Kolkata" }).format(d);
  const year = new Intl.DateTimeFormat(bcp47, { year: "numeric", timeZone: "Asia/Kolkata" }).format(d);
  const past = daysAway < 0;
  return (
    <figure className={cn("relative min-w-0 px-5 pt-5 pb-5", className)} aria-label={`${label}: ${weekday} ${day} ${monthLong} ${year}`}>
      <p className="label" aria-hidden>
        {label}
      </p>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-x-4 gap-y-3" aria-hidden>
        <span className={cn("reveal display tnum max-w-full min-w-0 leading-[0.9] text-ink [overflow-wrap:anywhere] sm:whitespace-nowrap", size === "lg" ? "text-[3.25rem] min-[400px]:text-[4.5rem] sm:text-[5.25rem]" : "text-[3rem] min-[400px]:text-[3.75rem]")}>
          <span className="date-mark">
            {day} {month}
          </span>
        </span>
        <span className={cn("stamp-mark stamp-land mb-2 max-w-full", past && "[--stamp-turn:0deg]")}>{relative}</span>
      </div>
      <figcaption className="mt-3 text-[1.0625rem] font-medium text-ink" aria-hidden>
        {weekday} <span className="tnum font-normal text-ink2">· {year}</span>
      </figcaption>
    </figure>
  );
}
