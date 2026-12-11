// Small building blocks shared by console pages, so every page has the same
// title, panels, stat tiles, pills, tables and empty states.

import { Inbox } from "lucide-react";
import { cn } from "@/lib/utils";
import { AnimatedNumber } from "@/components/console/animated-number";

export function PageTitle({ title, description, actions }: { title: string; description?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-[1.6rem] leading-tight font-semibold tracking-tight">{title}</h1>
        {description && <p className="mt-1.5 max-w-2xl text-[0.95rem] text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Panel({ title, children, className, action }: { title?: string; children: React.ReactNode; className?: string; action?: React.ReactNode }) {
  return (
    <section className={cn("min-w-0 overflow-x-auto rounded-2xl border bg-card shadow-soft", className)}>
      {title && (
        <div className="flex min-h-12 items-center justify-between gap-3 border-b px-5 py-3">
          <h2 className="text-[0.95rem] font-semibold">{title}</h2>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function Stat({ label, value, hint, tone, icon }: { label: string; value: React.ReactNode; hint?: string; tone?: "warn" | "good"; icon?: React.ReactNode }) {
  return (
    <div className="rounded-2xl border bg-card px-4 py-3.5 shadow-soft">
      <div className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
        {label}
        {icon && <span className="text-ink/35 [&_svg]:size-4">{icon}</span>}
      </div>
      <div className={cn("tnum mt-1.5 text-[1.75rem] leading-none font-semibold tracking-tight", tone === "warn" && "text-tareekh", tone === "good" && "text-seal")}>
        {typeof value === "number" ? <AnimatedNumber value={value} /> : value}
      </div>
      {hint && <div className="mt-1.5 text-xs text-muted-foreground">{hint}</div>}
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
};

export function Pill({ value, label }: { value: string; label?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap capitalize", STATUS_STYLE[value] ?? "bg-muted text-muted-foreground")}>
      <span className="size-1.5 rounded-full bg-current opacity-70" aria-hidden />
      {label ?? value}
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

export const th = "bg-muted/50 px-5 py-2.5 text-left text-xs font-medium text-muted-foreground first:pl-5";
export const td = "px-5 py-3 align-top";

export function fmtTime(iso: string): string {
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(new Date(iso));
}

export function fmtDate(iso?: string | null): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }).format(new Date(`${iso}T00:00:00+05:30`));
}
