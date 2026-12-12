// Small building blocks shared by console pages, so every page has the same
// title, panels, stat tiles, badges, tables and empty states.

import { Inbox } from "lucide-react";
import { cn } from "@/lib/utils";
import { AnimatedNumber } from "@/components/console/animated-number";

export function PageTitle({ title, description, actions, eyebrow }: { title: string; description?: string; actions?: React.ReactNode; eyebrow?: React.ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {eyebrow && <p className="label mb-2 text-forest">{eyebrow}</p>}
        <h1 className="display text-[2.5rem] leading-none text-ink sm:text-[3rem]">{title}</h1>
        {description && <p className="mt-2.5 max-w-2xl text-[0.95rem] text-ink2">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-start gap-2">{actions}</div>}
    </div>
  );
}

export function Panel({ title, children, className, action, count }: { title?: string; children: React.ReactNode; className?: string; action?: React.ReactNode; count?: number }) {
  return (
    <section className={cn("min-w-0 overflow-hidden rounded-2xl border bg-sheet", className)}>
      {title && (
        <div className="flex min-h-13 items-center justify-between gap-3 border-b border-rule px-5 py-3">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            {title}
            {count !== undefined && <span className="tnum rounded-full bg-ledger px-2 text-xs font-medium text-ink2">{count}</span>}
          </h2>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function Stat({ label, value, hint, tone, icon, className }: { label: string; value: React.ReactNode; hint?: string; tone?: "warn" | "good"; icon?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("min-w-0 px-5 py-4", className)}>
      <div className="label flex items-center gap-2">
        {icon && <span className="text-ink2 [&_svg]:size-3.5">{icon}</span>}
        {label}
      </div>
      <div className={cn("display tnum mt-2.5 text-[2.6rem] leading-none text-ink", tone === "warn" && "text-verm", tone === "good" && "text-forest")}>
        {typeof value === "number" ? <AnimatedNumber value={value} /> : value}
      </div>
      {hint && <div className={cn("mt-2 text-[0.8125rem] text-ink2", tone === "warn" && "text-verm")}>{hint}</div>}
    </div>
  );
}

const STATUS_STYLE: Record<string, string> = {
  pending: "bg-stamp-soft text-stamp",
  sending: "bg-stamp-soft text-stamp",
  sent: "bg-seal-soft text-seal",
  simulated: "bg-amber-soft text-amber-ink",
  failed: "bg-tareekh/10 text-tareekh",
  cancelled: "bg-muted text-muted-foreground",
  open: "bg-amber-soft text-amber-ink",
  resolved: "bg-seal-soft text-seal",
  closed: "bg-muted text-muted-foreground",
  live: "bg-seal-soft text-seal",
  cache: "bg-stamp-soft text-stamp",
  disposed: "bg-muted text-muted-foreground",
  tracked: "bg-stamp-soft text-stamp",
};

/** A status badge: a tinted chip with a dot. `value` picks the colour, `label` the words. */
export function Pill({ value, label, className }: { value: string; label?: string; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 font-mono text-[0.6875rem] tracking-[0.04em] whitespace-nowrap uppercase", STATUS_STYLE[value] ?? "bg-muted text-muted-foreground", className)}>
      <span className="size-1.5 rounded-full bg-current opacity-80" aria-hidden />
      {label ?? value}
    </span>
  );
}

/** A coloured status dot with its words beside it (never colour alone). */
export function Dot({ tone, children, className }: { tone: "good" | "warn" | "bad" | "idle"; children?: React.ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <span
        className={cn(
          "size-2.5 shrink-0 rounded-full",
          tone === "good" && "bg-seal",
          tone === "warn" && "bg-signal",
          tone === "bad" && "bg-tareekh",
          tone === "idle" && "bg-muted-foreground/50",
        )}
        aria-hidden
      />
      {children}
    </span>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <span className="grid size-10 place-items-center rounded-xl bg-ledger text-ink2">
        <Inbox className="size-5" aria-hidden />
      </span>
      <p className="mt-3 max-w-sm text-sm text-ink2">{children}</p>
    </div>
  );
}

/** Table header cell: the mono label hand, on a ledger band. */
export const th = "border-b border-rule bg-ledger/50 px-5 py-3 text-left font-mono text-[0.6875rem] font-normal tracking-[0.06em] whitespace-nowrap text-ink2 uppercase";
/** Table body cell: 15px, room to breathe, top-aligned so two-line cells line up. */
export const td = "px-5 py-3.5 align-top text-[0.9375rem]";
/** A table row: hover tint, divider. */
export const tr = "border-b border-rule last:border-0 transition-colors duration-220 hover:bg-ledger/40";

/**
 * A date from whatever the store holds: an ISO timestamp, a bare day
 * ("2026-12-18", read as midnight in India), a day with a time
 * ("2026-12-18T00:00:00"), or a Date. Anything else is null, so one odd value
 * in a live record shows "—" instead of taking the whole console page down.
 */
/** Midnight in India on a YYYY-MM-DD day; null for a day that doesn't exist ("2026-13-45"). */
function atIst(day: string): Date | null {
  const d = new Date(`${day}T00:00:00+05:30`);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function toDate(value: unknown): Date | null {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value !== "string" && typeof value !== "number") return null;
  const s = String(value).trim();
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return atIst(s);
  const d = new Date(s);
  if (!Number.isNaN(d.getTime())) return d;
  const day = /^(\d{4}-\d{2}-\d{2})/.exec(s);
  return day ? atIst(day[1]) : null;
}

/** The day of a value, read as a calendar day: the YYYY-MM-DD it starts with, if it has one. */
function toDay(value: unknown): Date | null {
  if (typeof value === "string") {
    const day = /^\s*(\d{4}-\d{2}-\d{2})/.exec(value);
    if (day) return atIst(day[1]);
  }
  return toDate(value);
}

function format(d: Date | null, o: Intl.DateTimeFormatOptions, locale = "en-IN"): string {
  return d ? new Intl.DateTimeFormat(locale, { ...o, timeZone: "Asia/Kolkata" }).format(d) : "—";
}

export function fmtTime(iso: unknown): string {
  return format(toDate(iso), { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

export function fmtClock(iso: unknown): string {
  return format(toDate(iso), { hour: "numeric", minute: "2-digit" });
}

export function fmtDate(iso?: unknown): string {
  return format(toDay(iso), { day: "numeric", month: "short", year: "numeric" });
}

/** The IST calendar day (YYYY-MM-DD) of an ISO timestamp; "" when there is none. */
export function istDay(iso: unknown): string {
  const d = toDate(iso);
  return d ? format(d, {}, "en-CA") : "";
}

/** A timestamp in any format; "—" when it isn't one. */
export function fmtWith(iso: unknown, o: Intl.DateTimeFormatOptions): string {
  return format(toDate(iso), o);
}

/** A day (or a timestamp's day) in any format; "—" when it isn't a date. */
export function fmtDayWith(day: unknown, o: Intl.DateTimeFormatOptions): string {
  return format(toDay(day), o);
}

/** A day as month / day / weekday parts for a date tile; null when it isn't a date. */
export function dayParts(day: unknown): { month: string; day: string; weekday: string } | null {
  const d = toDay(day);
  if (!d) return null;
  return { month: format(d, { month: "short" }), day: format(d, { day: "numeric" }), weekday: format(d, { weekday: "short" }) };
}

/** Whole days from `today` to `day` (both YYYY-MM-DD). */
export function daysBetween(today: string, day: string): number {
  return Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
}

/** "Today", "Tomorrow", "In 5 days", "Yesterday", "3 days ago". */
export function relDay(today: string, day: string): string {
  const d = daysBetween(today, day);
  if (d === 0) return "Today";
  if (d === 1) return "Tomorrow";
  if (d === -1) return "Yesterday";
  return d > 0 ? `In ${d} days` : `${-d} days ago`;
}
