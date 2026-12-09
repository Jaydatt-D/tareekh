// Small building blocks shared by console pages.

import { cn } from "@/lib/utils";

export function PageTitle({ title, description, actions }: { title: string; description?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex gap-2">{actions}</div>}
    </div>
  );
}

export function Panel({ title, children, className, action }: { title?: string; children: React.ReactNode; className?: string; action?: React.ReactNode }) {
  return (
    <section className={cn("min-w-0 overflow-x-auto rounded-xl border bg-card", className)}>
      {title && (
        <div className="flex items-center justify-between border-b px-4 py-3">
          <h2 className="font-semibold">{title}</h2>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function Stat({ label, value, hint, tone }: { label: string; value: React.ReactNode; hint?: string; tone?: "warn" | "good" }) {
  return (
    <div className="rounded-xl border bg-card px-4 py-3">
      <div className="text-sm text-muted-foreground">{label}</div>
      <div className={cn("tnum mt-1 text-2xl font-semibold", tone === "warn" && "text-tareekh", tone === "good" && "text-seal")}>{value}</div>
      {hint && <div className="mt-0.5 text-xs text-muted-foreground">{hint}</div>}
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
  return <span className={cn("inline-flex rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap", STATUS_STYLE[value] ?? "bg-muted text-muted-foreground")}>{label ?? value}</span>;
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="px-4 py-10 text-center text-muted-foreground">{children}</p>;
}

export const th = "px-4 py-2.5 text-left text-xs font-semibold text-muted-foreground";
export const td = "px-4 py-2.5 align-top";

export function fmtTime(iso: string): string {
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(new Date(iso));
}

export function fmtDate(iso?: string | null): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }).format(new Date(`${iso}T00:00:00+05:30`));
}
