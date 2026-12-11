"use client";

// The case, as a compact card inside the conversation: the date tile, who
// the case is between and where. "Open full case" shows everything else.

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
    <article lang={lang} aria-label={card.title} className="enter mt-4 rounded-3xl border bg-card p-4 shadow-soft">
      <div className="flex gap-4">
        <DateTile date={card.next?.date} bcp47={bcp47} soon={soon} disposed={Boolean(card.disposed)} />
        <div className="min-w-0 flex-1">
          <p className="text-sm text-muted-foreground">
            {card.next ? (
              <>
                {l.nextDate} · {card.next.weekday} · <span className={soon ? "font-semibold text-tareekh" : "font-medium text-stamp"}>{card.next.relative}</span>
              </>
            ) : card.disposed ? (
              <>
                {l.disposedOn}
                {card.disposed.label ? ` · ${card.disposed.label}` : ""}
              </>
            ) : null}
          </p>
          <h3 className="mt-0.5 truncate text-[1.1rem] font-semibold text-ink">{card.title}</h3>
          <p className="mt-0.5 flex items-center gap-1.5 text-sm text-muted-foreground">
            <Landmark className="size-3.5 shrink-0" aria-hidden />
            <span className="truncate">{card.court}</span>
          </p>
        </div>
      </div>
      {card.next && <p className="mt-3 rounded-2xl bg-paper px-3.5 py-2.5 text-[0.95rem] text-ink"><span className="text-muted-foreground">{l.nextTime}: </span>{card.next.what}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button onClick={onOpen} className="h-11 rounded-full px-5">
          <PanelRightOpen aria-hidden /> {l.openCase}
        </Button>
        {card.next && onRemind && (
          <Button variant="outline" onClick={onRemind} className="h-11 rounded-full px-5">
            <Bell aria-hidden /> {l.remind}
          </Button>
        )}
      </div>
    </article>
  );
}
