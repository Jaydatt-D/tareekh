import Link from "next/link";
import { ArrowUpRight, Bell, BellRing, CircleCheck, FolderOpen, MessagesSquare, Radar, ShieldCheck, Sparkles, Timer, TriangleAlert } from "lucide-react";
import { todayIst } from "@/core/speech/format";
import { isLang, LANGS } from "@/core/i18n/languages";
import { LADDER_ORDER } from "@/adapters";
import { ladderStatus, type ProviderStatus } from "@/platform/registry";
import { assist } from "@/platform/repositories/assist";
import { cases } from "@/platform/repositories/cases";
import { outbox } from "@/platform/repositories/outbox";
import { turns, type TurnLog } from "@/platform/repositories/turns";
import { overview } from "@/services/console-service";
import { lastUsageLow } from "@/services/usage-service";
import { ActionButton, AutoRefresh, RetryAll } from "@/components/console/actions";
import { AnimatedNumber } from "@/components/console/animated-number";
import { Bars, btn, Card, DateTile, HBars, lastDays, perDay, Seg, Tag } from "@/components/console/kit";
import { TopActions } from "@/components/console/topbar";
import { daysBetween, Empty, fmtClock, fmtDate, fmtTime, istDay, PageTitle } from "@/components/console/ui";
import { cn } from "@/lib/utils";
import { consoleAllowed } from "@/app/console/guard";

export const dynamic = "force-dynamic";

const EVENT: Record<string, { label: string; tone: "marigold" | "soft" | "ledger" }> = {
  first_seen: { label: "First seen", tone: "ledger" },
  next_date_changed: { label: "New date", tone: "marigold" },
  new_hearing: { label: "New hearing", tone: "marigold" },
  new_order: { label: "New order", tone: "soft" },
  disposed: { label: "Disposed", tone: "ledger" },
  stage_changed: { label: "New stage", tone: "soft" },
};

/** The five steps of a conversation, in the order they happen. */
const STEPS: { cap: "stt" | "llm" | "courts" | "tts" | "messaging"; label: string }[] = [
  { cap: "stt", label: "Listening" },
  { cap: "llm", label: "Understanding" },
  { cap: "courts", label: "Case records" },
  { cap: "tts", label: "Speaking" },
  { cap: "messaging", label: "Reminders" },
];

/** The time this request is served (a server page renders once per request). */
const clock = () => Date.now();

const WORDS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];
/** "Two", "Three"… up to ten, then the number: how the overview's cards count. */
const say = (n: number) => WORDS[n] ?? n.toLocaleString("en-IN");

function waited(iso: string, now: number): string {
  const min = Math.max(0, Math.round((now - Date.parse(iso)) / 60_000));
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  return h < 48 ? `${h} h ${min % 60} min` : `${Math.floor(h / 24)} days`;
}

/** "+12% on yesterday", from yesterday's count and today's. */
function onYesterday(today: number, yesterday: number): string {
  if (yesterday === 0) return today === 0 ? "None yesterday either" : "None yesterday";
  const pct = Math.round(((today - yesterday) / yesterday) * 100);
  return pct === 0 ? "Same as yesterday" : `${pct > 0 ? "+" : "−"}${Math.abs(pct)}% on yesterday`;
}
/** Providers that keep Tareekh working but stand in for the real thing. */
const STAND_IN = new Set(["sample", "outbox", "rules", "browser"]);

const RANGES = { today: { label: "Today", days: 1 }, "7d": { label: "7 days", days: 7 }, "30d": { label: "30 days", days: 30 } } as const;
type Range = keyof typeof RANGES;

function activeIndex(cap: string, list: ProviderStatus[]): number {
  const paid = list.findIndex((p) => !p.free && (p.state === "ready" || p.state === "degraded"));
  if (paid >= 0) return paid;
  return cap === "courts" ? list.findIndex((p) => p.id === "sample") : list.findIndex((p) => p.free);
}

const ms = (n?: number) => (n === undefined ? "—" : n < 1000 ? `${Math.round(n)} ms` : `${(n / 1000).toFixed(1)} s`);
function median(values: number[]): number | undefined {
  if (!values.length) return undefined;
  const s = [...values].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}

/** A number with its week; the whole tile opens the page behind it. */
function StatTile({ icon, label, value, hint, bars, warn, href, format }: { icon: React.ReactNode; label: string; value: React.ReactNode; hint: React.ReactNode; bars: number[]; warn?: boolean; href: string; format?: (v: number) => string }) {
  return (
    <Link href={href} className="group relative flex min-w-0 flex-col justify-between gap-4 p-5 transition-colors duration-220 hover:bg-ledger/45 focus-visible:bg-ledger/45">
      <ArrowUpRight className="absolute top-4 right-4 size-4 -translate-x-1 translate-y-1 text-ink2 opacity-0 transition-[opacity,translate] duration-220 ease-(--ease-out) group-hover:translate-0 group-hover:opacity-100" aria-hidden />
      <div>
        <p className="label flex items-center gap-2 [&_svg]:size-3.5">
          {icon}
          {label}
        </p>
        <p className="display tnum mt-3 text-[2.75rem] leading-none text-ink">{value}</p>
        <p className={cn("mt-2 text-[0.8125rem] text-ink2", warn && "font-medium text-verm")}>{hint}</p>
      </div>
      <Bars values={bars} format={format} />
    </Link>
  );
}

export default async function ConsoleOverview({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (!(await consoleAllowed())) return null;
  const sp = await searchParams;
  const range: Range = sp.range === "7d" || sp.range === "30d" ? sp.range : "today";
  const today = todayIst();
  const o = await overview();
  const days = lastDays(7);
  // From IST midnight, `n` days back including today.
  const startOf = (n: number) => new Date(Date.parse(`${today}T00:00:00+05:30`) - (n - 1) * 86_400_000).toISOString();
  const from = startOf(RANGES[range].days);
  const [recent, all, tracked, events, waiting] = await Promise.all([
    turns.since(startOf(Math.max(RANGES[range].days, 7))).catch((): TurnLog[] => []),
    outbox.list({ limit: 1000 }).catch(() => []),
    cases.list({ trackedOnly: true, limit: 60 }),
    cases.events({ limit: 300 }).catch(() => []),
    assist.list("open").catch(() => []),
  ]);
  const now = clock();
  const titleOf = new Map(tracked.map(({ record: r }) => [r.cnr, r.petitioners[0] && r.respondents[0] ? `${r.petitioners[0].name} v. ${r.respondents[0].name}` : r.cnr]));
  const inRange = recent.filter((t) => t.createdAt >= from);
  const sessions = new Set(inRange.map((t) => t.sessionId)).size;
  const isAnswer = (t: TurnLog) => t.replyKind === "answer";
  const isAdvice = (t: TurnLog) => t.replyKind === "advice" || t.replyKind === "legal_help";
  const answered = inRange.filter(isAnswer).length;
  const answeredSessions = new Set(inRange.filter(isAnswer).map((t) => t.sessionId)).size;
  const advice = inRange.filter(isAdvice).length;
  const timings = inRange.map((t) => t.timings.total).filter((n): n is number => typeof n === "number");
  const delivered = all.filter((m) => (m.status === "sent" || m.status === "simulated") && m.sentAt && m.sentAt >= from);
  const failed = all.filter((m) => m.status === "failed");
  const rangeWord = range === "today" ? "today" : `in the last ${RANGES[range].label}`;
  const dayOf = (t: TurnLog) => istDay(t.createdAt);

  const spark = {
    sessions: days.map((d) => new Set(recent.filter((t) => dayOf(t) === d.day).map((t) => t.sessionId)).size),
    answers: perDay(recent.filter(isAnswer), dayOf, days),
    tracked: perDay(events.filter((e) => e.type === "first_seen"), (e) => istDay(e.detectedAt), days),
    reminders: perDay(all.filter((m) => m.sentAt && m.status !== "failed"), (m) => (m.sentAt ? istDay(m.sentAt) : undefined), days),
    advice: perDay(recent.filter(isAdvice), dayOf, days),
    median: days.map((d) => median(recent.filter((t) => dayOf(t) === d.day).map((t) => t.timings.total).filter((n): n is number => typeof n === "number")) ?? 0),
  };

  const upcoming = tracked.filter((c) => c.record.nextHearing && c.record.nextHearing.date >= today).slice(0, 5);
  const ladder = ladderStatus({ stt: LADDER_ORDER.stt, tts: LADDER_ORDER.tts, llm: LADDER_ORDER.llm, courts: LADDER_ORDER.courts, messaging: LADDER_ORDER.messaging });

  const byLang: Record<string, number> = {};
  for (const t of inRange) byLang[t.lang] = (byLang[t.lang] ?? 0) + 1;
  const langRows = Object.entries(byLang)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([lang, n]) => ({
      key: lang,
      value: n,
      label: isLang(lang) ? (
        <>
          {LANGS[lang].english} {lang !== "en" && <span className="text-ink2">{LANGS[lang].native}</span>}
        </>
      ) : (
        lang
      ),
    }));

  type Attention = { tone: "verm" | "marigold" | "forest"; text: string; detail: string; action: React.ReactNode };
  const attention: Attention[] = [];
  if (failed.length > 0)
    attention.push({
      tone: "verm",
      text: `${say(failed.length)} ${failed.length === 1 ? "reminder" : "reminders"} did not send`,
      detail: failed[0]?.error ? `${failed[0].error}. Fix it, then send ${failed.length === 1 ? "it" : "them"} again.` : "Open each one to see the error, then send it again.",
      action:
        failed.length <= 10 ? (
          <RetryAll ids={failed.map((m) => m.id)} label={failed.length === 1 ? "Retry" : failed.length === 2 ? "Retry both" : "Retry all"} />
        ) : (
          <Link href="/console/outbox" className={btn.forest}>
            Retry on Reminders
          </Link>
        ),
    });
  const queue = waiting.length ? waiting : [];
  if (o.assistOpen > 0) {
    const oldest = queue.reduce<string | undefined>((a, r) => (!a || r.createdAt < a ? r.createdAt : a), undefined);
    const byLang: Record<string, number> = {};
    for (const r of queue) byLang[r.lang] = (byLang[r.lang] ?? 0) + 1;
    const [topLang, topN] = Object.entries(byLang).sort((a, b) => b[1] - a[1])[0] ?? [];
    const many = topLang && topN && topN > 1 && isLang(topLang) ? ` ${say(topN)} in ${LANGS[topLang].english}.` : "";
    attention.push({
      tone: "marigold",
      text: `${say(o.assistOpen)} ${o.assistOpen === 1 ? "person is" : "people are"} waiting for a volunteer`,
      detail: oldest ? `${o.assistOpen === 1 ? "They have" : "Oldest has"} waited ${waited(oldest, now)}.${many}` : "Tareekh couldn't find their case twice, or they asked for legal advice.",
      action: (
        <Link href="/console/assist" className={btn.outline}>
          Open queue
        </Link>
      ),
    });
  }
  for (const low of lastUsageLow())
    attention.push({
      tone: "marigold",
      text: `${low.name} credits are running low`,
      detail: `${low.headline}.`,
      action: (
        <Link href="/console/usage" className={btn.outline}>
          See usage
        </Link>
      ),
    });
  const moved = events.find((e) => e.type === "next_date_changed" && now - Date.parse(e.detectedAt) < 86_400_000);
  if (moved) {
    const p = moved.payload as { from?: unknown; to?: unknown };
    attention.push({
      tone: "forest",
      text: "Case Watch found a new date",
      detail: typeof p.from === "string" && typeof p.to === "string" ? `${moved.cnr} moved from ${fmtDate(p.from)} to ${fmtDate(p.to)}.` : `${moved.cnr} has a new next date.`,
      action: (
        <Link href={`/console/case/${moved.cnr}?lang=en`} className={btn.outline}>
          View case
        </Link>
      ),
    });
  }
  if (o.errors24h > 0)
    attention.push({
      tone: "verm",
      text: `${o.errors24h} ${o.errors24h === 1 ? "error" : "errors"} logged in the last 24 hours`,
      detail: "The logs show which provider failed and when.",
      action: (
        <Link href="/console/system" className={btn.outline}>
          See logs
        </Link>
      ),
    });
  const noDate = tracked.filter((c) => !c.record.nextHearing && !c.record.status.disposed).length;
  if (noDate > 0)
    attention.push({
      tone: "forest",
      text: `${noDate} tracked ${noDate === 1 ? "case has" : "cases have"} no next date yet`,
      detail: "Run Case Watch to check them again.",
      action: (
        <Link href="/console/cases?view=nodate" className={btn.outline}>
          See cases
        </Link>
      ),
    });

  return (
    <>
      <AutoRefresh />
      <TopActions>
        <span className="label hidden text-[0.625rem] xl:inline">Updated {fmtClock(new Date().toISOString())} · auto every 5 min</span>
        <ActionButton url="/api/v1/console/watch" label="Run Case Watch now" variant="outline" icon={<Radar aria-hidden />} />
      </TopActions>
      <PageTitle
        title="Overview"
        eyebrow={new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Kolkata" }).format(new Date(`${today}T00:00:00+05:30`))}
        description={`What Tareekh did ${range === "today" ? "today" : `in the last ${RANGES[range].label}`}, and what needs a person.`}
        actions={<Seg label="Range" items={(Object.keys(RANGES) as Range[]).map((r) => ({ href: r === "today" ? "/console" : `/console?range=${r}`, label: RANGES[r].label, active: r === range }))} />}
      />

      <section aria-label="Key numbers" className="overflow-hidden rounded-2xl border border-rule bg-sheet">
        <div className="-mr-px -mb-px grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 [&>*]:border-r [&>*]:border-b [&>*]:border-rule">
          <StatTile
            icon={<MessagesSquare aria-hidden />}
            label="Conversations"
            value={<AnimatedNumber value={sessions} />}
            hint={range === "today" ? onYesterday(spark.sessions[6] ?? 0, spark.sessions[5] ?? 0) : `${inRange.length.toLocaleString("en-IN")} turns ${rangeWord}`}
            bars={spark.sessions}
            href="/console/conversations"
          />
          <StatTile icon={<Sparkles aria-hidden />} label="Answers given" value={<AnimatedNumber value={answered} />} hint={`${sessions ? Math.round((answeredSessions / sessions) * 100) : 0}% of conversations`} bars={spark.answers} href="/console/conversations" />
          <StatTile icon={<FolderOpen aria-hidden />} label="Cases tracked" value={<AnimatedNumber value={o.cases.tracked} />} hint={`+${spark.tracked.reduce((a, b) => a + b, 0)} this week`} bars={spark.tracked} href="/console/cases?view=tracked" />
          <StatTile
            icon={<BellRing aria-hidden />}
            label="Reminders sent"
            value={<AnimatedNumber value={delivered.length} />}
            hint={failed.length ? `${failed.length} failed, see below` : `${o.outbox.pending} due next`}
            warn={failed.length > 0}
            bars={spark.reminders}
            href="/console/outbox"
          />
          <StatTile icon={<ShieldCheck aria-hidden />} label="Advice redirected" value={<AnimatedNumber value={advice} />} hint="Sent to 15100 or a volunteer" bars={spark.advice} href="/console/assist" />
          <StatTile icon={<Timer aria-hidden />} label="Median reply" value={ms(median(timings))} hint="Listening to speaking" bars={spark.median} href="/console/system" format={(v) => (v ? ms(v) : "—")} />
        </div>
      </section>

      <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section aria-labelledby="attention-h" className="min-w-0 overflow-hidden rounded-2xl border border-rule bg-sheet">
          <div className="flex min-h-13 items-center gap-2.5 border-b border-rule px-5 py-3">
            {attention.length ? <TriangleAlert className="size-4.5 text-ink2" aria-hidden /> : <CircleCheck className="size-5 text-forest" aria-hidden />}
            <h2 id="attention-h" className="flex items-center gap-2 text-[0.9375rem] font-semibold">
              {attention.length ? "Needs attention" : "Nothing needs attention right now"}
              {attention.length > 0 && <span className="tnum rounded-full bg-ledger px-2 text-xs font-medium text-ink2">{attention.length}</span>}
            </h2>
          </div>
          {attention.length === 0 ? (
            <Empty>Failed reminders, people waiting for a volunteer and errors show up here.</Empty>
          ) : (
            <ul className="stagger divide-y divide-rule">
              {attention.map((a) => (
                <li key={a.text} className="arrive flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5 transition-colors duration-220 hover:bg-ledger/40">
                  <span className={cn("w-1 self-stretch rounded-full", a.tone === "verm" ? "bg-verm" : a.tone === "marigold" ? "bg-marigold" : "bg-forest")} aria-hidden />
                  <div className="min-w-0 flex-1 basis-56">
                    <p className="text-[0.9375rem] font-semibold">{a.text}</p>
                    <p className="line-clamp-2 text-[0.8125rem] text-ink2">{a.detail}</p>
                  </div>
                  {a.action}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="upcoming-h" className="min-w-0 overflow-hidden rounded-2xl border border-rule bg-sheet">
          <div className="flex min-h-13 items-center justify-between gap-2 border-b border-rule px-5 py-3">
            <h2 id="upcoming-h" className="text-[0.9375rem] font-semibold">
              Upcoming hearings
            </h2>
            <Link href="/console/cases?view=week" className="text-[0.8125rem] font-semibold text-forest hover:underline">
              All cases
            </Link>
          </div>
          {upcoming.length === 0 ? (
            <Empty>No tracked case has a hearing coming up.</Empty>
          ) : (
            <ol className="divide-y divide-rule">
              {upcoming.map(({ record: r }) => {
                const date = r.nextHearing!.date;
                const left = daysBetween(today, date);
                const note = left <= 1 ? "Reminder goes out today" : "Reminder set";
                return (
                  <li key={r.cnr} className="arrive group relative flex items-center gap-3.5 px-5 py-3 transition-colors duration-220 hover:bg-ledger/40">
                    <DateTile date={date} tone={left <= 2 ? "marigold" : "ledger"} className="transition-transform duration-220 ease-(--ease-out) group-hover:-rotate-3 group-hover:scale-105" />
                    <div className="min-w-0 flex-1">
                      <Link href={`/console/case/${r.cnr}?lang=en`} className="block truncate text-[0.9375rem] font-semibold group-hover:text-forest after:absolute after:inset-0">
                        {r.petitioners[0]?.name} v. {r.respondents[0]?.name}
                      </Link>
                      <p className="truncate text-[0.8125rem] text-ink2">{r.court.name}</p>
                    </div>
                    <span className={cn("grid size-8 shrink-0 place-items-center rounded-lg", left <= 1 ? "bg-verm-soft text-verm" : "text-ink2")} title={note}>
                      <Bell className="size-4" aria-hidden />
                      <span className="sr-only">{note}</span>
                    </span>
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Card title="What is serving each step" aside={<Link href="/console/system" className="text-[0.8125rem] font-semibold text-forest hover:underline">All fallbacks</Link>}>
          <ul className="space-y-3">
            {STEPS.map(({ cap, label }) => {
              const list = ladder[cap] ?? [];
              const at = activeIndex(cap, list);
              const active = list[at];
              return (
                <li key={cap} className="grid grid-cols-[5.5rem_1fr_auto] items-center gap-3">
                  <span className="label text-[0.625rem]">{label}</span>
                  {/* One serves. The ones after it are backups, each tried only if the ones before it fail; they never run together. */}
                  <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                    {active && (
                      <span
                        className={cn(
                          "inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-[0.75rem] font-medium whitespace-nowrap",
                          STAND_IN.has(active.id) && cap === "messaging" ? "border border-marigold bg-marigold-soft text-ink" : "bg-forest text-on-forest",
                        )}
                        title="Serving now"
                      >
                        <span className="live-dot size-1.5 rounded-full bg-marigold text-marigold" aria-hidden />
                        {active.label}
                        <span className="sr-only"> (serving now)</span>
                      </span>
                    )}
                    {list.slice(at + 1).length > 0 && (
                      <>
                        <span className="text-[0.6875rem] text-ink2">if it fails:</span>
                        <ol className="contents" aria-label={`${label} backups, tried one at a time only if the one serving fails`}>
                          {list.slice(at + 1, at + 4).map((p, i) => (
                            <li key={p.id} className="flex items-center gap-1.5">
                              {i > 0 && <span className="text-[0.6875rem] text-ink2">then</span>}
                              <span className="inline-flex h-7 items-center rounded-md border border-dashed border-rule px-2.5 text-[0.75rem] font-medium whitespace-nowrap text-ink2" title={p.state === "key_not_set" ? "Key not set" : "Backup: used only if the ones before it fail"}>
                                {p.label}
                              </span>
                            </li>
                          ))}
                        </ol>
                      </>
                    )}
                  </div>
                  <span className="tnum font-mono text-[0.6875rem] text-ink2">{active?.lastLatencyMs !== undefined ? ms(active.lastLatencyMs) : "—"}</span>
                </li>
              );
            })}
          </ul>
        </Card>

        <Card title="Conversations by language" aside={<span className="label text-[0.625rem]">{RANGES[range].label}</span>}>
          {langRows.length === 0 ? <Empty>No conversations {rangeWord} yet.</Empty> : <HBars rows={langRows} />}
        </Card>
      </div>

      <Card title="Recent case changes" className="mt-6" aside={<span className="label text-[0.625rem]">Found by Case Watch</span>}>
        {o.recentEvents.length === 0 ? (
          <Empty>Changes found by Case Watch will appear here.</Empty>
        ) : (
          <ol className="divide-y divide-rule">
            {o.recentEvents.map((e) => {
              const ev = EVENT[e.type] ?? { label: e.type, tone: "ledger" as const };
              const p = e.payload as { to?: unknown; from?: unknown };
              return (
                <li key={e.id} className="arrive group relative -mx-2 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg px-2 py-2.5 transition-colors duration-220 hover:bg-ledger/40">
                  <Tag tone={ev.tone} className="min-w-24 justify-center">
                    {ev.label}
                  </Tag>
                  <Link href={`/console/case/${e.cnr}?lang=en`} className="text-[0.875rem] font-medium group-hover:text-forest after:absolute after:inset-0" title={e.cnr}>
                    {titleOf.get(e.cnr) ?? <span className="tnum font-mono text-[0.8125rem]">{e.cnr}</span>}
                  </Link>
                  {typeof p.to === "string" && (
                    <span className="tnum text-[0.8125rem] text-ink2">
                      · {typeof p.from === "string" ? `${fmtDate(p.from)} → ${fmtDate(p.to)}` : fmtDate(p.to)}
                    </span>
                  )}
                  <span className="tnum ml-auto font-mono text-[0.6875rem] text-ink2">{fmtTime(e.detectedAt)}</span>
                </li>
              );
            })}
          </ol>
        )}
      </Card>
    </>
  );
}
