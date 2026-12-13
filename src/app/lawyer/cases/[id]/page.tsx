import { notFound } from "next/navigation";
import { Check, Clock, Send, Volume2 } from "lucide-react";
import { LANGS, isLang } from "@/core/i18n/languages";
import { stageText } from "@/core/lexicon/stages";
import type { StageCode } from "@/core/domain/types";
import { todayIst } from "@/core/speech/format";
import { Seg, Tag, btn, type Tone } from "@/components/console/kit";
import { TopActions, TopCrumb } from "@/components/console/topbar";
import { daysBetween, fmtDayWith } from "@/components/console/ui";
import { MessageForm, ProposeForm } from "@/components/lawyer/forms";
import { hearingReminder } from "@/services/lawyer-todo";
import { currentLawyer } from "@/services/lawyer-auth";
import { lawyerSide } from "@/services/lawyer-service";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const metadata = { title: "Case" };

const f = (iso: string, o: Intl.DateTimeFormatOptions) => fmtDayWith(iso, o);
const day = (iso: string) => f(iso, { day: "numeric", month: "short" });
const long = (iso: string) => f(iso, { weekday: "short", day: "numeric", month: "short" });
/** "13 Dec, 4:12 pm", in India's time. */
const seenWhen = (iso: string) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(new Date(iso));
const stage = (s?: StageCode) => (s ? stageText(s, "en").name : undefined);
const shortTitle = (t: string) =>
  t
    .split(/\s+vs?\.?\s+/i)
    .map((p) => p.trim().split(/\s+/).at(-1) ?? p)
    .join(" v. ");

type Kind = "court" | "next" | "client" | "lawyer" | "pending" | "declined" | "expired" | "reminder" | "note";
type Item = { date: string; kind: Kind; title: string; detail?: string; sub?: string; pill?: { text: string; tone: Tone; dot?: boolean; check?: boolean } };
type Show = "all" | "updates" | "reminders" | "notes";
const GROUP: Record<Kind, Show> = { court: "all", next: "all", client: "notes", lawyer: "updates", pending: "updates", declined: "updates", expired: "updates", reminder: "reminders", note: "notes" };
const DOT: Record<Kind, string> = {
  court: "bg-ink2/40",
  next: "bg-ink ring-4 ring-ink/10",
  client: "bg-ledger ring-2 ring-rule",
  lawyer: "bg-forest",
  pending: "bg-marigold ring-4 ring-marigold/25",
  declined: "bg-verm",
  expired: "bg-sheet ring-2 ring-rule",
  reminder: "bg-ink2",
  note: "bg-ink2",
};

export default async function LawyerCase({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ show?: string }> }) {
  const lawyer = await currentLawyer();
  if (!lawyer) return null;
  const id = Number((await params).id);
  const sp = await searchParams;
  const show: Show = sp.show === "updates" || sp.show === "reminders" || sp.show === "notes" ? sp.show : "all";
  const data = await lawyerSide.client(lawyer.id, id).catch(() => null);
  if (!data) notFound();
  const { link, requests, messages } = data;
  const diary = await lawyerSide.diary(lawyer.id, id);
  const today = todayIst();
  const record = link.record;
  const title = shortTitle(link.title) || link.clientName;
  // The home page's "hearing tomorrow" to-do, done: say so here too.
  const hearingSoon = !link.disposed && link.nextDate && daysBetween(today, link.nextDate) >= 0 && daysBetween(today, link.nextDate) <= 1;
  const sentForHearing = hearingReminder(link.id, link.nextDate, messages, today);
  const langName = isLang(link.lang) ? LANGS[link.lang].english : undefined;

  const items: Item[] = [];
  for (const h of record?.hearings ?? []) items.push({ date: h.date, kind: "court", title: `Court record: ${stage(h.stage) ?? h.purposeRaw}`, detail: h.business });
  if (record?.nextHearing && !link.disposed) items.push({ date: record.nextHearing.date, kind: "next", title: `Next hearing: ${stage(record.nextHearing.stage) ?? record.nextHearing.purposeRaw}`, sub: record.nextHearing.purposeRaw });
  for (const e of diary) {
    const what = [e.stage && `Stage ${stage(e.stage)}`, e.nextDate && `next hearing ${long(e.nextDate)}`].filter(Boolean).join(", ");
    if (e.by === "lawyer") items.push({ date: e.happenedOn, kind: "lawyer", title: "Your update, accepted", detail: [what && what[0]!.toUpperCase() + what.slice(1), e.note && `“${e.note}”`].filter(Boolean).join(". "), pill: { text: "Accepted", tone: "soft" } });
    else items.push({ date: e.happenedOn, kind: "client", title: "Client's own note", detail: e.note ? `“${e.note}”` : what, pill: { text: "Note", tone: "ledger" } });
  }
  for (const r of requests.filter((r) => r.status !== "accepted")) {
    const what = [r.draft.stage && `Stage ${stage(r.draft.stage)}`, r.draft.nextDate && `next hearing ${long(r.draft.nextDate)}`].filter(Boolean).join(", ");
    const detail = [what && what[0]!.toUpperCase() + what.slice(1), r.draft.note && `“${r.draft.note}”`].filter(Boolean).join(". ");
    if (r.status === "pending") items.push({ date: r.createdAt.slice(0, 10), kind: "pending", title: "Waiting for client", detail, sub: `Sent ${day(r.createdAt)}`, pill: { text: "Waiting", tone: "marigold", dot: true } });
    else if (r.status === "declined") items.push({ date: (r.decidedAt ?? r.createdAt).slice(0, 10), kind: "declined", title: "Declined by client", detail, pill: { text: "Declined", tone: "verm" } });
    else items.push({ date: r.createdAt.slice(0, 10), kind: "expired", title: "Not answered (expired)", detail, pill: { text: "Expired", tone: "outline" } });
  }
  for (const m of messages)
    items.push({
      date: m.sendOn,
      kind: m.kind === "note" ? "note" : "reminder",
      title: m.sendOn > today ? (m.kind === "note" ? "Note scheduled" : "Reminder scheduled") : m.kind === "note" ? "Note sent" : "Reminder sent",
      detail: `“${m.text}”`,
      // When the client saw it; a nudge when it has waited unopened for days.
      sub: m.seenAt ? `Seen ${seenWhen(m.seenAt)}` : m.sendOn <= today && daysBetween(m.sendOn, today) >= 2 ? `Not opened in ${daysBetween(m.sendOn, today)} days. Send it again, or call them.` : undefined,
      pill:
        m.sendOn > today
          ? { text: "Scheduled", tone: "outline" }
          : m.seenAt
            ? { text: "Seen by client", tone: "soft", check: true }
            : daysBetween(m.sendOn, today) >= 2
              ? { text: "Not opened", tone: "verm" }
              : { text: "Not seen yet", tone: "ledger" },
    });
  items.sort((a, b) => b.date.localeCompare(a.date));
  const shown = items.filter((i) => show === "all" || GROUP[i.kind] === show);
  const pending = requests.find((r) => r.status === "pending");
  const d = link.nextDate ? daysBetween(today, link.nextDate) : undefined;
  const lastStageDay = [...(record?.hearings ?? [])].reverse().find((h) => h.stage === link.stage)?.date;
  const seg = (s: Show, label: string) => ({ href: s === "all" ? `/lawyer/cases/${id}` : `/lawyer/cases/${id}?show=${s}`, label, active: show === s });

  return (
    <>
      <TopCrumb>{title}</TopCrumb>
      <TopActions>
        {!link.disposed && (
          <a href="#send-update" className={btn.forest}>
            <Send aria-hidden /> Send an update
          </a>
        )}
      </TopActions>

      <header className="enter mb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="label tnum text-forest">CNR {link.cnr}</p>
          <h1 className="display mt-2 text-[2.75rem] leading-none text-ink sm:text-[3.25rem]">{title}</h1>
          <p className="mt-3 text-[0.9375rem] text-ink2">
            {link.clientName}&apos;s {record?.caseType.label ? record.caseType.label.toLowerCase() : "case"} at {link.court || "court"}.
          </p>
        </div>
        <Tag tone={link.disposed ? "outline" : "marigold"} dot={!link.disposed}>
          {link.disposed ? "Decided" : (stage(link.stage) ?? "Not listed")}
        </Tag>
      </header>

      <dl className="mb-6 grid grid-cols-2 overflow-hidden rounded-2xl border border-rule bg-sheet lg:grid-cols-4">
        {[
          { k: "Next hearing", v: link.disposed ? "Decided" : link.nextDate ? long(link.nextDate) : "Not listed", s: d === undefined || link.disposed ? undefined : d === 0 ? "Today" : d === 1 ? "Tomorrow" : d < 0 ? `${-d} days ago` : `In ${d} days`, warn: d !== undefined && d <= 3 && !link.disposed },
          { k: "Stage", v: stage(link.stage) ?? "—", s: lastStageDay ? `Since ${day(lastStageDay)}` : undefined },
          { k: "Court", v: record?.court.courtNumber ? `Court ${record.court.courtNumber}` : (record?.court.district ?? "—"), s: record?.court.judge ? `Judge ${record.court.judge}` : record?.court.name },
          { k: "Client since", v: f(link.createdAt, { day: "numeric", month: "short", year: "numeric" }), s: langName ? `Speaks ${langName}` : undefined },
        ].map((x, i) => (
          <div key={x.k} className={cn("min-w-0 p-5", i % 2 === 1 && "border-l border-rule", i >= 2 && "border-t border-rule lg:border-t-0", i === 2 && "lg:border-l")}>
            <dt className="label text-ink2">{x.k}</dt>
            <dd className="mt-2 truncate text-[1.375rem] font-semibold">{x.v}</dd>
            {x.s && <dd className={cn("mt-1 truncate font-mono text-[0.625rem] tracking-[0.05em] uppercase", x.warn ? "text-verm" : "text-ink2")}>{x.s}</dd>}
          </div>
        ))}
      </dl>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <section aria-labelledby="timeline-h" className="min-w-0 rounded-2xl border border-rule bg-sheet">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rule px-5 py-3.5">
            <h2 id="timeline-h" className="flex items-center gap-2 text-[0.9375rem] font-semibold">
              <Clock className="size-4 text-ink2" aria-hidden /> Case timeline
            </h2>
            <Seg label="Show on the timeline" items={[seg("all", "All"), seg("updates", "Updates"), seg("reminders", "Reminders"), seg("notes", "Notes")]} />
          </div>
          {shown.length === 0 ? (
            <p className="px-5 py-8 text-sm text-ink2">Nothing here yet.</p>
          ) : (
            <ol className="px-5 py-2">
              {shown.map((it, i) => (
                <li key={i} className="enter grid grid-cols-[1rem_minmax(0,1fr)_auto] gap-x-4" style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }}>
                  <span className="relative flex justify-center" aria-hidden>
                    <span className={cn("absolute top-0 h-4 w-0.5 bg-rule", i === 0 && "hidden")} />
                    <span className={cn("relative z-10 mt-4 size-3 rounded-full", DOT[it.kind])} />
                    <span className={cn("absolute top-7 bottom-0 w-0.5 bg-rule", i === shown.length - 1 && "hidden")} />
                  </span>
                  <div className="min-w-0 py-3.5">
                    <p className={cn("tnum font-mono text-[0.625rem] tracking-[0.05em] uppercase", it.date > today ? "text-forest" : "text-ink2")}>{it.date === today ? `Today · ${day(it.date)}` : day(it.date)}</p>
                    <p className="mt-1 font-semibold">{it.title}</p>
                    {it.detail && <p className="mt-0.5 text-[0.875rem] [overflow-wrap:anywhere] text-ink2">{it.detail}</p>}
                    {it.sub && <p className="mt-0.5 text-[0.8125rem] text-ink2">{it.sub}</p>}
                  </div>
                  <span className="pt-3.5">
                    {it.pill && (
                      <Tag tone={it.pill.tone} dot={it.pill.dot}>
                        {it.pill.check && <Check className="size-3" aria-hidden />}
                        {it.pill.text}
                      </Tag>
                    )}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </section>

        <div className="space-y-4">
          {!link.disposed && (
            <section id="send-update" aria-labelledby="send-update-h" className="scroll-mt-24 rounded-2xl border border-rule bg-sheet p-5">
              <h2 id="send-update-h" className="label text-ink2">
                Send an update for approval
              </h2>
              <p className="mt-2 mb-4 text-[0.875rem] text-ink2">Your client says yes before anything changes on their case.</p>
              <ProposeForm linkId={link.id} today={today} current={link.stage} />
            </section>
          )}
          <section id="reminder" aria-labelledby="reminder-h" className="scroll-mt-24 rounded-2xl border border-rule bg-sheet p-5">
            <h2 id="reminder-h" className="label mb-3 text-ink2">
              Reminder or note
            </h2>
            {hearingSoon && sentForHearing && (
              <p role="status" className="mb-3 flex items-start gap-2 rounded-lg bg-forest-soft px-3 py-2 text-[0.8125rem] text-forest">
                <Check className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                <span>
                  <span className="font-semibold">Done:</span> reminder for the hearing on {long(link.nextDate!)} sent. It shows on their page {sentForHearing.sendOn === today ? "today" : `on ${long(sentForHearing.sendOn)}`}.
                </span>
              </p>
            )}
            <MessageForm linkId={link.id} today={today} nextDate={link.disposed ? undefined : link.nextDate} lang={link.lang} />
          </section>
          <section aria-labelledby="client-sees-h" className="rounded-2xl bg-ledger p-5">
            <h2 id="client-sees-h" className="label text-forest">
              What your client sees
            </h2>
            <div className="mt-3 flex gap-3 rounded-xl bg-sheet p-3.5">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-forest text-on-forest" aria-hidden>
                <Volume2 className="size-4" />
              </span>
              <div className="min-w-0">
                <p className="text-[0.875rem]">
                  {pending
                    ? `${lawyer.name} sent an update${pending.draft.nextDate ? `: your next date is ${long(pending.draft.nextDate)}` : pending.draft.stage ? `: the case is at ${stage(pending.draft.stage)}` : ""}. Is this right?`
                    : `${lawyer.name} follows your case. Updates they send wait for your yes.`}
                </p>
                <p className="mt-1.5 font-mono text-[0.625rem] tracking-[0.05em] text-ink2 uppercase">{pending ? "Accept · Decline" : `In ${langName ?? "their language"}, on their case page`}</p>
              </div>
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
