// The tareekh itself, as the hero of a case file: the day in large numerals
// on the deep peacock panel (deep in both themes, never a glare), the month and weekday beside it, and how far away it
// is. Marigold when the date is today or tomorrow.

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
  const soon = daysAway >= 0 && daysAway <= 1;
  return (
    <figure
      className={cn("relative min-w-0 overflow-hidden rounded-lg bg-board px-5 pt-4 pb-5 text-board-ink", className)}
      aria-label={`${label}: ${weekday} ${day} ${month} ${year}`}
    >
      <span aria-hidden className="pointer-events-none absolute -top-16 -right-10 size-48 rounded-full bg-white/[0.06]" />
      <p className="relative text-sm font-medium text-board-ink/75" aria-hidden>
        {label}
      </p>
      <div className="reveal relative mt-1 flex items-end gap-3" aria-hidden>
        <span className={cn("tnum leading-[0.85] font-extrabold tracking-tight [font-stretch:115%]", size === "lg" ? "text-[5rem] sm:text-[5.75rem]" : "text-[4.25rem]")}>{day}</span>
        <span className="flex min-w-0 flex-col pb-1">
          <span className={cn("leading-none font-bold [overflow-wrap:anywhere]", size === "lg" ? "text-[1.6rem]" : "text-xl")}>{month}</span>
          <span className="mt-1.5 text-[0.95rem] text-board-ink/80">
            {weekday} <span className="tnum">{year}</span>
          </span>
        </span>
      </div>
      <figcaption className="relative mt-4">
        <span className={cn("inline-flex h-8 items-center rounded-lg px-3.5 text-sm font-semibold", soon ? "bg-tareekh text-tareekh-foreground" : "bg-board-ink/15 text-board-ink")}>{relative}</span>
      </figcaption>
    </figure>
  );
}
