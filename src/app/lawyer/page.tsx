import Link from "next/link";
import { ArrowUpRight, ArrowRight, BellRing, CalendarDays, ChevronRight, Check, Clock, EyeOff, FolderOpen, HeartHandshake, KeyRound, ListChecks, Send, Users, type LucideIcon } from "lucide-react";
import { stageText } from "@/core/lexicon/stages";
import type { StageCode } from "@/core/domain/types";
import { todayIst } from "@/core/speech/format";
import { Bars, Card, DateTile, Donut, Tag, btn, lastDays, perDay } from "@/components/console/kit";
import { AnimatedNumber } from "@/components/console/animated-number";
import { TopActions } from "@/components/console/topbar";
import { daysBetween, fmtDayWith } from "@/components/console/ui";
import { hearingReminder, nudgedToday } from "@/services/lawyer-todo";
import { currentLawyer } from "@/services/lawyer-auth";
import { lawyerOverview, lawyerSide } from "@/services/lawyer-service";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const metadata = { title: "Overview" };

const f = (iso: string, o: Intl.DateTimeFormatOptions) => fmtDayWith(iso, o);
const WORDS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];
const word = (n: number) => WORDS[n] ?? String(n);
/** "Deshmukh v. Pawar" from "Sandeep Deshmukh vs Ramesh Pawar": surnames read faster in a small chip. */
const shortTitle = (t: string) =>
  t
    .split(/\s+vs?\.?\s+/i)
    .map((p) => p.trim().split(/\s+/).at(-1) ?? p)
    .join(" v. ");
// The Docket's stage colours: early stages pale, the middle forest, judgment marigold.
const STAGE_BAR: Partial<Record<string, string>> = { filing: "bg-forest/25", notice: "bg-forest/25", appearance: "bg-forest/25", judgment: "bg-marigold", orders: "bg-marigold" };

/** A note or update older than this, still not opened or answered, is worth a nudge. */
const NUDGE_DAYS = 2;

type ToDo = { key: string; icon: LucideIcon; title: string; detail?: string; href: string; action: string; tone?: "verm" | "marigold"; done?: string };

/**
 * What needs the lawyer today, each with the one thing to do about it:
 * tomorrow's hearings, updates and notes their clients haven't answered or
 * opened, and people waiting for a volunteer.
 */
function toDo({
  today,
  running,
  requests,
  messages,
  queueOpen,
}: {
  today: string;
  running: { id: number; clientName: string; title: string; court: string; nextDate?: string }[];
  requests: { linkId: number; status: string; createdAt: string; clientName: string }[];
  messages: { linkId: number; kind: string; sendOn: string; seenAt?: string; clientName: string; createdAt: string }[];
  queueOpen: number;
}): { todo: ToDo[]; done: ToDo[] } {
  const out: ToDo[] = [];
  const day = (iso: string) => f(iso.slice(0, 10), { day: "numeric", month: "short" });
  for (const c of running.filter((c) => c.nextDate && daysBetween(today, c.nextDate) === 1))
  {
    const sent = hearingReminder(c.id, c.nextDate, messages, today);
    out.push({ key: `t${c.id}`, icon: CalendarDays, title: `${c.clientName}: hearing tomorrow`, detail: c.court || undefined, href: `/lawyer/cases/${c.id}#reminder`, action: "Send a reminder", tone: "marigold", done: sent && `Reminder sent to ${c.clientName} for tomorrow's hearing` });
  }
  const waiting = new Map<number, (typeof requests)[number]>();
  for (const r of requests) if (r.status === "pending" && daysBetween(r.createdAt.slice(0, 10), today) >= NUDGE_DAYS && !waiting.has(r.linkId)) waiting.set(r.linkId, r);
  for (const r of waiting.values())
    out.push({
      done: nudgedToday(r.linkId, r.createdAt, messages, today) && `Reminded ${r.clientName} to answer your update`, key: `r${r.linkId}`, icon: Clock, title: `${r.clientName} hasn't answered your update`, detail: `Sent ${day(r.createdAt)}`, href: "/lawyer/requests?status=pending", action: "Remind them", tone: "verm" });
  const unseen = new Map<number, (typeof messages)[number]>();
  for (const m of messages) if (!m.seenAt && m.sendOn <= today && daysBetween(m.sendOn, today) >= NUDGE_DAYS && !unseen.has(m.linkId)) unseen.set(m.linkId, m);
  for (const m of unseen.values())
    out.push({
      done: nudgedToday(m.linkId, m.createdAt, messages, today) && `Sent ${m.clientName} another message`, key: `m${m.linkId}`, icon: EyeOff, title: `${m.clientName} hasn't opened your ${m.kind === "note" ? "note" : "reminder"}`, detail: `Sent ${day(m.sendOn)}`, href: `/lawyer/cases/${m.linkId}`, action: "Open", tone: "verm" });
  if (queueOpen > 0) out.push({ key: "queue", icon: HeartHandshake, title: queueOpen === 1 ? "One person is waiting for a volunteer lawyer" : `${queueOpen} people are waiting for a volunteer lawyer`, href: "/lawyer/volunteer", action: "Open the queue" });
  // Done: off the list, and under "Done today" instead.
  return { todo: out.filter((t) => !t.done).slice(0, 8), done: out.filter((t) => t.done) };
}

function greeting(now = new Date()) {
  const h = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: "Asia/Kolkata" }).format(now));
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

export default async function LawyerHome() {
  const lawyer = await currentLawyer();
  if (!lawyer) return null;
  const [o, cases, requests, messages] = await Promise.all([lawyerOverview(lawyer.id), lawyerSide.cases(lawyer.id), lawyerSide.requests(lawyer.id), lawyerSide.messages(lawyer.id)]);
  const today = todayIst();
  const first = lawyer.name.replace(/^Adv\.\s*/i, "").split(/\s+/)[0];
  const weekCount = o.week.reduce((n, d) => n + d.count, 0);
  const waitingClients = new Set(requests.filter((r) => r.status === "pending").map((r) => r.linkId)).size;
  const stagePeak = Math.max(1, ...o.byStage.map((s) => s.count));
  const running = cases.filter((c) => !c.disposed);
  const soon = running.filter((c) => c.nextDate && c.nextDate >= today).slice(0, 5);
  const lastAnswer = new Map<number, string>();
  for (const r of requests) if (!lastAnswer.has(r.linkId)) lastAnswer.set(r.linkId, r.status);
  const days = lastDays(7);
  const sentPerDay = perDay(messages, (m) => (m.sendOn <= today ? m.sendOn : undefined), days);
  const unseen = o.messages7 - o.messagesSeen7;
  const answers = [
    { label: "Accepted", value: o.accepted30, cls: "stroke-forest", dot: "bg-forest" },
    { label: "Declined", value: o.declined30, cls: "stroke-verm", dot: "bg-verm" },
    { label: "Waiting", value: o.pending, cls: "stroke-marigold", dot: "bg-marigold" },
  ];
  const sendTo = soon[0] ?? running[0];
  const { todo, done } = toDo({ today, running, requests, messages, queueOpen: o.queueOpen });

  return (
    <>
      <TopActions>
        <Link href="/lawyer/cases#add-client" className={btn.outline}>
          <KeyRound aria-hidden /> Enter a client code
        </Link>
        <Link href={sendTo ? `/lawyer/cases/${sendTo.id}#send-update` : "/lawyer/cases"} className={btn.forest}>
          <Send aria-hidden /> Send an update
        </Link>
      </TopActions>

      <header className="enter mb-6">
        <p className="label text-forest">{f(today, { weekday: "long", day: "numeric", month: "long" })}</p>
        <h1 className="display mt-2 text-[2.75rem] leading-none text-ink sm:text-[3.25rem]">
          {greeting()}, {first}
        </h1>
        <p className="mt-3 text-[0.9375rem] text-ink2">
          {waitingClients ? `${word(waitingClients)} client${waitingClients === 1 ? " hasn't" : "s haven't"} answered your updates.` : "Every client has answered your updates."}{" "}
          {weekCount ? `${word(weekCount)} hearing${weekCount === 1 ? "" : "s"} this week.` : "No hearings this week."}
        </p>
      </header>

      <Card
        id="todo"
        className="mb-6"
        title={
          <>
            <ListChecks className="size-4 text-ink2" aria-hidden /> To do
          </>
        }
        aside={todo.length > 0 && <span className="label text-ink2">{todo.length === 1 ? "1 thing" : `${todo.length} things`}</span>}
      >
        {todo.length === 0 ? (
          <p className="text-sm text-ink2">{done.length ? "All done. Nothing else needs you right now." : "Nothing needs you right now."}</p>
        ) : (
          <ul className="divide-y divide-rule">
            {todo.map((t) => (
              <li key={t.key} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3 first:pt-0 last:pb-0">
                <span className={cn("grid size-8 shrink-0 place-items-center rounded-full", t.tone === "verm" ? "bg-verm-soft text-verm" : t.tone === "marigold" ? "bg-marigold-soft text-ink" : "bg-forest-soft text-forest")} aria-hidden>
                  <t.icon className="size-4" />
                </span>
                <span className="min-w-0 flex-1 text-[0.9375rem]">
                  <span className="font-semibold">{t.title}</span>
                  {t.detail && <span className="block text-[0.8125rem] text-ink2">{t.detail}</span>}
                </span>
                <Link href={t.href} className={btn.outline}>
                  {t.action}
                </Link>
              </li>
            ))}
          </ul>
        )}
        {done.length > 0 && (
          <div className="mt-4 border-t border-rule pt-3">
            <p className="label mb-1.5 text-ink2">Done today</p>
            <ul className="space-y-1">
              {done.map((t) => (
                <li key={t.key} className="enter flex items-center gap-2 text-[0.8125rem] text-ink2">
                  <Check className="size-3.5 shrink-0 text-forest" aria-hidden />
                  <Link href={t.href} className="hover:underline">
                    {t.done}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Card>

      <Card
        title="Hearings in the next 7 days"
        aside={
          <Link href="/lawyer/cases" className="inline-flex items-center gap-1 text-[0.8125rem] font-medium text-forest hover:underline">
            All cases <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        }
      >
        <ol className="-mx-1 flex snap-x gap-2.5 overflow-x-auto px-1 pb-1 lg:grid lg:grid-cols-7 lg:overflow-visible">
          {o.week.map((d, i) => {
            const on = running.filter((c) => c.nextDate === d.day);
            const isToday = d.day === today;
            return (
              <li
                key={d.day}
                className={cn(
                  "enter min-h-36 w-32 shrink-0 snap-start rounded-xl p-3 lg:w-auto",
                  isToday ? "bg-ink text-paper" : on.length ? "lift border border-rule bg-sheet hover:border-forest/40" : "border border-dashed border-rule bg-paper transition-colors duration-220 hover:bg-sheet/60",
                )}
                style={{ animationDelay: `${i * 40}ms` }}
              >
                <p className="flex items-baseline gap-1.5">
                  <span className="display tnum text-[1.75rem] leading-none">{f(d.day, { day: "numeric" })}</span>
                  <span className={cn("font-mono text-[0.625rem] uppercase", isToday ? "text-paper/70" : "text-ink2")}>{f(d.day, { weekday: "short" })}</span>
                </p>
                {isToday && on.length === 0 && <p className="mt-3 text-[0.8125rem] text-paper/80">Today · nothing listed</p>}
                <ul className="stagger mt-3 space-y-1.5">
                  {on.map((c) => (
                    <li key={c.id} className="arrive">
                      <Link href={`/lawyer/cases/${c.id}`} className="press block rounded-lg bg-marigold px-2 py-1.5 text-on-marigold hover:bg-marigold/85 hover:shadow-soft">
                        <span className="block text-[0.8125rem] leading-tight font-semibold">{shortTitle(c.title) || c.clientName}</span>
                        {c.stage && <span className="mt-0.5 block font-mono text-[0.5625rem] uppercase opacity-80">{stageText(c.stage, "en").name}</span>}
                      </Link>
                    </li>
                  ))}
                </ul>
              </li>
            );
          })}
        </ol>
      </Card>

      <section aria-label="This week in numbers" className="mt-6 grid grid-cols-2 overflow-hidden rounded-2xl border border-rule bg-sheet lg:grid-cols-4">
        {[
          { href: "/lawyer/cases", icon: Users, label: "Clients", value: o.clients, hint: o.disposed ? `${o.disposed} case${o.disposed === 1 ? "" : "s"} decided` : "All cases running" },
          { href: "/lawyer/reminders", icon: CalendarDays, label: "Hearings this week", value: weekCount, hint: "Next 7 days" },
          { href: "/lawyer/requests", icon: Clock, label: "Waiting for clients", value: o.pending, hint: "Updates not yet accepted", tone: o.pending ? "text-verm" : undefined },
          { href: "/lawyer/volunteer", icon: HeartHandshake, label: "Volunteer requests", value: o.queueOpen, hint: o.queueOldestHours !== undefined ? `Oldest waiting ${o.queueOldestHours < 48 ? `${o.queueOldestHours} h` : `${Math.round(o.queueOldestHours / 24)} days`}` : "Nobody waiting" },
        ].map((s, i) => (
          <Link
            key={s.label}
            href={s.href}
            className={cn("group relative p-5 transition-colors duration-220 hover:bg-ledger/45", i % 2 === 1 && "border-l border-rule", i >= 2 && "border-t border-rule lg:border-t-0", i === 2 && "lg:border-l")}
          >
            <ArrowUpRight className="absolute top-4 right-4 size-4 -translate-x-1 translate-y-1 text-ink2 opacity-0 transition-[opacity,translate] duration-220 ease-(--ease-out) group-hover:translate-0 group-hover:opacity-100" aria-hidden />
            <p className="label flex items-center gap-2 text-ink2">
              <s.icon className="size-3.5" aria-hidden /> {s.label}
            </p>
            <p className={cn("display tnum mt-2 text-[2.5rem] leading-none", s.tone)}>
              <AnimatedNumber value={s.value} />
            </p>
            <p className="mt-2 text-[0.8125rem] text-ink2">{s.hint}</p>
          </Link>
        ))}
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card
          title={
            <>
              <FolderOpen className="size-4 text-ink2" aria-hidden /> Cases by stage
            </>
          }
          id="by-stage"
        >
          {o.byStage.length === 0 ? (
            <p className="text-sm text-ink2">No running cases yet.</p>
          ) : (
            <ul className="space-y-3">
              {o.byStage.map((s, i) => (
                <li key={s.stage} className="grid grid-cols-[6.5rem_minmax(0,1fr)_1.5rem] items-center gap-3 text-[0.875rem]">
                  <span className="truncate">{stageText(s.stage as StageCode, "en").name}</span>
                  <span className="h-2 overflow-hidden rounded-full bg-ledger">
                    <span className={cn("bar-grow-x block h-full rounded-full", STAGE_BAR[s.stage] ?? "bg-forest")} style={{ width: `${(s.count / stagePeak) * 100}%`, animationDelay: `${i * 60}ms` }} />
                  </span>
                  <span className="tnum text-right font-mono text-[0.75rem] text-ink2">{s.count}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card
          title={
            <>
              <Check className="size-4 text-ink2" aria-hidden /> Client answers, last 30 days
            </>
          }
          id="answers"
        >
          <div className="flex items-center gap-5">
            <Donut parts={answers} />
            <dl className="min-w-0 flex-1 space-y-2 text-[0.875rem]">
              {answers.map((a) => (
                <div key={a.label} className="flex items-center gap-2">
                  <dt className="flex flex-1 items-center gap-2">
                    <span className={cn("size-2.5 rounded-[3px]", a.dot)} aria-hidden />
                    {a.label}
                  </dt>
                  <dd className="tnum font-semibold">{a.value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </Card>

        <Card
          title={
            <>
              <BellRing className="size-4 text-ink2" aria-hidden /> Reminders, last 7 days
            </>
          }
          id="reminders7"
        >
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="display tnum text-[2.75rem] leading-none">
                <AnimatedNumber value={o.messages7} />
              </p>
              <p className="label mt-1 text-ink2">Sent</p>
            </div>
            <Bars values={sentPerDay} className="w-28" height={44} />
          </div>
          <p className="mt-4 text-[0.8125rem] text-ink2">{o.messages7 === 0 ? "None sent this week." : unseen === 0 ? "All seen by clients." : `All seen by clients except ${unseen}.`}</p>
        </Card>
      </div>

      <Card
        className="mt-6 p-0"
        title={
          <span className="flex items-center gap-2 px-5 pt-5">
            <CalendarDays className="size-4 text-ink2" aria-hidden /> Coming up
          </span>
        }
        aside={
          <Link href="/lawyer/cases" className="px-5 pt-5 text-[0.8125rem] font-medium text-forest hover:underline">
            Clients&apos; cases
          </Link>
        }
        id="coming-up"
      >
        {soon.length === 0 ? (
          <p className="px-5 pb-6 text-sm text-ink2">No hearings coming up. Add a client from “Clients&apos; cases”.</p>
        ) : (
          <ul className="divide-y divide-rule border-t border-rule">
            {soon.map((c) => {
              const d = daysBetween(today, c.nextDate!);
              const answer = lastAnswer.get(c.id);
              return (
                <li key={c.id} className="arrive">
                  <Link href={`/lawyer/cases/${c.id}`} className="group flex items-center gap-4 px-5 py-3.5 transition-colors duration-220 hover:bg-ledger/40">
                    <DateTile date={c.nextDate!} tone={d <= 3 ? "marigold" : "ledger"} className="transition-transform duration-220 ease-(--ease-out) group-hover:-rotate-3 group-hover:scale-105" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{shortTitle(c.title) || c.clientName}</span>
                      <span className="block truncate text-[0.8125rem] text-ink2">
                        {[c.stage && stageText(c.stage, "en").name, c.court].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                    {c.pending > 0 ? (
                      <Tag tone="marigold" dot>
                        Waiting for client
                      </Tag>
                    ) : answer === "accepted" ? (
                      <Tag tone="soft">Client accepted your update</Tag>
                    ) : answer === "declined" ? (
                      <Tag tone="verm">Client declined your update</Tag>
                    ) : null}
                    <ChevronRight className="size-4 shrink-0 text-ink2 transition-transform duration-220 group-hover:translate-x-0.5" aria-hidden />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </>
  );
}
