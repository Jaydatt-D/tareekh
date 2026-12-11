// Small building blocks shared by console pages, so every page has the same
// title, panels, stat tiles, badges, tables and empty states.

import { Inbox } from "lucide-react";
import { cn } from "@/lib/utils";
import { AnimatedNumber } from "@/components/console/animated-number";

export function PageTitle({ title, description, actions }: { title: string; description?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-[1.65rem] leading-tight font-semibold tracking-tight">{title}</h1>
        {description && <p className="mt-1.5 max-w-2xl text-[0.95rem] text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-start gap-2">{actions}</div>}
    </div>
  );
}

export function Panel({ title, children, className, action, count }: { title?: string; children: React.ReactNode; className?: string; action?: React.ReactNode; count?: number }) {
  return (
    <section className={cn("min-w-0 overflow-hidden rounded-xl border bg-card shadow-soft", className)}>
      {title && (
        <div className="flex min-h-13 items-center justify-between gap-3 border-b px-5 py-3">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            {title}
            {count !== undefined && <span className="tnum rounded-md bg-muted px-1.5 text-sm font-medium text-muted-foreground">{count}</span>}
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
      <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
        {icon && <span className="text-stamp [&_svg]:size-4">{icon}</span>}
        {label}
      </div>
      <div className={cn("tnum mt-2 text-[2rem] leading-none font-semibold tracking-tight", tone === "warn" && "text-tareekh", tone === "good" && "text-seal")}>
        {typeof value === "number" ? <AnimatedNumber value={value} /> : value}
      </div>
      {hint && <div className="mt-2 text-xs text-muted-foreground">{hint}</div>}
    </div>
  );
}

const STATUS_STYLE: Record<string, string> = {
  pending: "bg-stamp-soft text-stamp",
  sending: "bg-stamp-soft text-stamp",
  sent: "bg-seal-soft text-seal",
  simulated: "bg-amber-soft text-amber",
  failed: "bg-tareekh/10 text-tareekh",
  cancelled: "bg-muted text-muted-foreground",
  open: "bg-amber-soft text-amber",
  resolved: "bg-seal-soft text-seal",
  closed: "bg-muted text-muted-foreground",
  live: "bg-seal-soft text-seal",
  cache: "bg-stamp-soft text-stamp",
  sample: "bg-amber-soft text-amber",
  disposed: "bg-muted text-muted-foreground",
  tracked: "bg-stamp-soft text-stamp",
};

/** A status badge: a tinted chip with a dot. `value` picks the colour, `label` the words. */
export function Pill({ value, label, className }: { value: string; label?: string; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[0.8125rem] font-medium whitespace-nowrap capitalize", STATUS_STYLE[value] ?? "bg-muted text-muted-foreground", className)}>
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
          tone === "good" && "bg-seal shadow-[0_0_0_3px_var(--seal-soft)]",
          tone === "warn" && "bg-amber shadow-[0_0_0_3px_var(--amber-soft)]",
          tone === "bad" && "bg-tareekh shadow-[0_0_0_3px_color-mix(in_srgb,var(--tareekh)_15%,transparent)]",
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
      <span className="grid size-10 place-items-center rounded-xl bg-muted text-muted-foreground">
        <Inbox className="size-5" aria-hidden />
      </span>
      <p className="mt-3 max-w-sm text-sm text-muted-foreground">{children}</p>
    </div>
  );
}

/** Table header cell: 15px, medium weight, ink at a readable strength. */
export const th = "border-b bg-muted/60 px-5 py-3 text-left text-[0.9375rem] font-medium whitespace-nowrap text-ink/80";
/** Table body cell: 15px, room to breathe, top-aligned so two-line cells line up. */
export const td = "px-5 py-3.5 align-top text-[0.9375rem]";
/** A table row: hover tint, divider. */
export const tr = "border-b last:border-0 transition-colors duration-200 hover:bg-muted/40";

export function fmtTime(iso: string): string {
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(new Date(iso));
}

export function fmtClock(iso: string): string {
  return new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(new Date(iso));
}

export function fmtDate(iso?: string | null): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }).format(new Date(`${iso}T00:00:00+05:30`));
}

/** The IST calendar day (YYYY-MM-DD) of an ISO timestamp. */
export function istDay(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date(iso));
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
