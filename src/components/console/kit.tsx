// Drawing pieces shared by the console and lawyer pages, built to the Docket
// frames: mini bar sparklines, 7-day stacked charts, horizontal bars, tags,
// date tiles, meters and link-based segmented controls. All server-safe.

import Link from "next/link";
import { cn } from "@/lib/utils";
import { SlideMarker } from "@/components/ui/slide-marker";

export type Tone = "forest" | "marigold" | "verm" | "ledger" | "ink" | "outline" | "soft";

const TAG: Record<Tone, string> = {
  forest: "bg-forest text-on-forest",
  soft: "bg-forest-soft text-forest",
  marigold: "bg-marigold-soft text-ink dark:text-marigold",
  verm: "bg-verm-soft text-verm",
  ledger: "bg-ledger text-ink2",
  ink: "bg-ink text-paper",
  outline: "border border-rule text-ink2",
};

/** A small mono status tag (pill), optionally with a dot. */
export function Tag({ tone = "ledger", dot, children, className, title }: { tone?: Tone; dot?: boolean; children: React.ReactNode; className?: string; title?: string }) {
  return (
    <span title={title} className={cn("inline-flex items-center gap-1.5 rounded-md px-2 py-[3px] font-mono text-[0.65625rem] leading-4 tracking-[0.05em] whitespace-nowrap uppercase", TAG[tone], className)}>
      {dot && <span className={cn("size-1.5 rounded-full", tone === "marigold" ? "bg-marigold" : "bg-current")} aria-hidden />}
      {children}
    </span>
  );
}

/**
 * Mini bar sparkline, one bar a day ending today; the last bar (today) in
 * forest. Pointing at a bar shows its day and number, the others step back.
 * Decorative for screen readers: give the numbers in words beside it.
 */
export function Bars({
  values,
  labels,
  format = (v) => v.toLocaleString("en-IN"),
  className,
  height = 28,
  tone = "forest",
}: {
  values: number[];
  labels?: string[];
  format?: (v: number) => string;
  className?: string;
  height?: number;
  tone?: "forest" | "marigold" | "verm";
}) {
  const max = Math.max(1, ...values);
  const last = tone === "forest" ? "bg-forest" : tone === "marigold" ? "bg-marigold" : "bg-verm";
  const names = labels ?? lastDays(values.length).map((d) => d.label);
  return (
    <div className={cn("chart flex items-end gap-[3px]", className)} style={{ height }} aria-hidden>
      {values.map((v, i) => (
        <span key={i} className="has-tip relative flex h-full flex-1 items-end">
          <span
            className={cn("bar-grow min-h-[2px] w-full rounded-[2px] transition-colors duration-220", i === values.length - 1 ? last : "bg-ink/15 hover:bg-ink/35")}
            style={{ height: `${Math.max(7, (v / max) * 100)}%`, animationDelay: `${i * 30}ms` }}
          />
          <span className={cn("tip tnum", i < 2 && "tip-start", i > values.length - 3 && "tip-end")}>
            {names[i]} · {format(v)}
          </span>
        </span>
      ))}
    </div>
  );
}

export type Series = { key: string; label: string; cls: string };

/** Day-by-day stacked bars with a legend; each day reads out in words for screen readers. */
export function StackedBars({ days, series, height = 160, unit = "" }: { days: { label: string; values: Record<string, number> }[]; series: Series[]; height?: number; unit?: string }) {
  const totals = days.map((d) => series.reduce((n, s) => n + (d.values[s.key] ?? 0), 0));
  const max = Math.max(1, ...totals);
  return (
    <div>
      <ul className="mb-4 flex flex-wrap gap-x-4 gap-y-1.5" aria-label="Legend">
        {series.map((s) => (
          <li key={s.key} className="flex items-center gap-1.5 text-[0.8125rem] text-ink2">
            <span className={cn("size-2.5 rounded-[3px]", s.cls)} aria-hidden />
            {s.label}
          </li>
        ))}
      </ul>
      <ol className="chart flex items-end gap-2 sm:gap-3" style={{ height }}>
        {days.map((d, i) => (
          <li key={d.label + i} className="has-tip relative flex h-full min-w-0 flex-1 cursor-default flex-col items-center justify-end gap-2">
            {/* Point at a day: its parts, by name. */}
            <span className={cn("tip tnum text-left", i < 2 && "tip-start", i > days.length - 3 && "tip-end")} aria-hidden>
              <span className="block font-semibold">{d.label}</span>
              {series
                .filter((s) => d.values[s.key])
                .map((s) => (
                  <span key={s.key} className="flex items-center gap-1.5">
                    <span className={cn("size-2 rounded-[2px]", s.cls)} />
                    {s.label} {d.values[s.key]}
                    {unit ? ` ${unit}` : ""}
                  </span>
                ))}
              {!totals[i] && <span className="block opacity-75">0</span>}
            </span>
            <span className="tnum font-mono text-[0.625rem] text-ink2">{totals[i] || ""}</span>
            <span className="bar-grow flex w-full max-w-10 flex-col-reverse overflow-hidden rounded-md" style={{ height: `${Math.max(2, (totals[i] / max) * 100)}%`, animationDelay: `${i * 40}ms` }}>
              {series.map((s) =>
                d.values[s.key] ? <span key={s.key} className={cn("w-full", s.cls)} style={{ height: `${((d.values[s.key] ?? 0) / Math.max(1, totals[i])) * 100}%` }} /> : null,
              )}
            </span>
            <span className="sr-only">
              {d.label}: {series.map((s) => `${s.label} ${d.values[s.key] ?? 0}${unit}`).join(", ")}
            </span>
            <span className="font-mono text-[0.625rem] tracking-[0.05em] text-ink2 uppercase" aria-hidden>
              {d.label}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Labelled horizontal bars, longest first. */
export function HBars({ rows, cls = "bg-forest" }: { rows: { label: React.ReactNode; value: number; key: string }[]; cls?: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="space-y-3">
      {rows.map((r, i) => (
        <li key={r.key} className="group -mx-2 grid grid-cols-[7.5rem_1fr_2.5rem] items-center gap-3 rounded-lg px-2 py-1 text-sm transition-colors duration-220 hover:bg-ledger/70">
          <span className="truncate">{r.label}</span>
          <span className="h-2 overflow-hidden rounded-full bg-ledger group-hover:bg-rule/60">
            <span className={cn("bar-grow-x block h-full rounded-full transition-colors duration-220", i === 0 ? cls : "bg-ink/30 group-hover:bg-ink/50")} style={{ width: `${Math.max(2, (r.value / max) * 100)}%`, animationDelay: `${i * 40}ms` }} />
          </span>
          <span className="tnum text-right font-mono text-[0.75rem] text-ink2">{r.value.toLocaleString("en-IN")}</span>
        </li>
      ))}
    </ul>
  );
}

/** A thin meter: how much is used or left. */
export function Meter({ value, max, tone = "forest", label }: { value: number; max: number; tone?: "forest" | "marigold" | "verm"; label: string }) {
  const pct = Math.max(0, Math.min(100, (value / Math.max(1, max)) * 100));
  return (
    <div role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} className="h-1.5 overflow-hidden rounded-full bg-ledger">
      <span className={cn("bar-grow-x block h-full rounded-full", tone === "forest" ? "bg-forest" : tone === "marigold" ? "bg-marigold" : "bg-verm")} style={{ width: `${pct}%` }} />
    </div>
  );
}

/** A date tile: month, day, weekday. Marigold when soon, ink for today. */
export function DateTile({ date, tone = "ledger", className }: { date: string; tone?: "ledger" | "marigold" | "ink"; className?: string }) {
  const d = new Date(`${date}T00:00:00+05:30`);
  const f = (o: Intl.DateTimeFormatOptions) => d.toLocaleDateString("en-IN", { ...o, timeZone: "Asia/Kolkata" });
  return (
    <span
      className={cn(
        "tnum flex w-13 shrink-0 flex-col items-center rounded-lg py-1.5 leading-none",
        tone === "marigold" ? "bg-marigold text-on-marigold" : tone === "ink" ? "bg-ink text-paper" : "bg-ledger text-ink",
        className,
      )}
    >
      <span className="font-mono text-[0.5625rem] uppercase opacity-80">{f({ month: "short" })}</span>
      <span className="display mt-0.5 text-[1.6rem]">{f({ day: "numeric" })}</span>
      <span className="mt-0.5 font-mono text-[0.5625rem] uppercase opacity-80">{f({ weekday: "short" })}</span>
    </span>
  );
}

/** A segmented control made of links (keeps state in the URL, works without script). */
export function Seg({ items, label, className }: { items: { href: string; label: string; active: boolean; count?: number }[]; label: string; className?: string }) {
  return (
    <nav aria-label={label} className={cn("relative inline-flex shrink-0 items-center gap-0.5 rounded-lg bg-ledger p-0.5", className)}>
      {/* The thumb glides to the chosen segment. */}
      <SlideMarker match='[aria-current="true"]' className="rounded-md bg-sheet shadow-[0_1px_2px_rgb(0_0_0/0.08)]" />
      {items.map((i) => (
        <Link
          key={i.href}
          href={i.href}
          scroll={false}
          aria-current={i.active ? "true" : undefined}
          className={cn(
            "press relative z-[1] inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-[0.8125rem] font-medium whitespace-nowrap transition-colors duration-220",
            i.active ? "text-ink" : "text-ink2 hover:bg-ink/5 hover:text-ink",
          )}
        >
          {i.label}
          {i.count !== undefined && <span className="tnum font-mono text-[0.6875rem] text-ink2">{i.count}</span>}
        </Link>
      ))}
    </nav>
  );
}

/** A labelled card section with a heading row, used across the Docket screens. */
export function Card({ title, aside, children, className, id }: { title?: React.ReactNode; aside?: React.ReactNode; children: React.ReactNode; className?: string; id?: string }) {
  return (
    <section aria-labelledby={id} className={cn("min-w-0 rounded-2xl border border-rule bg-sheet p-5", className)}>
      {(title || aside) && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          {title && (
            <h2 id={id} className="flex items-center gap-2 text-[0.9375rem] font-semibold">
              {title}
            </h2>
          )}
          {aside}
        </div>
      )}
      {children}
    </section>
  );
}

export const btn = {
  forest: "press inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-forest px-3.5 text-[0.8125rem] font-semibold text-on-forest hover:bg-forest/90 [&_svg]:size-4",
  outline: "press inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-rule bg-sheet px-3.5 text-[0.8125rem] font-semibold text-ink hover:border-forest/40 hover:bg-forest-soft/50 [&_svg]:size-4",
  ghost: "press inline-flex h-9 items-center justify-center gap-1.5 rounded-lg px-3 text-[0.8125rem] font-semibold text-forest hover:bg-forest-soft [&_svg]:size-4",
  marigold: "press inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-marigold px-3.5 text-[0.8125rem] font-semibold text-on-marigold hover:bg-marigold/90 [&_svg]:size-4",
};

/** Seven IST days ending today, oldest first, as YYYY-MM-DD with a short label. */
export function lastDays(n = 7, now = new Date()): { day: string; label: string }[] {
  const out: { day: string; label: string }[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 86_400_000);
    const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(d);
    out.push({ day, label: i === 0 ? "Today" : d.toLocaleDateString("en-IN", { weekday: "short", timeZone: "Asia/Kolkata" }) });
  }
  return out;
}

/** Counts of items per IST day for the given days. */
export function perDay<T>(items: T[], dayOf: (t: T) => string | undefined, days: { day: string }[]): number[] {
  const map = new Map<string, number>();
  for (const t of items) {
    const d = dayOf(t);
    if (d) map.set(d, (map.get(d) ?? 0) + 1);
  }
  return days.map((d) => map.get(d.day) ?? 0);
}

/** A donut that draws itself in; each part a stroke class like "stroke-forest". Decorative: give the numbers beside it. */
export function Donut({ parts, size = 104, width = 14, className }: { parts: { value: number; cls: string; label?: string }[]; size?: number; width?: number; className?: string }) {
  const r = (size - width) / 2;
  const len = 2 * Math.PI * r;
  const total = parts.reduce((n, p) => n + p.value, 0);
  let offset = 0;
  return (
    <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} className={cn("chart -rotate-90 shrink-0 overflow-visible", className)} aria-hidden>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={width} className="stroke-ledger" />
      {total > 0 &&
        parts.map((p, i) => {
          const dash = (p.value / total) * len;
          const el = (
            <circle
              key={i}
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              strokeWidth={width}
              strokeDasharray={`${dash} ${len - dash}`}
              strokeDashoffset={-offset}
              className={cn("ring-draw cursor-default transition-[stroke-width,opacity] duration-220 hover:[stroke-width:18]", p.cls)}
              style={{ "--len": `${len}`, animationDelay: `${i * 120}ms` } as React.CSSProperties}
            >
              {p.label && (
                <title>
                  {p.label}: {p.value}
                </title>
              )}
            </circle>
          );
          offset += dash;
          return el;
        })}
    </svg>
  );
}
