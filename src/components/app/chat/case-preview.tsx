"use client";

// The case, as part of the reply it came with: a hairline, then the date
// tile, who the case is between and where. "Open full case" shows everything
// else. The next date's "in 2 days" is the one marigold mark.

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
    <article lang={lang} aria-label={card.title} className="mt-5 border-t pt-5">
      <div className="flex gap-4">
        <DateTile date={card.next?.date} bcp47={bcp47} soon={soon} disposed={Boolean(card.disposed)} />
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm text-muted-foreground">
            {card.next ? (
              <>
                <span>
                  {l.nextDate} · {card.next.weekday}
                </span>
                <span className="inline-flex items-center rounded-md bg-signal px-2 py-0.5 text-xs font-semibold text-signal-ink">{card.next.relative}</span>
              </>
            ) : card.disposed ? (
              <>
                {l.disposedOn}
                {card.disposed.label ? ` · ${card.disposed.label}` : ""}
              </>
            ) : null}
          </p>
          <h3 className="mt-1 truncate text-lg leading-snug font-semibold text-ink">{card.title}</h3>
          <p className="mt-0.5 flex items-center gap-1.5 text-sm text-muted-foreground">
            <Landmark className="size-3.5 shrink-0" aria-hidden />
            <span className="truncate">{card.court}</span>
          </p>
        </div>
      </div>
      {card.next && (
        <p className="mt-4 rounded-xl bg-background px-4 py-3 text-base text-ink">
          <span className="text-muted-foreground">{l.nextTime}: </span>
          {card.next.what}
        </p>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        <Button onClick={onOpen} className="press h-11 rounded-xl px-5 text-base">
          <PanelRightOpen aria-hidden /> {l.openCase}
        </Button>
        {card.next && onRemind && (
          <Button variant="outline" onClick={onRemind} className="press h-11 rounded-xl px-5 text-base">
            <Bell aria-hidden /> {l.remind}
          </Button>
        )}
      </div>
    </article>
  );
}
