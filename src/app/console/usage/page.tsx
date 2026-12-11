import Link from "next/link";
import { ArrowUpRight, ChevronRight, RefreshCw } from "lucide-react";
import { PageTitle } from "@/components/console/ui";
import { cn } from "@/lib/utils";
import type { LiveCheck } from "@/adapters/usage-checks";
import { usageReport, type ServiceUsage, type Totals } from "@/services/usage-service";
import { consoleAllowed } from "@/app/console/guard";

export const dynamic = "force-dynamic";

// Quiet cards, one per key. Colour only where something needs doing: a red dot for a
// key that fails or is out of credit, the app's yellow for one running low.
// Everything else is ink and grey. Keys not in use are folded away.

type Tone = "bad" | "warn" | "plain" | "idle";
const STATUS: Record<LiveCheck["status"] | "quota", { label: string; tone: Tone }> = {
  ok: { label: "OK", tone: "plain" },
  low: { label: "Running low", tone: "warn" },
  quota: { label: "Out of credit?", tone: "bad" },
  error: { label: "Can't check", tone: "bad" },
  no_api: { label: "Key set", tone: "plain" },
  not_set: { label: "Not set", tone: "idle" },
  not_used: { label: "Not used", tone: "idle" },
};
const DOT: Record<Tone, string> = {
  bad: "bg-tareekh",
  warn: "bg-signal",
  plain: "bg-ink/25",
  idle: "border border-ink/25",
};

const statusOf = (s: ServiceUsage) => (s.quota ? STATUS.quota : STATUS[s.live.status]);
const counted = (s: ServiceUsage) => s.id !== "database" && s.id !== "telegram";
function Calls({ t, label }: { t: Totals; label: string }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="tnum mt-0.5 text-lg font-semibold">
        {t.calls.toLocaleString("en-IN")}
        {t.failures > 0 && <span className="ml-1.5 text-xs font-normal text-tareekh">{t.failures.toLocaleString("en-IN")} failed</span>}
      </dd>
    </div>
  );
}

function ServiceCard({ s }: { s: ServiceUsage }) {
  const status = statusOf(s);
  const spoken = (s.id === "sarvam" || s.id === "elevenlabs") && s.week.units > 0;
  return (
    <section className="flex min-w-0 flex-col rounded-xl border bg-card p-4" aria-labelledby={`svc-${s.id}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id={`svc-${s.id}`} className="font-semibold">
            {s.name}
          </h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {s.what}
          </p>
        </div>
        <a
          href={s.live.dashboardUrl}
          target="_blank"
          rel="noreferrer"
          aria-label={`Open ${s.name}'s dashboard`}
          title={`Open ${s.name}'s dashboard`}
          className="press -mt-1 -mr-1 grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-ink/5 hover:text-ink"
        >
          <ArrowUpRight className="size-4" aria-hidden />
        </a>
      </div>
      <p className="mt-3 flex items-center gap-2 text-sm font-medium">
        <span className={cn("size-2 shrink-0 rounded-full", DOT[status.tone])} aria-hidden />
        {status.label}
      </p>
      <p className={cn("mt-1 text-sm break-words", status.tone === "idle" ? "text-muted-foreground" : "text-ink/80")}>{s.live.headline}</p>
      {s.live.lines.map((line) => (
        <p key={line} className="text-sm text-muted-foreground">
          {line}
        </p>
      ))}
      {s.lastError && <p className="mt-1 line-clamp-2 text-xs break-words text-muted-foreground">Last error: {s.lastError}</p>}
      {counted(s) && (
        <dl className="mt-auto grid grid-cols-2 gap-3 pt-4">
          <Calls t={s.today} label="Calls today" />
          <Calls t={s.week} label="Last 7 days" />
          {spoken && <p className="col-span-2 -mt-2 text-xs text-muted-foreground">{s.week.units.toLocaleString("en-IN")} characters spoken this week</p>}
        </dl>
      )}
    </section>
  );
}

function Grid({ services }: { services: ServiceUsage[] }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {services.map((s) => (
        <ServiceCard key={s.id} s={s} />
      ))}
    </div>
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
  const sorted = [...report.services].sort((a, b) => rank(a) - rank(b));
  const inUse = sorted.filter((s) => statusOf(s).tone !== "idle");
  const unused = sorted.filter((s) => statusOf(s).tone === "idle");
  const names = (list: ServiceUsage[]) => list.map((s) => s.name).join(", ");
  return (
    <>
      <PageTitle
        title="API usage"
        description={`How much of each key is used and left. Checked at ${checked} IST. Key values are never shown.`}
        actions={
          <Link href="/console/usage?fresh=1" className="press inline-flex h-9 items-center gap-1.5 rounded-lg border bg-card px-3 text-sm font-medium hover:bg-ink/5">
            <RefreshCw className="size-4" aria-hidden />
            Refresh
          </Link>
        }
      />
      <div className="mb-4 space-y-1 text-sm" role="status">
        {broken.length > 0 && (
          <p className="flex items-start gap-2">
            <span className="mt-[0.45rem] size-2 shrink-0 rounded-full bg-tareekh" aria-hidden />
            <span>
              <span className="font-medium">Failing or out of credit:</span> {names(broken)}. Tareekh uses the next provider meanwhile.
            </span>
          </p>
        )}
        {low.length > 0 && (
          <p className="flex items-start gap-2">
            <span className="mt-[0.45rem] size-2 shrink-0 rounded-full bg-signal" aria-hidden />
            <span>
              <span className="font-medium">Running low:</span> {names(low)}
            </span>
          </p>
        )}
        {broken.length === 0 && low.length === 0 && report.services.length > 0 && <p className="text-muted-foreground">No key is failing, out of credit or running low.</p>}
      </div>
      <Grid services={inUse} />
      {unused.length > 0 && (
        <details className="group mt-4">
          <summary className="press inline-flex cursor-pointer list-none items-center gap-1.5 rounded-lg py-1.5 text-sm text-muted-foreground hover:text-ink [&::-webkit-details-marker]:hidden">
            <ChevronRight className="size-4 transition-transform duration-200 group-open:rotate-90" aria-hidden />
            {unused.length} not in use: {names(unused)}
          </summary>
          <div className="mt-2">
            <Grid services={unused} />
          </div>
        </details>
      )}
    </>
  );
}
