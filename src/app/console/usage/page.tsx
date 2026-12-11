import Link from "next/link";
import { ArrowUpRight, ChevronRight, RefreshCw } from "lucide-react";
import { PageTitle } from "@/components/console/ui";
import { cn } from "@/lib/utils";
import type { LiveCheck } from "@/adapters/usage-checks";
import { usageReport, type ServiceUsage, type Totals } from "@/services/usage-service";
import { consoleAllowed } from "@/app/console/guard";

export const dynamic = "force-dynamic";

// One quiet table. Colour only where something needs doing: a red dot for a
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
const COLS = "md:grid-cols-[minmax(0,1.1fr)_9.5rem_minmax(0,1.6fr)_5.5rem_5.5rem_2.5rem]";

function Calls({ t, units, label }: { t: Totals; units?: string; label: string }) {
  return (
    <span className="tnum text-sm">
      <span className="text-muted-foreground md:hidden">{label} </span>
      {t.calls.toLocaleString("en-IN")}
      {t.failures > 0 && <span className="text-tareekh"> · {t.failures.toLocaleString("en-IN")} failed</span>}
      {units && t.units > 0 && <span className="block text-xs text-muted-foreground">{t.units.toLocaleString("en-IN")} {units}</span>}
    </span>
  );
}

function Row({ s }: { s: ServiceUsage }) {
  const status = statusOf(s);
  const units = s.id === "sarvam" || s.id === "elevenlabs" ? "characters" : undefined;
  return (
    <li className={cn("grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 gap-y-1.5 px-4 py-3.5", COLS)}>
      <div className="min-w-0">
        <p className="font-medium">{s.name}</p>
        <p className="truncate text-sm text-muted-foreground" title={s.what}>
          {s.what}
        </p>
      </div>
      <p className="flex items-center gap-2 text-sm md:pt-0.5">
        <span className={cn("size-2 shrink-0 rounded-full", DOT[status.tone])} aria-hidden />
        {status.label}
      </p>
      <div className="col-span-2 min-w-0 text-sm md:col-span-1 md:pt-0.5">
        <p className={cn("break-words", status.tone === "idle" && "text-muted-foreground")}>{s.live.headline}</p>
        {s.live.lines.map((line) => (
          <p key={line} className="text-muted-foreground">
            {line}
          </p>
        ))}
        {s.lastError && <p className="mt-1 break-words text-xs text-muted-foreground">Last error: {s.lastError}</p>}
      </div>
      {counted(s) ? (
        <>
          <span className="md:pt-0.5">
            <Calls t={s.today} units={units} label="Today" />
          </span>
          <span className="md:pt-0.5">
            <Calls t={s.week} label="7 days" />
          </span>
        </>
      ) : (
        <>
          <span className="hidden text-sm text-muted-foreground md:block md:pt-0.5">–</span>
          <span className="hidden text-sm text-muted-foreground md:block md:pt-0.5">–</span>
        </>
      )}
      <a
        href={s.live.dashboardUrl}
        target="_blank"
        rel="noreferrer"
        aria-label={`Open ${s.name}'s dashboard`}
        title={`Open ${s.name}'s dashboard`}
        className="press col-start-2 row-start-1 grid size-9 place-items-center justify-self-end rounded-lg text-muted-foreground hover:bg-ink/5 hover:text-ink md:col-start-auto md:row-start-auto md:-mt-1.5"
      >
        <ArrowUpRight className="size-4" aria-hidden />
      </a>
    </li>
  );
}

function Table({ services }: { services: ServiceUsage[] }) {
  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <div className={cn("hidden gap-x-4 border-b px-4 py-2.5 text-xs font-medium text-muted-foreground md:grid", COLS)} aria-hidden>
        <span>Service</span>
        <span>Status</span>
        <span>Details</span>
        <span>Today</span>
        <span>7 days</span>
        <span />
      </div>
      <ul className="divide-y">
        {services.map((s) => (
          <Row key={s.id} s={s} />
        ))}
      </ul>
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
      <Table services={inUse} />
      {unused.length > 0 && (
        <details className="group mt-4">
          <summary className="press inline-flex cursor-pointer list-none items-center gap-1.5 rounded-lg py-1.5 text-sm text-muted-foreground hover:text-ink [&::-webkit-details-marker]:hidden">
            <ChevronRight className="size-4 transition-transform duration-200 group-open:rotate-90" aria-hidden />
            {unused.length} not in use: {names(unused)}
          </summary>
          <div className="mt-2">
            <Table services={unused} />
          </div>
        </details>
      )}
    </>
  );
}
