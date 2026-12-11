import Link from "next/link";
import { todayIst } from "@/core/speech/format";
import { ArrowRight, BellRing, CircleCheck, Database, FolderOpen, HandHelping, MessagesSquare, Radar, ShieldCheck, Sparkles, Timer, TriangleAlert } from "lucide-react";
import { LADDER_ORDER } from "@/adapters";
import { ladderStatus, type ProviderStatus } from "@/platform/registry";
import { cases } from "@/platform/repositories/cases";
import { overview } from "@/services/console-service";
import { ActionButton } from "@/components/console/actions";
import { daysBetween, Dot, Empty, fmtTime, PageTitle, Panel, Pill, relDay, Stat } from "@/components/console/ui";
import { cn } from "@/lib/utils";
import { consoleAllowed } from "@/app/console/guard";

export const dynamic = "force-dynamic";

const EVENT_LABEL: Record<string, string> = {
  first_seen: "First looked up",
  next_date_changed: "Next date changed",
  new_hearing: "New hearing recorded",
  new_order: "New order",
  disposed: "Case disposed",
  stage_changed: "Stage changed",
};

const CAPABILITY: Record<string, string> = { stt: "Listening", llm: "Understanding", tts: "Speaking", courts: "Case records", messaging: "Reminders" };
/** Providers that keep Tareekh working but are a stand-in for the real thing. */
const STAND_IN = new Set(["sample", "outbox", "rules", "browser"]);

type Attention = { tone: "bad" | "warn"; icon: React.ReactNode; text: string; detail: string; href: string; cta: string };

function serving(list: ProviderStatus[]): { label: string; tone: "good" | "warn" | "bad"; note: string } {
  const ready = list.filter((p) => p.state === "ready");
  const active = ready.find((p) => !p.free) ?? ready.find((p) => p.free);
  if (!active) return { label: "Nothing available", tone: "bad", note: "down" };
  const shaky = list.some((p) => p.state === "circuit_open" || p.state === "degraded");
  if (STAND_IN.has(active.id)) return { label: active.label, tone: "warn", note: "fallback" };
  return { label: active.label, tone: shaky ? "warn" : "good", note: shaky ? "a provider is failing" : "live" };
}

export default async function ConsoleOverview() {
  if (!(await consoleAllowed())) return null;
  const o = await overview();
  const today = todayIst();
  const upcoming = (await cases.list({ trackedOnly: true, limit: 50 }))
    .filter((c) => c.record.nextHearing && c.record.nextHearing.date >= today)
    .slice(0, 8);
  const ladder = ladderStatus({ stt: LADDER_ORDER.stt, tts: LADDER_ORDER.tts, llm: LADDER_ORDER.llm, courts: LADDER_ORDER.courts, messaging: LADDER_ORDER.messaging });
  const ms = (n?: number) => (n === undefined ? "—" : n < 1000 ? `${n} ms` : `${(n / 1000).toFixed(1)} s`);

  // One place for everything that needs a person: most urgent first.
  const attention: Attention[] = [];
  if (o.outbox.failed > 0)
    attention.push({
      tone: "bad",
      icon: <BellRing />,
      text: `${o.outbox.failed} ${o.outbox.failed === 1 ? "reminder" : "reminders"} failed to send`,
      detail: "Open each one to see the error, then send it again.",
      href: "/console/outbox",
      cta: "Open reminders",
    });
  if (o.assistOpen > 0)
    attention.push({
      tone: "warn",
      icon: <HandHelping />,
      text: `${o.assistOpen} ${o.assistOpen === 1 ? "person needs" : "people need"} a volunteer to find their case`,
      detail: "Find the CNR on eCourts and enter it; they get reminders from then on.",
      href: "/console/assist",
      cta: "Open the queue",
    });
  if (o.errors24h > 0)
    attention.push({
      tone: "bad",
      icon: <TriangleAlert />,
      text: `${o.errors24h} ${o.errors24h === 1 ? "error" : "errors"} logged in the last 24 hours`,
      detail: "The logs show which provider failed and when.",
      href: "/console/system",
      cta: "See logs",
    });
  const courts = serving(ladder.courts);
  if (ladder.courts.find((p) => p.state === "ready" && !STAND_IN.has(p.id) && p.id !== "cache") === undefined)
    attention.push({
      tone: "warn",
      icon: <Database />,
      text: "Case records come from the sample data",
      detail: "No live court source is set, so answers use fictional sample cases. Set an eCourts or Firecrawl key for real records.",
      href: "/console/system",
      cta: "See setup",
    });

  return (
    <>
      <PageTitle
        title="Overview"
        description="How people are using Tareekh, what needs a person, and which hearings are coming up."
        actions={<ActionButton url="/api/v1/console/watch" label="Run Case Watch now" variant="signal" icon={<Radar aria-hidden />} />}
      />

      {/* Headline numbers */}
      <section aria-label="Key numbers" className="overflow-hidden rounded-xl border bg-card shadow-soft">
        <div className="-mr-px -mb-px grid grid-cols-2 md:grid-cols-3 2xl:grid-cols-6 [&>*]:border-r [&>*]:border-b">
        <Stat icon={<MessagesSquare />} label="Conversations" value={o.turns.sessions} hint={`${o.turns.turns.toLocaleString("en-IN")} turns`} />
        <Stat icon={<Sparkles />} label="Answers given" value={o.turns.answered} hint={`${Math.round(o.turns.llmShare * 100)}% used a language model`} />
        <Stat icon={<FolderOpen />} label="Cases tracked" value={o.cases.tracked} hint={`${o.cases.upcoming7d} hearings in the next 7 days`} />
        <Stat icon={<BellRing />} label="Reminders sent" value={o.outbox.sent + o.outbox.simulated} hint={`${o.outbox.pending} due · ${o.outbox.failed} failed`} tone={o.outbox.failed ? "warn" : undefined} />
        <Stat icon={<ShieldCheck />} label="Advice redirected" value={o.turns.adviceDeflected} hint="sent to free legal aid" />
        <Stat icon={<Timer />} label="Median reply" value={ms(o.turns.p50)} hint={`p95 ${ms(o.turns.p95)}`} />
        </div>
      </section>

      {/* Needs attention */}
      <section aria-labelledby="attention-h" className={cn("mt-6 overflow-hidden rounded-xl border shadow-soft", attention.length ? "border-signal/60 bg-card" : "bg-card")}>
        <div className={cn("flex items-center gap-2.5 px-5 py-3", attention.length && "border-b border-signal/40 bg-signal/15")}>
          {attention.length ? (
            <span className="size-2.5 rounded-full bg-signal shadow-[0_0_0_4px_color-mix(in_srgb,var(--signal)_25%,transparent)]" aria-hidden />
          ) : (
            <CircleCheck className="size-5 text-seal" aria-hidden />
          )}
          <h2 id="attention-h" className="text-base font-semibold">
            {attention.length ? `Needs attention (${attention.length})` : "Nothing needs attention right now"}
          </h2>
        </div>
        {attention.length > 0 && (
          <ul className="divide-y">
            {attention.map((a) => (
              <li key={a.href + a.text} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5">
                <span className={cn("grid size-9 shrink-0 place-items-center rounded-lg [&_svg]:size-[1.15rem]", a.tone === "bad" ? "bg-tareekh/10 text-tareekh" : "bg-amber-soft text-amber")} aria-hidden>
                  {a.icon}
                </span>
                <div className="min-w-0 flex-1 basis-64">
                  <p className="font-semibold">{a.text}</p>
                  <p className="text-sm text-muted-foreground">{a.detail}</p>
                </div>
                <Link href={a.href} className="press inline-flex h-9 items-center gap-1.5 rounded-lg border bg-card px-3 text-sm font-medium text-stamp hover:bg-stamp-soft">
                  {a.cta}
                  <ArrowRight className="size-4" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        {/* Upcoming hearings as an agenda */}
        <Panel title="Upcoming hearings" count={upcoming.length} action={<Link href="/console/cases" className="text-sm font-medium text-stamp hover:underline">All cases</Link>}>
          {upcoming.length === 0 ? (
            <Empty>No tracked case has a hearing coming up. Cases are tracked once someone asks for a reminder or confirms their case.</Empty>
          ) : (
            <ol className="divide-y">
              {upcoming.map(({ record: r }) => {
                const date = r.nextHearing!.date;
                const d = new Date(`${date}T00:00:00+05:30`);
                const soon = daysBetween(today, date) <= 2;
                return (
                  <li key={r.cnr} className="flex gap-4 px-5 py-3.5">
                    <div className={cn("tnum flex w-14 shrink-0 flex-col items-center rounded-lg border py-1.5 leading-none", soon ? "border-signal bg-signal/15" : "bg-muted/50")}>
                      <span className="text-[0.8125rem] font-medium text-muted-foreground">{d.toLocaleDateString("en-IN", { month: "short", timeZone: "Asia/Kolkata" })}</span>
                      <span className="mt-1 text-xl font-semibold text-ink">{d.toLocaleDateString("en-IN", { day: "numeric", timeZone: "Asia/Kolkata" })}</span>
                      <span className="mt-1 text-[0.8125rem] text-muted-foreground">{d.toLocaleDateString("en-IN", { weekday: "short", timeZone: "Asia/Kolkata" })}</span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className={cn("text-sm font-semibold", soon ? "text-ink" : "text-stamp")}>
                        {soon && <span className="mr-1.5 inline-block size-2 rounded-full bg-signal align-middle" aria-hidden />}
                        {relDay(today, date)}
                      </p>
                      <Link href={`/case/${r.cnr}?lang=en`} className="mt-0.5 block font-semibold hover:text-stamp hover:underline">
                        {r.petitioners[0]?.name} vs {r.respondents[0]?.name}
                      </Link>
                      <p className="truncate text-sm text-muted-foreground">
                        <span className="tnum">{r.cnr}</span> · {r.court.name}
                      </p>
                    </div>
                    <div className="hidden shrink-0 sm:block">
                      <Pill value={r.source.kind} />
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </Panel>

        <div className="min-w-0 space-y-6">
          <Panel title="What is serving each step" action={<Link href="/console/system" className="text-sm font-medium text-stamp hover:underline">Full ladder and logs</Link>}>
            <ul className="divide-y">
              {Object.entries(ladder).map(([cap, list]) => {
                const s = cap === "courts" ? courts : serving(list);
                return (
                  <li key={cap} className="flex items-center justify-between gap-3 px-5 py-3">
                    <Dot tone={s.tone}>
                      <span className="font-medium">{CAPABILITY[cap] ?? cap}</span>
                    </Dot>
                    <span className="min-w-0 text-right text-sm">
                      <span className="block truncate">{s.label}</span>
                      <span className={cn("text-[0.8125rem]", s.tone === "good" ? "text-seal" : s.tone === "warn" ? "text-amber" : "text-tareekh")}>{s.note}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </Panel>

          <Panel title="Recent case changes">
            {o.recentEvents.length === 0 ? (
              <Empty>Changes found by Case Watch will appear here.</Empty>
            ) : (
              <ol className="relative px-5 py-3 before:absolute before:inset-y-5 before:left-[1.6rem] before:w-px before:bg-border">
                {o.recentEvents.map((e) => (
                  <li key={e.id} className="relative flex gap-3 py-2">
                    <span className="relative z-10 mt-1.5 size-2.5 shrink-0 rounded-full border-2 border-card bg-stamp ring-1 ring-stamp/40" aria-hidden />
                    <div className="flex min-w-0 flex-1 flex-wrap justify-between gap-x-3">
                      <span className="min-w-0">
                        <span className="font-medium">{EVENT_LABEL[e.type] ?? e.type}</span>
                        <span className="tnum block text-sm text-muted-foreground">{e.cnr}</span>
                      </span>
                      <span className="tnum text-sm whitespace-nowrap text-muted-foreground">{fmtTime(e.detectedAt)}</span>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}
