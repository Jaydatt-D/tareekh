"use client";

// The case file: what the spoken answer said, laid out to be seen. Court and
// parties at the top, the calendar leaf, last time / next time, the journey,
// and the court's own words on a khaki docket strip below the plain version.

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
    <article className="overflow-hidden rounded-xl border bg-card">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b px-5 pt-4 pb-3">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <Landmark className="size-4 shrink-0" aria-hidden />
            <span className="truncate">{card.court}</span>
          </p>
          <h2 className="mt-1 text-xl leading-snug font-semibold text-balance sm:text-2xl">{card.title}</h2>
          <p className="tnum mt-0.5 text-sm text-muted-foreground">
            {card.caseType}
            {card.caseNumber ? `, ${card.caseNumber}` : ""} <span className="whitespace-nowrap">· CNR {card.displayCnr}</span>
          </p>
        </div>
        <SourceStamp kind={card.source.kind} observedAt={card.source.observedAt} bcp47={bcp47} outdated={card.outdated} labels={l} />
      </header>

      <div className={cn("ruled grid gap-5 px-5 py-5", !compact && "sm:grid-cols-[auto_1fr]")}>
        {card.next ? (
          <CalendarLeaf date={card.next.date} bcp47={bcp47} weekday={card.next.weekday} relative={card.next.relative} daysAway={card.next.daysAway} size={compact ? "md" : "lg"} />
        ) : card.disposed ? (
          <div className="w-[9.5rem] rounded-lg bg-seal-soft p-4 text-seal">
            <Scale className="size-6" aria-hidden />
            <p className="mt-2 font-semibold">{l.disposedOn}</p>
            {card.disposed.label && <p className="tnum text-lg font-semibold">{card.disposed.label}</p>}
            {card.disposed.nature && <p className="mt-1 text-sm">{card.disposed.nature}</p>}
          </div>
        ) : null}

        <div className="flex min-w-0 flex-col justify-center gap-4">
          {card.next && (
            <div>
              <h3 className="text-sm font-semibold text-muted-foreground">{l.nextTime}</h3>
              <p className="text-lg leading-snug font-medium text-ink">{card.next.what}</p>
              <p className="mt-0.5 text-sm text-muted-foreground">
                “{card.next.purposeRaw}”
              </p>
            </div>
          )}
          {card.last && (
            <div>
              <h3 className="text-sm font-semibold text-muted-foreground">
                {l.lastHearing} <span className="tnum font-normal">({card.last.label})</span>
              </h3>
              <p className="text-base leading-snug text-ink">{card.last.what}</p>
            </div>
          )}
          <dl className="tnum flex flex-wrap gap-x-6 gap-y-1 text-sm text-muted-foreground">
            {card.stats.daysPending !== undefined && (
              <div className="flex gap-1.5">
                <dt>{l.pending}</dt>
                <dd className="font-semibold text-ink">{l.days(card.stats.daysPending)}</dd>
              </div>
            )}
            <div className="flex gap-1.5">
              <dt>{l.hearings}</dt>
              <dd className="font-semibold text-ink">{card.stats.hearings}</dd>
            </div>
          </dl>
        </div>
      </div>

      <div className="border-t px-5 py-4">
        <Journey
          steps={card.journey.steps}
          index={card.journey.index}
          done={card.journey.done}
          detour={card.journey.detour}
          label={l.journey}
          stepOf={card.journey.done ? l.disposedOn : l.stepOf(step, card.journey.steps.length)}
        />
        {card.journey.typical && !compact && (
          <p lang={lang} className="mt-3 flex gap-2 rounded-lg bg-paper px-3 py-2 text-sm leading-snug text-ink/80">
            <Hourglass className="mt-0.5 size-4 shrink-0 text-stamp" aria-hidden />
            {card.journey.typical}
          </p>
        )}
      </div>

      {card.hearingDay && !compact && (
        <div className="border-t px-5 py-4" lang={lang}>
          <h3 className="flex items-center gap-1.5 text-sm font-semibold text-muted-foreground">
            <Briefcase className="size-4" aria-hidden /> {card.hearingDay.title}
          </h3>
          <ul className="mt-2 space-y-1.5">
            {card.hearingDay.lines.map((line) => (
              <li key={line} className="flex gap-2 text-[0.98rem] leading-snug text-ink">
                <span className="mt-2 size-1.5 shrink-0 rounded-full bg-stamp/60" aria-hidden />
                {line}
              </li>
            ))}
          </ul>
          {onSay && (
            <button type="button" onClick={() => onSay(card.hearingDay!.ask)} className="mt-3 inline-flex h-11 items-center gap-1.5 rounded-full border bg-white px-3.5 text-sm font-semibold text-stamp hover:border-stamp/50">
              <Volume2 className="size-4" aria-hidden /> {card.hearingDay.title}
            </button>
          )}
        </div>
      )}

      {card.latestOrder && (
        <div className="border-t px-5 py-3">
          <button
            type="button"
            onClick={() => setOrderOpen((o) => !o)}
            className="flex w-full min-h-11 items-center justify-between gap-2 py-1 text-left text-sm font-semibold text-muted-foreground hover:text-ink"
            aria-expanded={orderOpen}
          >
            <span className="flex items-center gap-1.5">
              <FileText className="size-4" aria-hidden />
              {l.latestOrder} <span className="tnum font-normal">({card.latestOrder.label})</span>
            </span>
            <ChevronDown className={cn("size-4 transition-transform", orderOpen && "rotate-180")} aria-hidden />
          </button>
          {card.latestOrder.plain && (
            <p lang={lang} className="mt-1.5 text-[0.98rem] leading-relaxed text-ink">
              {card.latestOrder.plain}
            </p>
          )}
          {onSay && (
            <button
              type="button"
              onClick={() => onSay(ORDER_PHRASES[lang].say)}
              className="mt-2 inline-flex h-11 items-center gap-1.5 rounded-full border border-docket bg-docket-soft px-3.5 text-sm font-semibold text-ink hover:border-ink/40"
            >
              <Volume2 className="size-4" aria-hidden /> {ORDER_PHRASES[lang].label}
            </button>
          )}
          {orderOpen && (
            <div className="docket mt-2 rounded-r-md px-4 py-3">
              <p lang="en" className="text-[0.95rem] leading-relaxed text-ink/90">
                {card.latestOrder.text}
              </p>
              <p className="mt-2 text-xs text-muted-foreground">{l.courtOrderNote}</p>
            </div>
          )}
        </div>
      )}

      {onSay && (
        <footer className="flex flex-wrap gap-2 border-t bg-paper/60 px-5 py-3">
          {card.next && (
            <button type="button" onClick={() => onSay(l.remind)} className="inline-flex h-11 items-center gap-2 rounded-full bg-stamp px-4 text-sm font-semibold text-white hover:bg-stamp/90">
              <Bell className="size-4" aria-hidden /> {l.remind}
            </button>
          )}
          <button type="button" onClick={() => onSay(l.legalHelp)} className="inline-flex h-11 items-center gap-2 rounded-full border border-seal/40 bg-white px-4 text-sm font-semibold text-seal hover:bg-seal-soft">
            <Phone className="size-4" aria-hidden /> {l.legalHelp}
          </button>
          {showOpenLink && (
            <Link href={`/case/${card.cnr}?lang=${lang}`} className="inline-flex h-11 items-center rounded-full px-3 text-sm font-medium text-stamp hover:underline">
              {l.openCase}
            </Link>
          )}
        </footer>
      )}
    </article>
  );
}
