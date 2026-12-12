"use client";

// A month of the diary, beside My cases: the hearing dates marked in
// marigold, today ringed. It opens on the month of the nearest hearing, and
// the arrows turn the page.

import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

type Mark = { date: string; title: string };

const iso = (y: number, m: number, d: number) => `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

export function MonthCalendar({ dates, today, bcp47 }: { dates: Mark[]; today: string; bcp47: string }) {
  const sorted = [...dates].sort((a, b) => a.date.localeCompare(b.date));
  const start = sorted[0]?.date ?? today;
  const [shift, setShift] = useState(0);
  if (!start) return null;
  const base = new Date(`${start.slice(0, 7)}-01T00:00:00Z`);
  const first = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + shift, 1));
  const y = first.getUTCFullYear();
  const m = first.getUTCMonth();
  const daysIn = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  // Weeks start on Monday, as Indian court calendars do.
  const lead = (first.getUTCDay() + 6) % 7;
  const title = new Intl.DateTimeFormat(bcp47, { month: "long", year: "numeric", timeZone: "UTC" }).format(first);
  // The arrows are named for the month they turn to, so they read in any language.
  const monthName = (d: number) => new Intl.DateTimeFormat(bcp47, { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(y, m + d, 1)));
  const weekdays = Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(bcp47, { weekday: "narrow", timeZone: "UTC" }).format(new Date(Date.UTC(2024, 0, 1 + i))));
  const byDay = new Map(sorted.map((d) => [d.date, d.title]));
  const inMonth = sorted.filter((d) => d.date.startsWith(iso(y, m, 1).slice(0, 7)));
  const dayFmt = new Intl.DateTimeFormat(bcp47, { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
  return (
    <section className="min-w-0 rounded-2xl border bg-sheet p-4 sm:p-5" aria-label={title}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="display text-[1.6rem] leading-none text-ink">{title}</h2>
        <span className="flex gap-0.5">
          <button type="button" onClick={() => setShift((s) => s - 1)} aria-label={monthName(-1)} className="press grid size-8 place-items-center rounded-md text-ink2 hover:bg-ledger hover:text-ink">
            <ChevronLeft className="size-4" aria-hidden />
          </button>
          <button type="button" onClick={() => setShift((s) => s + 1)} aria-label={monthName(1)} className="press grid size-8 place-items-center rounded-md text-ink2 hover:bg-ledger hover:text-ink">
            <ChevronRight className="size-4" aria-hidden />
          </button>
        </span>
      </div>
      <div className="mt-4 grid grid-cols-7 gap-y-1 text-center" aria-hidden>
        {weekdays.map((w, i) => (
          <span key={i} className="label pb-1 text-[0.625rem]">
            {w}
          </span>
        ))}
        {Array.from({ length: lead }, (_, i) => (
          <span key={`l${i}`} />
        ))}
        {Array.from({ length: daysIn }, (_, i) => {
          const d = iso(y, m, i + 1);
          const hearing = byDay.has(d);
          const isToday = d === today;
          return (
            <span key={d} className="grid place-items-center">
              <span
                className={cn(
                  "tnum grid aspect-square w-full max-w-9 place-items-center rounded-lg text-[0.95rem]",
                  hearing ? "bg-marigold font-semibold text-on-marigold" : d < today ? "text-ink2/60" : "text-ink",
                  isToday && !hearing && "ring-1 ring-verm text-verm",
                )}
              >
                {i + 1}
              </span>
            </span>
          );
        })}
      </div>
      {inMonth.length > 0 && (
        <ul className="mt-4 space-y-1.5 border-t border-rule pt-3 text-sm text-ink2">
          {inMonth.map((d) => (
            <li key={d.date + d.title} className="flex items-center gap-2">
              <span className="size-2.5 shrink-0 rounded-[3px] bg-marigold" aria-hidden />
              <span className="truncate">
                <span className="tnum">{dayFmt.format(new Date(`${d.date}T00:00:00+05:30`))}</span> · {d.title}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
