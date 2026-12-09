"use client";

// The case card. The hearing date leads as a station board (the one bold
// thing on screen); below it the case, what happens next and last time, the
// route of the case with its current stop, hearing-day help and the court's
// own words.

import { useState } from "react";
import Link from "next/link";
import { Bell, Briefcase, ChevronDown, FileText, Hourglass, Landmark, Phone, Scale, Volume2 } from "lucide-react";
import { ORDER_PHRASES } from "@/core/orders/phrases";
import type { CaseCard } from "@/services/case-card";
import type { Lang } from "@/core/domain/types";
import { LANGS } from "@/core/i18n/languages";
import { ui } from "@/core/i18n/ui";
import { CalendarLeaf } from "@/components/app/calendar-leaf";
import { Journey } from "@/components/app/journey";
import { SourceStamp } from "@/components/app/source-stamp";
import { cn } from "@/lib/utils";

export function CaseFile({
  card,
  lang,
  onSay,
  compact = false,
  showOpenLink = true,
}: {
  card: CaseCard;
  lang: Lang;
  onSay?: (text: string) => void;
  compact?: boolean;
  showOpenLink?: boolean;
}) {
  const l = ui(lang);
  const bcp47 = LANGS[lang].bcp47;
  const [orderOpen, setOrderOpen] = useState(false);
  const step = card.journey.index + 1;

  return (
    <article lang={lang} className="overflow-hidden rounded-[1.75rem] bg-card p-1.5 shadow-[0_1px_2px_rgba(13,27,62,0.06),0_18px_40px_-26px_rgba(13,27,62,0.45)]">
      {card.next ? (
        <CalendarLeaf date={card.next.date} bcp47={bcp47} weekday={card.next.weekday} relative={card.next.relative} daysAway={card.next.daysAway} label={l.nextDate} size={compact ? "md" : "lg"} />
      ) : card.disposed ? (
        <div className="flex items-center gap-3.5 rounded-[1.4rem] bg-seal-soft px-5 py-5 text-seal">
          <span className="grid size-12 shrink-0 place-items-center rounded-full bg-seal text-white">
            <Scale className="size-6" aria-hidden />
          </span>
          <div>
            <p className="display text-2xl">{l.disposedOn}</p>
            {card.disposed.label && <p className="tnum text-lg font-semibold text-ink">{card.disposed.label}</p>}
            {card.disposed.nature && <p className="text-sm text-muted-foreground">{card.disposed.nature}</p>}
          </div>
        </div>
      ) : null}

      {/* Which case this is, and where the information came from */}
      <header className="flex items-start justify-between gap-3 px-3.5 pt-4 pb-1 sm:px-4">
        <div className="min-w-0">
          <h2 className="display text-[1.4rem] text-ink sm:text-[1.55rem]">{card.title}</h2>
          <p className="mt-1 flex items-center gap-1.5 text-[0.95rem] text-muted-foreground">
            <Landmark className="size-4 shrink-0" aria-hidden />
            <span className="truncate">{card.court}</span>
          </p>
          <p className="tnum mt-0.5 text-sm text-muted-foreground">
            {card.caseType}
            {card.caseNumber ? ` ${card.caseNumber}` : ""}
            <span className="ml-2 whitespace-nowrap">CNR {card.displayCnr}</span>
          </p>
        </div>
        <SourceStamp kind={card.source.kind} observedAt={card.source.observedAt} bcp47={bcp47} outdated={card.outdated} labels={l} className="mt-1 shrink-0" />
      </header>

      <div>
        <div className="grid gap-5 px-3.5 py-4 sm:px-4">
          {card.next && (
            <div>
              <h3 className="label text-sm text-muted-foreground">{l.nextTime}</h3>
              <p className="display mt-0.5 text-xl text-ink">{card.next.what}</p>
              <p className="mt-1 text-sm text-muted-foreground">“{card.next.purposeRaw}”</p>
            </div>
          )}
          {card.last && (
            <div>
              <h3 className="label text-sm text-muted-foreground">
                {l.lastHearing} <span className="tnum font-normal">({card.last.label})</span>
              </h3>
              <p className="mt-0.5 text-[1.05rem] leading-snug text-ink">{card.last.what}</p>
            </div>
          )}
          <dl className="tnum grid grid-cols-2 gap-2">
            {card.stats.daysPending !== undefined && (
              <div className="rounded-xl bg-paper px-3 py-2.5">
                <dt className="label text-xs text-muted-foreground">{l.pending}</dt>
                <dd className="display text-lg text-ink">{l.days(card.stats.daysPending)}</dd>
              </div>
            )}
            <div className="rounded-xl bg-paper px-3 py-2.5">
              <dt className="label text-xs text-muted-foreground">{l.hearings}</dt>
              <dd className="display text-lg text-ink">{card.stats.hearings}</dd>
            </div>
          </dl>
        </div>

        <div className="border-t px-3.5 py-5 sm:px-4">
          <Journey
            steps={card.journey.steps}
            index={card.journey.index}
            done={card.journey.done}
            detour={card.journey.detour}
            label={l.journey}
            stepOf={card.journey.done ? l.disposedOn : l.stepOf(step, card.journey.steps.length)}
          />
          {card.journey.typical && !compact && (
            <p className="mt-3 flex gap-2 text-sm leading-snug text-ink/80">
              <Hourglass className="mt-0.5 size-4 shrink-0 text-stamp" aria-hidden />
              {card.journey.typical}
            </p>
          )}
        </div>

        {card.hearingDay && !compact && (
          <div className="border-t px-3.5 py-5 sm:px-4">
            <h3 className="label flex items-center gap-1.5 text-sm text-muted-foreground">
              <Briefcase className="size-4" aria-hidden /> {card.hearingDay.title}
            </h3>
            <ul className="mt-2.5 space-y-2">
              {card.hearingDay.lines.map((line) => (
                <li key={line} className="flex gap-2.5 text-[1rem] leading-snug text-ink">
                  <span className="mt-2 size-1.5 shrink-0 rounded-full bg-route" aria-hidden />
                  {line}
                </li>
              ))}
            </ul>
            {onSay && (
              <button type="button" onClick={() => onSay(card.hearingDay!.ask)} className="press mt-3 inline-flex h-11 items-center gap-1.5 rounded-full border bg-card px-4 text-sm font-semibold text-stamp hover:border-stamp/50">
                <Volume2 className="size-4" aria-hidden /> {card.hearingDay.title}
              </button>
            )}
          </div>
        )}

        {card.latestOrder && (
          <div className="border-t px-3.5 py-4 sm:px-4">
            <button
              type="button"
              onClick={() => setOrderOpen((o) => !o)}
              className="flex min-h-11 w-full items-center justify-between gap-2 text-left"
              aria-expanded={orderOpen}
            >
              <span className="label flex items-center gap-1.5 text-sm text-muted-foreground">
                <FileText className="size-4" aria-hidden />
                {l.latestOrder} <span className="tnum font-normal">({card.latestOrder.label})</span>
              </span>
              <ChevronDown className={cn("size-5 text-muted-foreground transition-transform duration-200", orderOpen && "rotate-180")} aria-hidden />
            </button>
            {card.latestOrder.plain && <p className="mt-1 text-[1rem] leading-relaxed text-ink">{card.latestOrder.plain}</p>}
            {onSay && (
              <button
                type="button"
                onClick={() => onSay(ORDER_PHRASES[lang].say)}
                className="press mt-3 inline-flex h-11 items-center gap-1.5 rounded-full border bg-card px-4 text-sm font-semibold text-stamp hover:border-stamp/50"
              >
                <Volume2 className="size-4" aria-hidden /> {ORDER_PHRASES[lang].label}
              </button>
            )}
            {orderOpen && (
              <div className="enter mt-3 rounded-xl bg-paper px-4 py-3">
                <p lang="en" className="text-[0.95rem] leading-relaxed text-ink/90">
                  {card.latestOrder.text}
                </p>
                <p className="mt-2 text-xs text-muted-foreground">{l.courtOrderNote}</p>
              </div>
            )}
          </div>
        )}

        {onSay && (
          <footer className="flex flex-wrap gap-2 border-t px-3.5 py-4 sm:px-4">
            {card.next && (
              <button type="button" onClick={() => onSay(l.remind)} className="press inline-flex h-12 items-center gap-2 rounded-full bg-ink px-5 font-semibold text-white hover:bg-ink/90">
                <Bell className="size-4" aria-hidden /> {l.remind}
              </button>
            )}
            <button type="button" onClick={() => onSay(l.legalHelp)} className="press inline-flex h-12 items-center gap-2 rounded-full bg-seal-soft px-5 font-semibold text-seal hover:bg-seal/15">
              <Phone className="size-4" aria-hidden /> {l.legalHelp}
            </button>
            {showOpenLink && (
              <Link href={`/case/${card.cnr}?lang=${lang}`} className="press inline-flex h-12 items-center rounded-full px-3 font-medium text-stamp underline-offset-4 hover:underline">
                {l.openCase}
              </Link>
            )}
          </footer>
        )}
      </div>
    </article>
  );
}
