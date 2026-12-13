"use client";

// The case page's "Case file" tab, laid out as the Docket's DL04: on the left
// the next hearing, what it means, the story so far and the court's own
// words; on the right the case's route, the person's lawyer, reminders,
// where the facts come from, the papers and free legal help. On a phone the
// two columns stack, left first.

import { useId, useState } from "react";
import { Briefcase, CalendarPlus, ChevronDown, FileText, Hourglass, Landmark, Scale, ShieldCheck } from "lucide-react";
import type { CaseCard } from "@/services/case-card";
import type { Lang } from "@/core/domain/types";
import { LANGS } from "@/core/i18n/languages";
import { ui } from "@/core/i18n/ui";
import { CASE_PAGE, hearingIcs } from "@/core/i18n/case-page";
import { LAWYER_WORDS } from "@/core/i18n/lawyer-words";
import { DIARY } from "@/core/diary/words";
import { MORE } from "@/core/diary/words-more";
import { isOutcome } from "@/core/diary/overlay";
import { RULES } from "@/core/rules/topics";
import { CalendarLeaf } from "@/components/app/calendar-leaf";
import { Journey } from "@/components/app/journey";
import { CaseTimeline } from "@/components/app/case-timeline";
import { SourceStamp } from "@/components/app/source-stamp";
import type { LawyerView } from "@/components/app/lawyer-panel";
import { cn } from "@/lib/utils";

export type FileTabTarget = "hearings" | "update" | "lawyer" | "sources";

export function CaseFileTab({
  card,
  lang,
  summary,
  listen,
  remind,
  help,
  lawyers,
  onSetStage,
  onTab,
  about,
  advice,
}: {
  card: CaseCard;
  lang: Lang;
  /** What Tareekh would say about the case, in their language. */
  summary: string;
  listen: React.ReactNode;
  remind: React.ReactNode;
  help: React.ReactNode;
  lawyers: LawyerView["lawyers"] | undefined;
  onSetStage?: (stage: string) => void;
  onTab: (t: FileTabTarget) => void;
  /** What this case is about (and their own words), and what they can do now. */
  about?: React.ReactNode;
  advice?: React.ReactNode;
}) {
  const l = ui(lang);
  const c = CASE_PAGE[lang];
  const w = DIARY[lang];
  const m = MORE[lang];
  const lw = LAWYER_WORDS[lang];
  const bcp47 = LANGS[lang].bcp47;
  const step = card.journey.index + 1;
  const current = card.journey.steps[card.journey.index];
  // When the case first reached each step, from its hearings (oldest first).
  const reached = new Map<string, string>();
  for (const t of [...card.timeline].reverse()) if (!t.future && !t.moved && !reached.has(t.stage)) reached.set(t.stage, t.label);
  const dates = card.journey.steps.map((s, i) => (card.journey.done || i <= card.journey.index ? reached.get(s.stage) : undefined));

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[minmax(0,1fr)_21.75rem] lg:gap-7">
      <div className="min-w-0 space-y-5">
        {/* The next hearing, large: the date, the court, what Tareekh would say, and two ways to keep it. */}
        <section className="enter overflow-hidden rounded-2xl border bg-sheet" aria-label={l.nextDate}>
          {card.next ? (
            <CalendarLeaf date={card.next.date} bcp47={bcp47} weekday={card.next.weekday} relative={card.next.relative} daysAway={card.next.daysAway} label={l.nextDate} size="lg" />
          ) : card.disposed ? (
            <div className="m-1.5 flex items-center gap-3.5 rounded-xl bg-forest-soft px-5 py-5 text-forest">
              <span className="grid size-12 shrink-0 place-items-center rounded-full bg-forest text-on-forest">
                <Scale className="size-6" aria-hidden />
              </span>
              <div>
                <p className="display text-2xl">{l.disposedOn}</p>
                {card.disposed.label && <p className="tnum text-lg font-semibold text-ink">{card.disposed.label}</p>}
                {card.disposed.nature && <p className="text-sm text-muted-foreground">{isOutcome(card.disposed.nature) ? m.outcomes[card.disposed.nature] : card.disposed.nature}</p>}
              </div>
            </div>
          ) : null}
          <div className="px-5 pt-4 pb-5 sm:px-7">
            <p className="flex items-center gap-1.5 text-[0.95rem] text-ink2">
              <Landmark className="size-4 shrink-0" aria-hidden />
              <span className="min-w-0 [overflow-wrap:anywhere]">{card.court}</span>
            </p>
            {card.next && card.next.by !== "you" && card.next.purposeRaw && <p className="mt-1 text-sm text-muted-foreground">“{card.next.purposeRaw}”</p>}
            {card.conflict && <p className="tnum mt-1 text-sm text-muted-foreground">{m.courtShowsNote(card.conflict.court)}</p>}
            {card.next?.movedFrom && <p className="tnum mt-1 text-sm font-medium text-ink2">{m.movedFrom(card.next.movedFrom.label)}</p>}
            <p className="mt-4 text-[1.15rem] leading-relaxed text-ink sm:text-[1.25rem]">{summary}</p>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              {listen}
              {card.next && <AddToCalendar card={card} lang={lang} />}
            </div>
          </div>
        </section>

        {about}

        {/* What this means: the step, in plain words, and the questions people ask about it. */}
        {current && (
          <Panel title={c.whatMeans}>
            <p className="display text-[1.6rem] leading-tight text-ink">{card.journey.done ? l.disposedOn : c.atStage(current.name)}</p>
            {!card.journey.done && <p className="mt-2 text-[1rem] leading-relaxed text-ink/80">{current.means}</p>}
            {card.journey.typical && (
              <p className="mt-3 flex gap-2 rounded-xl bg-ledger/70 px-3 py-2.5 text-sm leading-snug text-ink/85">
                <Hourglass className="mt-0.5 size-4 shrink-0 text-forest" aria-hidden />
                {card.journey.typical}
              </p>
            )}
            {/* Hearing-day help, as a list to tick off: the room, the rough time, what to bring. */}
            {card.hearingDay && (
              <div className="mt-4 rounded-xl border border-rule px-4 py-3.5">
                <h4 className="label flex items-center gap-1.5">
                  <Briefcase className="size-4" aria-hidden /> {card.hearingDay.title}
                </h4>
                <ul className="mt-2.5 space-y-2">
                  {card.hearingDay.lines.map((line) => (
                    <li key={line} className="flex gap-2.5 text-[1rem] leading-snug text-ink">
                      <span className="mt-[0.3rem] size-3.5 shrink-0 rounded-[0.25rem] border-[1.5px] border-ink/60" aria-hidden />
                      {line}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {card.next && (
              <div className="mt-4">
                <Ask q={RULES[lang].missed_date.q} lines={[RULES[lang].missed_date.a]} />
              </div>
            )}
          </Panel>
        )}

        {advice}

        {/* The story so far: the newest hearings, the whole list one tab away. */}
        {card.timeline.length > 0 && (
          <Panel
            title={c.story}
            action={
              <button type="button" onClick={() => onTab("hearings")} className="press rounded-md px-1.5 py-1 text-sm font-medium text-forest hover:bg-forest-soft">
                {c.fullTimeline}
              </button>
            }
          >
            <CaseTimeline items={card.timeline} words={w} limit={5} moreLabel={l.hearings} />
          </Panel>
        )}

        {/* The court's own words, kept apart from Tareekh's. */}
        {card.latestOrder && (
          <section className="enter rounded-2xl border bg-ledger/60 p-5 sm:p-7">
            <h3 className="label">
              {l.latestOrder} <span className="tnum font-normal">({card.latestOrder.label})</span> · {l.courtWords}
            </h3>
            {card.latestOrder.plain && <p className="mt-2 text-[1rem] leading-relaxed text-ink">{card.latestOrder.plain}</p>}
            <p lang="en" className="mt-3 font-serif text-[1.2rem] leading-relaxed text-ink italic">
              “{card.latestOrder.text}”
            </p>
            <p className="mt-3 text-xs text-muted-foreground">{l.courtOrderNote}</p>
          </section>
        )}
      </div>

      {/* Long words in some languages wrap rather than push a small phone sideways. */}
      <aside className="min-w-0 space-y-5 [overflow-wrap:anywhere] lg:sticky lg:top-6">
        <Card>
          <Journey
            steps={card.journey.steps}
            index={card.journey.index}
            done={card.journey.done}
            detour={card.journey.detour}
            label={l.journey}
            stepOf={card.journey.done ? l.disposedOn : l.stepOf(step, card.journey.steps.length)}
            courtIndex={card.journey.courtIndex}
            byYou={card.journey.byYou}
            words={{ here: w.here, movedByYou: w.here, courtRecord: w.courtRecord, tapStep: w.tapStep }}
            onSetStage={onSetStage}
            setHereLabel={m.setHere}
            dates={dates}
            footer={
              <button type="button" onClick={() => onTab("update")} className="press mt-3 rounded-md px-1 py-1 text-sm font-medium text-forest underline-offset-4 hover:underline">
                {c.differentStep}
              </button>
            }
          />
        </Card>

        {/* Their own lawyer: who follows the case, or the way to let them. */}
        <Card>
          <h3 className="label">{lw.tab}</h3>
          {lawyers && lawyers.length > 0 ? (
            <ul className="mt-3 space-y-2.5">
              {lawyers.map((x) => (
                <li key={x.id} className="flex items-center gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-forest-soft text-sm font-semibold text-forest">{initials(x.name)}</span>
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-ink">{x.name}</span>
                    <span className="tnum block truncate text-xs text-muted-foreground">{x.enrolment}</span>
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
          {/* The newest update from their lawyer that they accepted: here, not only in Hearings. */}
          {(() => {
            const fromLawyer = card.diary.find((e) => e.by === "lawyer");
            if (!fromLawyer) return null;
            return (
              <div className="mt-3 rounded-xl bg-forest-soft px-3.5 py-3">
                <p className="text-xs font-semibold text-forest">{lw.messages}</p>
                <p className="tnum mt-0.5 text-sm font-medium text-ink">
                  {fromLawyer.label}
                  {fromLawyer.stageName && <> · {fromLawyer.stageName}</>}
                  {fromLawyer.nextLabel && <> · {w.nextDate}: {fromLawyer.nextLabel}</>}
                </p>
                {fromLawyer.note && <p className="mt-0.5 text-sm text-ink2 [overflow-wrap:anywhere]">“{fromLawyer.note}”</p>}
              </div>
            );
          })()}
          <p className="mt-3 text-sm leading-snug text-ink2">{lw.intro}</p>
          <button type="button" onClick={() => onTab("lawyer")} className="press mt-3 inline-flex h-9 items-center rounded-full border border-forest/30 bg-sheet px-4 text-sm font-medium text-forest hover:bg-forest-soft">
            {lw.share}
          </button>
        </Card>

        {remind}

        {/* Where the facts come from: the stamp, and the page that lists each one. */}
        <Card>
          <h3 className="label">{c.whereFrom}</h3>
          <SourceStamp kind={card.source.kind} observedAt={card.source.observedAt} bcp47={bcp47} outdated={card.outdated} labels={l} className="mt-3" />
          <button type="button" onClick={() => onTab("sources")} className="press mt-3 inline-flex items-center gap-1.5 rounded-md px-1 py-1 text-sm font-medium text-forest hover:underline">
            <ShieldCheck className="size-4" aria-hidden /> {l.whySays}
          </button>
        </Card>

        {card.papers.length > 0 && (
          <Card>
            <h3 className="label">{c.papers}</h3>
            <ul className="mt-2 divide-y divide-rule">
              {card.papers.map((p) => (
                <Paper key={`${p.date}-${p.kind}`} title={p.kind === "final" ? c.finalOrder(p.label) : c.orderOf(p.label)} text={p.text} />
              ))}
            </ul>
          </Card>
        )}

        {help}
      </aside>
    </div>
  );
}

function initials(name: string): string {
  const parts = name.replace(/^(adv\.?|advocate)\s+/i, "").split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? (parts.at(-1)?.[0] ?? "") : "")).toUpperCase();
}

function Panel({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="enter overflow-hidden rounded-2xl border bg-sheet">
      <div className="flex min-h-12 items-center justify-between gap-3 border-b border-rule px-5 sm:px-7">
        <h3 className="label">{title}</h3>
        {action}
      </div>
      <div className="px-5 py-5 sm:px-7">{children}</div>
    </section>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  return <section className="enter rounded-2xl border bg-sheet p-5">{children}</section>;
}

/** A question people ask, as a chip that opens its answer in place. */
function Ask({ q, lines }: { q: string; lines: string[] }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={id}
        className="press inline-flex min-h-10 items-center gap-1.5 rounded-full border bg-paper px-4 py-1.5 text-left text-sm font-medium text-ink hover:border-forest/40"
      >
        {q}
        <ChevronDown className={cn("size-4 shrink-0 text-muted-foreground transition-transform duration-220 ease-[var(--ease-out)]", open && "rotate-180")} aria-hidden />
      </button>
      <div id={id} className="expand" data-open={open} inert={!open}>
        <div>
          <ul className="mt-2 space-y-1.5 rounded-xl bg-ledger/60 px-4 py-3">
            {lines.map((line) => (
              <li key={line} className="text-[0.95rem] leading-relaxed text-ink">
                {line}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

function Paper({ title, text }: { title: string; text?: string }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <li className="py-1">
      <button
        type="button"
        onClick={() => text && setOpen((o) => !o)}
        aria-expanded={text ? open : undefined}
        aria-controls={text ? id : undefined}
        disabled={!text}
        className="press flex min-h-11 w-full items-center gap-2.5 rounded-lg px-1 text-left text-[0.95rem] text-ink enabled:hover:bg-ledger/60 disabled:cursor-default"
      >
        <FileText className="size-4 shrink-0 text-forest" aria-hidden />
        <span className="tnum min-w-0 flex-1">{title}</span>
        {text && <ChevronDown className={cn("size-4 shrink-0 text-muted-foreground transition-transform duration-220", open && "rotate-180")} aria-hidden />}
      </button>
      {text && (
        <div id={id} className="expand" data-open={open} inert={!open}>
          <div>
            <p lang="en" className="mx-1 mb-2 rounded-lg bg-ledger/60 px-3 py-2 font-serif text-[1rem] leading-relaxed text-ink italic">
              {text}
            </p>
          </div>
        </div>
      )}
    </li>
  );
}

/** Saves the next court date as a calendar file the phone or laptop opens. */
function AddToCalendar({ card, lang }: { card: CaseCard; lang: Lang }) {
  const c = CASE_PAGE[lang];
  if (!card.next) return null;
  const next = card.next;
  const save = () => {
    const ics = hearingIcs({ cnr: card.cnr, date: next.date, title: c.hearingFor(card.title), description: next.what, location: card.court });
    const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `tareekh-${next.date}.ics`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <button type="button" onClick={save} className="press inline-flex h-10 items-center gap-1.5 rounded-full border bg-sheet px-4 text-sm font-medium text-ink hover:border-forest/40">
      <CalendarPlus className="size-4" aria-hidden /> {c.addCalendar}
    </button>
  );
}
