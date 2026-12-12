import Link from "next/link";
import { ArrowUpRight, ChevronRight, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
import type { LiveCheck } from "@/adapters/usage-checks";
import { usageByDay, usageReport, type ServiceUsage } from "@/services/usage-service";
import { Bars, btn, Card, Meter, Seg, StackedBars, Tag, type Tone } from "@/components/console/kit";
import { TopActions } from "@/components/console/topbar";
import { consoleAllowed } from "@/app/console/guard";

export const dynamic = "force-dynamic";

const STATUS: Record<LiveCheck["status"] | "quota", { label: string; tone: Tone }> = {
  ok: { label: "OK", tone: "soft" },
  low: { label: "Running low", tone: "marigold" },
  quota: { label: "Out of credit?", tone: "verm" },
  error: { label: "Can't check", tone: "verm" },
  no_api: { label: "Key set", tone: "ledger" },
  not_set: { label: "Not set", tone: "outline" },
  not_used: { label: "Not used", tone: "outline" },
};
const statusOf = (s: ServiceUsage) => (s.quota ? STATUS.quota : STATUS[s.live.status]);
const idle = (s: ServiceUsage) => s.live.status === "not_set" || s.live.status === "not_used";
const counted = (s: ServiceUsage) => s.id !== "database";

const RANGES = { today: { label: "Today", days: 1, word: "today" }, "7d": { label: "7 days", days: 7, word: "in 7 days" }, "30d": { label: "30 days", days: 30, word: "in 30 days" } } as const;
type Range = keyof typeof RANGES;

/** Chart colours per service, fixed so a service keeps its colour on every chart. */
const SERIES = [
  { key: "sarvam", label: "Sarvam", cls: "bg-forest" },
  { key: "elevenlabs", label: "ElevenLabs", cls: "bg-forest/50" },
  { key: "cloudflare", label: "Cloudflare", cls: "bg-marigold" },
  { key: "twilio", label: "Twilio", cls: "bg-ink2" },
  { key: "telegram", label: "Telegram", cls: "bg-ink2/45" },
  { key: "firecrawl", label: "Firecrawl", cls: "bg-verm" },
  { key: "ecourtsindia", label: "eCourtsIndia", cls: "bg-verm/70" },
  { key: "anthropic", label: "Anthropic", cls: "bg-verm/45" },
  { key: "groq", label: "Groq", cls: "bg-marigold/75" },
  { key: "gemini", label: "Gemini", cls: "bg-forest/75" },
  { key: "openrouter", label: "OpenRouter", cls: "bg-ink/50" },
  { key: "wispr", label: "Wispr Flow", cls: "bg-marigold/50" },
  { key: "bhashini", label: "Bhashini", cls: "bg-ink/25" },
];

function ServiceCard({ s, calls, failed, spark, rangeWord }: { s: ServiceUsage; calls: number; failed: number; spark: number[]; rangeWord: string }) {
  const status = statusOf(s);
  const left = s.live.left;
  return (
    <section className={cn("reveal flex min-w-0 flex-col rounded-2xl border bg-sheet p-4", status.tone === "verm" ? "border-verm/50" : status.tone === "marigold" ? "border-marigold/70" : "border-rule")} aria-labelledby={`svc-${s.id}`}>
      <div className="flex items-start justify-between gap-2">
        <h2 id={`svc-${s.id}`} className="min-w-0 text-[0.9375rem] font-semibold">
          {s.name}
        </h2>
        <span className="flex items-center gap-1">
          <Tag tone={status.tone} dot={status.tone === "marigold" || status.tone === "verm"}>
            {status.label}
          </Tag>
          <a href={s.live.dashboardUrl} target="_blank" rel="noreferrer" aria-label={`Open ${s.name}'s dashboard`} title={`Open ${s.name}'s dashboard`} className="press grid size-7 place-items-center rounded-md text-ink2 hover:bg-ledger hover:text-ink">
            <ArrowUpRight className="size-4" aria-hidden />
          </a>
        </span>
      </div>
      <p className="mt-0.5 line-clamp-2 text-[0.8125rem] text-ink2">{s.what}</p>
      {counted(s) ? (
        <div className="mt-3 flex items-end justify-between gap-3">
          <p>
            <span className="tnum display block text-[2rem] leading-none">{calls.toLocaleString("en-IN")}</span>
            <span className="label mt-1 block text-ink2">Calls {rangeWord}</span>
            {failed > 0 && <span className="tnum mt-0.5 block text-[0.75rem] text-verm">{failed.toLocaleString("en-IN")} failed</span>}
          </p>
          <Bars values={spark} className="w-24" height={32} tone={status.tone === "verm" ? "verm" : status.tone === "marigold" ? "marigold" : "forest"} />
        </div>
      ) : (
        <p className="mt-3 text-[0.9375rem]">{s.live.headline}</p>
      )}
      <div className="mt-auto pt-3">
        {left !== undefined && (
          <div className="mb-2">
            <Meter value={Math.round(left * 100)} max={100} tone={left < 0.1 ? "verm" : left < 0.25 ? "marigold" : "forest"} label={`${s.name} allowance left`} />
          </div>
        )}
        {counted(s) && <p className={cn("text-[0.8125rem] break-words", idle(s) ? "text-ink2" : "text-ink")}>{s.live.headline}</p>}
        {s.live.lines.slice(0, 2).map((line) => (
          <p key={line} className="text-[0.75rem] text-ink2">
            {line}
          </p>
        ))}
        {s.lastError && <p className="mt-1 line-clamp-2 text-[0.75rem] break-words text-verm">Last error: {s.lastError}</p>}
      </div>
    </section>
  );
}

export default async function ConsoleUsage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (!(await consoleAllowed())) return null;
  const sp = await searchParams;
  const fresh = sp.fresh === "1";
  const range: Range = typeof sp.range === "string" && sp.range in RANGES ? (sp.range as Range) : "today";
  const [report, days] = await Promise.all([usageReport({ fresh }), usageByDay(30)]);
  const checked = new Date(report.checkedAt).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit" });

  const inRange = days.slice(-RANGES[range].days);
  const callsOf = (id: string) => inRange.reduce((n, d) => n + (d.values[id] ?? 0), 0);
  const week = days.slice(-7);
  const sparkOf = (id: string) => week.map((d) => d.values[id] ?? 0);
  const todayCalls = report.services.reduce((n, s) => n + (counted(s) ? s.today.calls : 0), 0);

  const rank = (s: ServiceUsage) => (s.quota || s.live.status === "error" ? 0 : s.live.status === "low" ? 1 : idle(s) ? 3 : 2);
  const sorted = [...report.services].sort((a, b) => rank(a) - rank(b));
  const inUse = sorted.filter((s) => !idle(s));
  const unused = sorted.filter(idle);
  const broken = report.services.filter((s) => s.quota || s.live.status === "error");
  const low = report.services.filter((s) => !s.quota && s.live.status === "low");
  const names = (list: ServiceUsage[]) => list.map((s) => s.name).join(", ");
  const card = (s: ServiceUsage) => (
    <ServiceCard
      key={s.id}
      s={s}
      calls={range === "today" ? s.today.calls : callsOf(s.id)}
      failed={range === "today" ? s.today.failures : range === "7d" ? s.week.failures : 0}
      spark={sparkOf(s.id)}
      rangeWord={RANGES[range].word}
    />
  );
  const labels = week.map((d, i) => (i === week.length - 1 ? "Today" : new Date(`${d.day}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", timeZone: "UTC" })));
  const used = new Set(week.flatMap((d) => Object.keys(d.values)));

  return (
    <>
      <TopActions>
        <Seg label="Range" items={(Object.keys(RANGES) as Range[]).map((r) => ({ href: `/console/usage?range=${r}`, label: RANGES[r].label, active: r === range }))} />
        <Link href={`/console/usage?range=${range}&fresh=1`} className={btn.outline}>
          <RefreshCw aria-hidden /> Refresh
        </Link>
      </TopActions>
      <header className="enter mb-5">
        <p className="label tnum text-ink2">{todayCalls.toLocaleString("en-IN")} calls today</p>
        <h1 className="display mt-1 text-[2.5rem] leading-none">API usage</h1>
        <p className="mt-2 max-w-2xl text-[0.9375rem] text-ink2">Calls each service made, and how much is left. Checked at {checked} IST. Key values are never shown.</p>
      </header>

      <div className="mb-4 space-y-1 text-sm" role="status">
        {broken.length > 0 && (
          <p className="flex items-start gap-2">
            <span className="mt-[0.45rem] size-2 shrink-0 rounded-full bg-verm" aria-hidden />
            <span>
              <span className="font-medium">Failing or out of credit:</span> {names(broken)}. Tareekh uses the next provider meanwhile.
            </span>
          </p>
        )}
        {low.length > 0 && (
          <p className="flex items-start gap-2">
            <span className="mt-[0.45rem] size-2 shrink-0 rounded-full bg-marigold" aria-hidden />
            <span>
              <span className="font-medium">Running low:</span> {names(low)}
            </span>
          </p>
        )}
        {broken.length === 0 && low.length === 0 && report.services.length > 0 && <p className="text-ink2">No key is failing, out of credit or running low.</p>}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{inUse.map(card)}</div>
      {unused.length > 0 && (
        <details className="group mt-4">
          <summary className="press inline-flex cursor-pointer list-none items-center gap-1.5 rounded-lg py-1.5 text-sm text-ink2 hover:text-ink [&::-webkit-details-marker]:hidden">
            <ChevronRight className="size-4 transition-transform duration-220 group-open:rotate-90" aria-hidden />
            {unused.length} not in use: {names(unused)}
          </summary>
          <div className="mt-2 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{unused.map(card)}</div>
        </details>
      )}

      <Card title="Calls, last 7 days" className="enter mt-5" id="usage-chart" aside={<span className="label text-ink2">By service</span>}>
        <StackedBars days={week.map((d, i) => ({ label: labels[i], values: d.values }))} series={SERIES.filter((s) => used.has(s.key))} unit="calls" />
      </Card>
    </>
  );
}
