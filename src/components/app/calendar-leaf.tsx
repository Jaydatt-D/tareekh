// The tareekh itself, set as a station board: the day in wide, heavy
// numerals, the month and weekday beside it, and how far away it is.
// Revealed once when a new answer arrives.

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
    <figure className={cn("board min-w-0 rounded-[1.4rem] px-6 pt-5 pb-6", className)} aria-label={`${label}: ${weekday} ${day} ${month} ${year}`}>
      <p className="text-[0.95rem] font-semibold" aria-hidden>
        {label}
      </p>
      <div className="reveal mt-2 flex items-end gap-3.5" aria-hidden>
        <span className={cn("date-numeral tnum", size === "lg" ? "text-[6.75rem] sm:text-[7.5rem]" : "text-[5.25rem]")}>{day}</span>
        <span className="flex min-w-0 flex-col pb-0.5">
          <span className={cn("font-bold leading-none [font-stretch:112%]", size === "lg" ? "text-[1.9rem]" : "text-2xl")}>{month}</span>
          <span className="mt-1.5 text-[1.05rem] font-semibold">
            {weekday} <span className="tnum">{year}</span>
          </span>
        </span>
      </div>
      <figcaption className="mt-4">
        <span className={cn("inline-flex h-9 items-center rounded-full px-4 text-[0.95rem] font-bold", soon ? "bg-tareekh text-white" : "bg-board-ink text-board")}>{relative}</span>
      </figcaption>
    </figure>
  );
}
