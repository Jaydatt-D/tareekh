"use client";

// A month of the diary, beside My cases: the hearing dates marked in
// marigold, today ringed. It opens on the month of the nearest hearing; the
// arrows turn the page (the month slides the way it turned), "Today" comes
// back. Pointing at a marked day names its case; tapping it opens the case.
// Pointing at a case in the list below lights its day, and the other way round.

import { useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

type Mark = { date: string; title: string; href?: string; court?: string };

const iso = (y: number, m: number, d: number) => `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

export function MonthCalendar({ dates, today, bcp47 }: { dates: Mark[]; today: string; bcp47: string }) {
  const sorted = [...dates].sort((a, b) => a.date.localeCompare(b.date));
  const start = sorted[0]?.date ?? today;
  const [shift, setShift] = useState(0);
  // Which way the last turn went, so the new month slides in from that side.
  const [dir, setDir] = useState<1 | -1>(1);
  // The day being pointed at (in the grid or the list).
  const [hot, setHot] = useState<string | null>(null);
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
  const byDay = new Map<string, Mark[]>();
  for (const d of sorted) byDay.set(d.date, [...(byDay.get(d.date) ?? []), d]);
  const monthKey = iso(y, m, 1).slice(0, 7);
  const inMonth = sorted.filter((d) => d.date.startsWith(monthKey));
  const dayFmt = new Intl.DateTimeFormat(bcp47, { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
  const longFmt = new Intl.DateTimeFormat(bcp47, { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Kolkata" });
  // How many months from the opening month to today's.
  const todayShift = today ? (Number(today.slice(0, 4)) - base.getUTCFullYear()) * 12 + (Number(today.slice(5, 7)) - 1 - base.getUTCMonth()) : 0;
  // "Today" in the page's language, from the browser's own words.
  const todayWord = new Intl.RelativeTimeFormat(bcp47, { numeric: "auto" }).format(0, "day");
  const todayLabel = todayWord.charAt(0).toLocaleUpperCase(bcp47) + todayWord.slice(1);
  const turn = (to: number) => {
    if (to === shift) return;
    setDir(to > shift ? 1 : -1);
    setShift(to);
  };

  return (
    <section className="min-w-0 rounded-2xl border bg-sheet p-4 sm:p-5" aria-label={title}>
      <div className="flex items-center justify-between gap-2">
        <h2 key={title} className="display swap-month text-[1.6rem] leading-none text-ink" style={{ "--dir": dir } as React.CSSProperties}>
          {title}
        </h2>
        <span className="flex items-center gap-0.5">
          {today && shift !== todayShift && (
            <button type="button" onClick={() => turn(todayShift)} className="press enter mr-1 h-8 rounded-md px-2.5 text-[0.8125rem] font-medium text-forest hover:bg-forest-soft">
              {todayLabel}
            </button>
          )}
          <button type="button" onClick={() => turn(shift - 1)} aria-label={monthName(-1)} className="press grid size-8 place-items-center rounded-md text-ink2 hover:bg-ledger hover:text-ink">
            <ChevronLeft className="size-4" aria-hidden />
          </button>
          <button type="button" onClick={() => turn(shift + 1)} aria-label={monthName(1)} className="press grid size-8 place-items-center rounded-md text-ink2 hover:bg-ledger hover:text-ink">
            <ChevronRight className="size-4" aria-hidden />
          </button>
        </span>
      </div>
      <div className="mt-4">
        <div className="grid grid-cols-7 gap-y-1 text-center" aria-hidden>
          {weekdays.map((w, i) => (
            <span key={i} className="label pb-1 text-[0.625rem]">
              {w}
            </span>
          ))}
        </div>
        {/* A new month slides in from the side it was turned to. */}
        <div key={monthKey} className="swap-month grid grid-cols-7 gap-y-1 text-center" style={{ "--dir": dir } as React.CSSProperties}>
          {Array.from({ length: lead }, (_, i) => (
            <span key={`l${i}`} aria-hidden />
          ))}
          {Array.from({ length: daysIn }, (_, i) => {
            const d = iso(y, m, i + 1);
            const marks = byDay.get(d);
            const isToday = d === today;
            const cls = cn(
              "tnum relative grid aspect-square w-full max-w-9 place-items-center rounded-lg text-[0.95rem]",
              marks ? "bg-marigold font-semibold text-on-marigold" : d < today ? "text-ink2/60" : "text-ink",
              isToday && !marks && "text-verm ring-1 ring-verm",
            );
            if (!marks)
              return (
                <span key={d} className="grid place-items-center" aria-hidden>
                  <span className={cn(cls, "transition-colors duration-220 hover:bg-ledger")}>{i + 1}</span>
                </span>
              );
            const label = `${longFmt.format(new Date(`${d}T00:00:00+05:30`))}: ${marks.map((x) => x.title).join(", ")}`;
            // Edge columns open their note inwards, so it stays on screen.
            const col = (lead + i) % 7;
            const tip = (
              <span className={cn("tip text-left", col < 2 && "tip-start", col > 4 && "tip-end")} role="tooltip">
                {marks.map((x) => (
                  <span key={x.title} className="block">
                    <span className="font-semibold">{x.title}</span>
                    {x.court && <span className="block opacity-75">{x.court}</span>}
                  </span>
                ))}
              </span>
            );
            const body = (
              <>
                {i + 1}
                {marks.length > 1 && <span className="absolute -top-1 -right-1 grid size-4 place-items-center rounded-full bg-ink text-[0.5625rem] text-paper">{marks.length}</span>}
              </>
            );
            const hotCls = cn(
              cls,
              "has-tip transition-[transform,box-shadow] duration-220 ease-(--ease-out) hover:-translate-y-0.5 hover:shadow-soft focus-visible:-translate-y-0.5",
              hot === d && "-translate-y-0.5 shadow-soft ring-2 ring-ink/70",
            );
            return (
              <span key={d} className="grid place-items-center" onPointerEnter={() => setHot(d)} onPointerLeave={() => setHot(null)}>
                {marks[0].href ? (
                  <Link href={marks[0].href} aria-label={label} className={hotCls} onFocus={() => setHot(d)} onBlur={() => setHot(null)}>
                    {body}
                    {tip}
                  </Link>
                ) : (
                  <span tabIndex={0} aria-label={label} className={hotCls}>
                    {body}
                    {tip}
                  </span>
                )}
              </span>
            );
          })}
        </div>
      </div>
      {inMonth.length > 0 && (
        <ul key={monthKey} className="swap-month mt-4 space-y-0.5 border-t border-rule pt-3 text-sm text-ink2" style={{ "--dir": dir } as React.CSSProperties}>
          {inMonth.map((d) => {
            const row = (
              <>
                <span className={cn("size-2.5 shrink-0 rounded-[3px] bg-marigold transition-transform duration-220", hot === d.date && "scale-125")} aria-hidden />
                <span className="min-w-0 truncate">
                  <span className="tnum">{dayFmt.format(new Date(`${d.date}T00:00:00+05:30`))}</span> · {d.title}
                </span>
              </>
            );
            const cls = cn("-mx-2 flex items-center gap-2 rounded-md px-2 py-1.5", hot === d.date && "bg-marigold-soft text-ink");
            return (
              <li key={d.date + d.title} onPointerEnter={() => setHot(d.date)} onPointerLeave={() => setHot(null)}>
                {d.href ? (
                  <Link href={d.href} className={cn(cls, "press hover:text-ink")} onFocus={() => setHot(d.date)} onBlur={() => setHot(null)}>
                    {row}
                  </Link>
                ) : (
                  <span className={cls}>{row}</span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
