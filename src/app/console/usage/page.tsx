import Link from "next/link";
import { CircleAlert, CircleCheck, RefreshCw, TriangleAlert } from "lucide-react";
import { PageTitle } from "@/components/console/ui";
import { cn } from "@/lib/utils";
import type { LiveCheck } from "@/adapters/usage-checks";
import { usageReport, type ServiceUsage, type Totals } from "@/services/usage-service";
import { consoleAllowed } from "@/app/console/guard";

export const dynamic = "force-dynamic";

type Tone = "bad" | "warn" | "good" | "info" | "idle";
const BADGE: Record<LiveCheck["status"] | "quota", { label: string; tone: Tone }> = {
  ok: { label: "OK", tone: "good" },
  low: { label: "Running low", tone: "warn" },
  quota: { label: "Out of credit?", tone: "bad" },
  error: { label: "Can't check", tone: "bad" },
  no_api: { label: "See dashboard", tone: "info" },
  not_set: { label: "Not set", tone: "idle" },
  not_used: { label: "Not used", tone: "idle" },
};
const BADGE_STYLE: Record<Tone, string> = {
  bad: "bg-tareekh text-tareekh-foreground",
  warn: "bg-amber-soft text-amber-ink",
  good: "bg-seal-soft text-seal",
  info: "bg-stamp-soft text-stamp",
  idle: "bg-muted text-muted-foreground",
};

function badgeOf(s: ServiceUsage) {
  return s.quota ? BADGE.quota : BADGE[s.live.status];
}

function Count({ label, t, units }: { label: string; t: Totals; units?: string }) {
  return (
    <div>
      <dt className="text-[0.8125rem] text-muted-foreground">{label}</dt>
      <dd className="tnum text-sm">
        {t.calls.toLocaleString("en-IN")} calls
        {t.failures > 0 && <span className="text-tareekh"> · {t.failures.toLocaleString("en-IN")} failed</span>}
        {units && t.units > 0 && (
          <span className="block text-[0.8125rem] text-muted-foreground">
            {t.units.toLocaleString("en-IN")} {units}
          </span>
        )}
      </dd>
    </div>
  );
}

function ServiceCard({ s }: { s: ServiceUsage }) {
  const badge = badgeOf(s);
  const units = s.id === "sarvam" || s.id === "elevenlabs" ? "characters spoken" : undefined;
  const counted = s.id !== "database" && s.id !== "telegram";
  return (
    <section
      className={cn(
        "flex min-w-0 flex-col overflow-hidden rounded-xl border bg-card shadow-soft",
        badge.tone === "bad" && "border-tareekh/60 border-t-4 border-t-tareekh",
        badge.tone === "warn" && "border-amber/50 border-t-4 border-t-amber",
      )}
      aria-labelledby={`svc-${s.id}`}
    >
      <header className="flex items-start justify-between gap-3 border-b px-4 py-3">
        <div className="min-w-0">
          <h2 id={`svc-${s.id}`} className="font-semibold">
            {s.name}
          </h2>
          <p className="text-sm text-muted-foreground">{s.what}</p>
        </div>
        <span className={cn("inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-0.5 text-[0.8125rem] font-semibold whitespace-nowrap", BADGE_STYLE[badge.tone])}>
          {badge.tone === "bad" && <CircleAlert className="size-3.5" aria-hidden />}
          {badge.tone === "warn" && <TriangleAlert className="size-3.5" aria-hidden />}
          {badge.label}
        </span>
      </header>
      <div className="flex-1 space-y-3 px-4 py-3">
        <p className={cn("tnum text-lg font-semibold", badge.tone === "bad" && "text-tareekh")}>{s.live.headline}</p>
        {s.live.lines.length > 0 && (
          <ul className="space-y-0.5 text-sm text-muted-foreground">
            {s.live.lines.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        )}
        {counted && (
          <dl className="grid grid-cols-2 gap-3 border-t pt-3">
            <Count label="Today" t={s.today} units={units} />
            <Count label="Last 7 days" t={s.week} units={units} />
          </dl>
        )}
        {s.lastError && (
          <p className="flex gap-1.5 rounded-md bg-tareekh/10 px-2.5 py-1.5 text-[0.8125rem] break-words text-tareekh">
            <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            <span className="min-w-0">Last error: {s.lastError}</span>
          </p>
        )}
      </div>
      <footer className="border-t px-4 py-2.5 text-sm">
        <a href={s.live.dashboardUrl} target="_blank" rel="noreferrer" className="font-medium text-stamp underline-offset-4 hover:underline">
          Open {s.name}&apos;s dashboard
        </a>
      </footer>
    </section>
  );
}

export default async function ConsoleUsage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (!(await consoleAllowed())) return null;
  const fresh = (await searchParams).fresh === "1";
  const report = await usageReport({ fresh });
  const checked = new Date(report.checkedAt).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit" });
  const broken = report.services.filter((s) => s.quota || s.live.status === "error");
  const low = report.services.filter((s) => !s.quota && s.live.status === "low");
  // Problems first, so a key that is out of credit is never below the fold.
  const rank = (s: ServiceUsage) => (s.quota || s.live.status === "error" ? 0 : s.live.status === "low" ? 1 : 2);
  const services = [...report.services].sort((a, b) => rank(a) - rank(b));
  return (
    <>
      <PageTitle
        title="API usage"
        description={`How much of each key is used and left, so a key can be topped up or replaced before it runs out. Checked at ${checked} IST. Key values are never shown.`}
        actions={
          <Link href="/console/usage?fresh=1" className="press inline-flex h-9 items-center gap-1.5 rounded-lg border bg-card px-3 text-sm font-medium hover:bg-ink/5">
            <RefreshCw className="size-4" aria-hidden />
            Refresh
          </Link>
        }
      />
      <div className="mb-5 space-y-2" role="status">
        {broken.length > 0 && (
          <p className="flex gap-2.5 rounded-lg border border-tareekh/40 bg-tareekh/10 px-4 py-3 text-sm text-tareekh">
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>
              <strong className="font-semibold">Out of credit or failing:</strong> {broken.map((s) => s.name).join(", ")}. Top up or replace these keys; Tareekh falls back to the next provider meanwhile.
            </span>
          </p>
        )}
        {low.length > 0 && (
          <p className="flex gap-2.5 rounded-lg border border-amber-ink/15 bg-amber-soft px-4 py-3 text-sm text-amber-ink">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>
              <strong className="font-semibold">Running low:</strong> {low.map((s) => s.name).join(", ")}
            </span>
          </p>
        )}
        {broken.length === 0 && low.length === 0 && report.services.length > 0 && (
          <p className="flex items-center gap-2 text-sm text-seal">
            <CircleCheck className="size-4" aria-hidden />
            No key is out of credit or running low.
          </p>
        )}
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {services.map((s) => (
          <ServiceCard key={s.id} s={s} />
        ))}
      </div>
    </>
  );
}
