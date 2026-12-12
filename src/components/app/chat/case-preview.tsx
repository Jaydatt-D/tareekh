"use client";

// The case, as part of the reply it came with: a sheet with the date tile,
// the case's name in the serif and where it is heard. "Open full case" shows
// everything else. The next date's "in 2 days" is stamped in vermillion.

import { Bell, Landmark, PanelRightOpen } from "lucide-react";
import type { CaseCard } from "@/services/case-card";
import type { Lang } from "@/core/domain/types";
import { LANGS } from "@/core/i18n/languages";
import { ui } from "@/core/i18n/ui";
import { DateTile } from "@/components/app/date-tile";
import { Button } from "@/components/ui/button";

export function CasePreview({ card, lang, onOpen, onRemind }: { card: CaseCard; lang: Lang; onOpen: () => void; onRemind?: () => void }) {
  const l = ui(lang);
  const bcp47 = LANGS[lang].bcp47;
  const soon = card.next ? card.next.daysAway >= 0 && card.next.daysAway <= 1 : false;
  return (
    <article lang={lang} aria-label={card.title} className="mt-6 rounded-2xl border bg-sheet p-4 sm:p-5">
      <div className="flex gap-4">
        <DateTile date={card.next?.date} bcp47={bcp47} soon={soon} disposed={Boolean(card.disposed)} />
        <div className="min-w-0 flex-1">
          <p className="label flex flex-wrap items-center gap-x-1.5 gap-y-1">
            {card.next ? (
              <>
                <span>
                  {l.nextDate} · {card.next.weekday}
                </span>
                <span className="stamp-mark stamp-land ml-1 normal-case">{card.next.relative}</span>
              </>
            ) : card.disposed ? (
              <>
                {l.disposedOn}
                {card.disposed.label ? ` · ${card.disposed.label}` : ""}
              </>
            ) : null}
          </p>
          <h3 className="display mt-1.5 truncate text-[1.6rem] leading-tight text-ink">{card.title}</h3>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-ink2">
            <Landmark className="size-3.5 shrink-0" aria-hidden />
            <span className="truncate">{card.court}</span>
          </p>
        </div>
      </div>
      {card.next && (
        <p className="mt-4 rounded-xl bg-paper px-4 py-3 text-base text-ink">
          <span className="label mb-0.5 block">{l.nextTime}</span>
          {card.next.what}
        </p>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        <Button onClick={onOpen} className="press h-11 rounded-xl bg-forest px-5 text-base text-on-forest hover:bg-forest/90">
          <PanelRightOpen aria-hidden /> {l.openCase}
        </Button>
        {card.next && onRemind && (
          <Button variant="outline" onClick={onRemind} className="press h-11 rounded-xl bg-sheet px-5 text-base">
            <Bell aria-hidden /> {l.remind}
          </Button>
        )}
      </div>
    </article>
  );
}
