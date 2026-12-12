"use client";

// The full case file, as a page of the diary. The hearing date leads, large
// and highlighted; then which case this is (its name in the serif, its CNR in
// the mono hand), what happens next and what happened last time, the route of
// the case, hearing-day help and the court's own words. Every section has the
// same shape: a small mono label, then plain text.

import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Bell, Briefcase, FolderOpen, CalendarClock, ChevronDown, FileText, History, Hourglass, Landmark, ListOrdered, PencilLine, Phone, Scale, Volume2 } from "lucide-react";
import { ORDER_PHRASES } from "@/core/orders/phrases";
import type { CaseCard } from "@/services/case-card";
import type { Lang } from "@/core/domain/types";
import { LANGS } from "@/core/i18n/languages";
import { ui } from "@/core/i18n/ui";
import { ASK } from "@/core/i18n/ask-words";
import { addDays, shortDate } from "@/core/speech/format";
import type { RecentCase } from "@/components/app/recent-cases";
import { CalendarLeaf } from "@/components/app/calendar-leaf";
import { Journey } from "@/components/app/journey";
import { CaseTimeline } from "@/components/app/case-timeline";
import { DIARY } from "@/core/diary/words";
import { MORE } from "@/core/diary/words-more";
import { isOutcome } from "@/core/diary/overlay";
import { SourceStamp } from "@/components/app/source-stamp";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function CaseFile({
  card,
  lang,
  onSay,
  compact = false,
  showOpenLink = true,
  showTimeline = true,
  onSetStage,
  others,
}: {
  card: CaseCard;
  lang: Lang;
  onSay?: (text: string) => void;
  compact?: boolean;
  showOpenLink?: boolean;
  /** The case page shows the full timeline in its own tab. */
  showTimeline?: boolean;
  /** The case page: a step on the progress can be picked as where the case is now. */
  onSetStage?: (stage: string) => void;
  /** The ask screen: the person's other saved cases, under this one. */
  others?: RecentCase[];
}) {
  const l = ui(lang);
  const bcp47 = LANGS[lang].bcp47;
  const [orderOpen, setOrderOpen] = useState(false);
  const step = card.journey.index + 1;
  const w = DIARY[lang];
  const m = MORE[lang];
  const own = card.cnr.startsWith("PAPER-");
  const a = ASK[lang];
  // A reminder goes two days before: name that day when there is time for it.
  const remindLabel = card.next && card.next.daysAway > 2 ? a.remindOn(shortDate(addDays(card.next.date, -2), lang)) : l.remind;

  return (
    <article lang={lang} className="overflow-hidden rounded-2xl border bg-sheet">
      {card.next ? (
        <CalendarLeaf date={card.next.date} bcp47={bcp47} weekday={card.next.weekday} relative={card.next.relative} daysAway={card.next.daysAway} label={l.nextDate} size={compact ? "md" : "lg"} />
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

      {/* Which case this is, and where the information came from */}
      <header className="mx-5 border-t border-rule pt-4 pb-1">
        <SourceStamp kind={card.source.kind} observedAt={card.source.observedAt} bcp47={bcp47} outdated={card.outdated} labels={l} />
        <h2 className="display mt-2.5 text-[1.85rem] leading-[1.08] text-ink [overflow-wrap:anywhere]">{card.title}</h2>
        <p className="mt-1.5 flex items-center gap-1.5 text-[0.95rem] text-ink2">
          <Landmark className="size-4 shrink-0" aria-hidden />
          <span className="truncate">{card.court}</span>
        </p>
        <p className="label tnum mt-1.5 [overflow-wrap:anywhere]">
          {card.caseType}
          {card.caseNumber ? ` ${card.caseNumber}` : ""}
          {!own && <span className="ml-2 whitespace-nowrap">CNR {card.displayCnr}</span>}
        </p>
      </header>

      <div className="grid gap-2 px-3 pt-3 pb-1">
        {card.next && (
          <Row icon={<CalendarClock aria-hidden />} label={l.nextTime}>
            <p className="text-[1.08rem] leading-snug font-medium text-ink">{card.next.what}</p>
            {card.next.by !== "you" && card.next.purposeRaw && <p className="mt-0.5 text-sm text-muted-foreground">“{card.next.purposeRaw}”</p>}
            {/* The court record shows another date: one plain line, to check. */}
            {card.conflict && <p className="tnum mt-1 text-sm text-muted-foreground">{m.courtShowsNote(card.conflict.court)}</p>}
            {card.next?.movedFrom && <p className="tnum mt-1 text-sm font-medium text-ink2">{m.movedFrom(card.next.movedFrom.label)}</p>}
          </Row>
        )}
        {card.last && (
          <Row
            icon={<History aria-hidden />}
            label={
              <>
                {l.lastHearing} <span className="tnum font-normal">({card.last.label})</span>
              </>
            }
          >
            <p className="text-[1rem] leading-snug text-ink">{card.last.what}</p>
          </Row>
        )}
      </div>

      <dl className="tnum flex flex-wrap gap-x-5 gap-y-1 px-5 pt-2 pb-4 text-sm">
        {card.stats.daysPending !== undefined && (
          <div className="flex gap-1.5">
            <dt className="label self-center">{l.pending}</dt>
            <dd className="font-semibold text-ink">{l.days(card.stats.daysPending)}</dd>
          </div>
        )}
        <div className="flex gap-1.5">
          <dt className="label self-center">{l.hearings}</dt>
          <dd className="font-semibold text-ink">{card.stats.hearings}</dd>
        </div>
      </dl>

      <Section>
        <Journey
          steps={card.journey.steps}
          index={card.journey.index}
          done={card.journey.done}
          detour={card.journey.detour}
          label={l.journey}
          stepOf={card.journey.done ? l.disposedOn : l.stepOf(step, card.journey.steps.length)}
          courtIndex={card.journey.courtIndex}
          words={{ here: w.here, movedByYou: w.here, courtRecord: w.courtRecord, tapStep: w.tapStep }}
          onSetStage={onSetStage}
          setHereLabel={m.setHere}
        />
        {card.journey.typical && !compact && (
          <p className="mt-4 flex gap-2 rounded-xl bg-ledger/70 px-3 py-2.5 text-sm leading-snug text-ink/85">
            <Hourglass className="mt-0.5 size-4 shrink-0 text-forest" aria-hidden />
            {card.journey.typical}
          </p>
        )}
      </Section>

      {card.timeline.length > 0 && !compact && showTimeline && (
        <Section>
          <h3 className="label mb-3 flex items-center gap-1.5">
            <ListOrdered className="size-4" aria-hidden /> {w.timeline} <span className="tnum font-normal">({card.timeline.length})</span>
          </h3>
          <CaseTimeline items={card.timeline} words={w} limit={4} moreLabel={l.hearings} />
        </Section>
      )}

      {card.hearingDay && !compact && (
        <Section>
          <h3 className="label flex items-center gap-1.5">
            <Briefcase className="size-4" aria-hidden /> {card.hearingDay.title}
          </h3>
          <ul className="mt-2.5 space-y-2">
            {card.hearingDay.lines.map((line) => (
              <li key={line} className="flex gap-2.5 text-[1rem] leading-snug text-ink">
                <span className="mt-[0.3rem] size-3.5 shrink-0 rounded-[0.25rem] border-[1.5px] border-ink/60" aria-hidden />
                {line}
              </li>
            ))}
          </ul>
          {onSay && (
            <SayButton onClick={() => onSay(card.hearingDay!.ask)}>{card.hearingDay.title}</SayButton>
          )}
        </Section>
      )}

      {card.latestOrder && (
        <Section>
          <h3 className="label flex items-center gap-1.5">
            <FileText className="size-4" aria-hidden />
            {l.latestOrder} <span className="tnum font-normal">({card.latestOrder.label})</span>
          </h3>
          {card.latestOrder.plain && <p className="mt-1.5 text-[1rem] leading-relaxed text-ink">{card.latestOrder.plain}</p>}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {onSay && <SayButton onClick={() => onSay(ORDER_PHRASES[lang].say)} className="mt-0">{ORDER_PHRASES[lang].label}</SayButton>}
            <button
              type="button"
              onClick={() => setOrderOpen((o) => !o)}
              aria-expanded={orderOpen}
              className="press inline-flex h-10 items-center gap-1 rounded-lg px-3 text-sm font-medium text-ink2 hover:bg-ledger hover:text-ink"
            >
              {l.courtWords}
              <ChevronDown className={cn("size-4 transition-transform duration-220 ease-[var(--ease-out)]", orderOpen && "rotate-180")} aria-hidden />
            </button>
          </div>
          <div className="expand" data-open={orderOpen} inert={!orderOpen}>
            <div>
              <div className="mt-3 rounded-xl bg-ledger px-4 py-3">
                <p lang="en" className="font-serif text-[1.125rem] leading-relaxed text-ink italic">
                  {card.latestOrder.text}
                </p>
                <p className="mt-2 text-xs text-muted-foreground">{l.courtOrderNote}</p>
              </div>
            </div>
          </div>
        </Section>
      )}

      {others && others.length > 0 && (
        <Section>
          <h3 className="label mb-2 flex items-center gap-1.5">
            <FolderOpen className="size-4" aria-hidden /> {a.otherCases}
          </h3>
          <ul className="divide-y divide-rule">
            {others.slice(0, 4).map((c) => (
              <li key={c.cnr}>
                <Link href={`/case/${c.cnr}?lang=${lang}`} className="press -mx-2 flex items-center justify-between gap-3 rounded-lg px-2 py-2.5 hover:bg-paper">
                  <span className="min-w-0">
                    <span lang={c.lang} className="block truncate text-[0.95rem] font-medium text-ink">
                      {c.title}
                    </span>
                    <span className="block truncate text-xs text-ink2">{c.court}</span>
                  </span>
                  <span className="tnum shrink-0 text-sm text-ink2">{c.nextDate ? shortDate(c.nextDate, lang) : a.decided}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {(onSay || showOpenLink) && (
        <footer className="flex flex-wrap gap-2 border-t px-4 pt-4 pb-4">
          {onSay && card.next && (
            <Button onClick={() => onSay(l.remind)} className="h-11 rounded-lg bg-forest px-5 text-on-forest hover:bg-forest/90">
              <Bell aria-hidden /> {remindLabel}
            </Button>
          )}
          {onSay && (
            <Button variant="secondary" onClick={() => onSay(l.legalHelp)} className="h-11 rounded-lg bg-forest-soft px-5 text-forest hover:bg-forest/15">
              <Phone aria-hidden /> {l.legalHelp}
            </Button>
          )}
          {showOpenLink && (
            <Button asChild variant="ghost" className="h-11 rounded-lg px-4 text-stamp">
              <Link href={`/case/${card.cnr}?lang=${lang}`}>
                {l.openCase} <ArrowUpRight aria-hidden />
              </Link>
            </Button>
          )}
          {showOpenLink && !card.disposed && (
            <Button asChild variant="ghost" className="h-11 rounded-lg px-4 text-stamp">
              <Link href={`/case/${card.cnr}?lang=${lang}&tab=update`}>
                <PencilLine aria-hidden /> {w.title}
              </Link>
            </Button>
          )}
          {onSay && card.next && <p className="basis-full text-xs leading-snug text-muted-foreground">{l.remindHint}</p>}
        </footer>
      )}
    </article>
  );
}

function Row({ icon, label, children }: { icon: React.ReactNode; label: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex gap-3 rounded-xl bg-paper px-3.5 py-3">
      <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full bg-sheet text-forest [&_svg]:size-4">{icon}</span>
      <div className="min-w-0">
        <h3 className="label">{label}</h3>
        <div className="mt-0.5">{children}</div>
      </div>
    </div>
  );
}

function Section({ children }: { children: React.ReactNode }) {
  return <div className="border-t border-rule px-5 py-5">{children}</div>;
}

function SayButton({ onClick, children, className }: { onClick: () => void; children: React.ReactNode; className?: string }) {
  return (
    <button type="button" onClick={onClick} className={cn("press mt-3 inline-flex h-10 items-center gap-1.5 rounded-lg border bg-sheet px-4 text-sm font-medium text-ink hover:border-forest/40", className)}>
      <Volume2 className="size-4" aria-hidden /> {children}
    </button>
  );
}
