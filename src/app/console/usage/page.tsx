import Link from "next/link";
import { PageTitle } from "@/components/console/ui";
import { cn } from "@/lib/utils";
import type { LiveCheck } from "@/adapters/usage-checks";
import { usageReport, type ServiceUsage, type Totals } from "@/services/usage-service";
import { consoleAllowed } from "@/app/console/guard";

export const dynamic = "force-dynamic";

const BADGE: Record<LiveCheck["status"] | "quota", { label: string; style: string }> = {
  ok: { label: "OK", style: "bg-seal-soft text-seal" },
  low: { label: "Running low", style: "bg-amber-soft text-amber" },
  quota: { label: "Out of credit?", style: "bg-tareekh/10 text-tareekh" },
  error: { label: "Can't check", style: "bg-tareekh/10 text-tareekh" },
  no_api: { label: "See dashboard", style: "bg-stamp-soft text-stamp" },
  not_set: { label: "Not set", style: "bg-muted text-muted-foreground" },
  not_used: { label: "Not used", style: "bg-muted text-muted-foreground" },
};

function badgeOf(s: ServiceUsage) {
  return s.quota ? BADGE.quota : BADGE[s.live.status];
}

function Count({ label, t, units }: { label: string; t: Totals; units?: string }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="tnum text-sm">
        {t.calls.toLocaleString("en-IN")} calls
        {t.failures > 0 && <span className="text-tareekh"> · {t.failures.toLocaleString("en-IN")} failed</span>}
        {units && t.units > 0 && (
          <span className="block text-xs text-muted-foreground">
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
    <section className="flex min-w-0 flex-col rounded-xl border bg-card" aria-labelledby={`svc-${s.id}`}>
      <header className="flex items-start justify-between gap-3 border-b px-4 py-3">
        <div className="min-w-0">
          <h2 id={`svc-${s.id}`} className="font-semibold">
            {s.name}
          </h2>
          <p className="text-sm text-muted-foreground">{s.what}</p>
        </div>
        <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap", badge.style)}>{badge.label}</span>
      </header>
      <div className="flex-1 space-y-3 px-4 py-3">
        <p className="tnum text-lg font-semibold">{s.live.headline}</p>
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
        {s.lastError && <p className="rounded-md bg-muted px-2 py-1.5 text-xs break-words">Last error: {s.lastError}</p>}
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
  const attention = report.services.filter((s) => s.quota || s.live.status === "low" || s.live.status === "error");
  return (
    <>
      <PageTitle
        title="API usage"
        description={`How much of each key is used and left, so a key can be topped up or replaced before it runs out. Checked at ${checked} IST. Key values are never shown.`}
        actions={
          <Link href="/console/usage?fresh=1" className="inline-flex h-9 items-center rounded-lg border px-3 text-sm font-medium hover:bg-ink/5">
            Refresh
          </Link>
        }
      />
      {attention.length > 0 && (
        <p className="mb-4 rounded-lg border border-amber/40 bg-amber-soft px-4 py-2.5 text-sm" role="status">
          Needs a look: {attention.map((s) => s.name).join(", ")}
        </p>
      )}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {report.services.map((s) => (
          <ServiceCard key={s.id} s={s} />
        ))}
      </div>
    </>
  );
}
