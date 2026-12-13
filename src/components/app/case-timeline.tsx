"use client";

// Every date in the case, newest first: the court record's hearings and the
// person's own updates, in one list. Between dates, how long they waited.
// Tap a date to read what that stage means and the court's own words.

import { useState } from "react";
import { ChevronDown, Trash2 } from "lucide-react";
import type { CaseCard } from "@/services/case-card";
import type { DiaryWords } from "@/core/diary/words";
import { cn } from "@/lib/utils";

type Item = CaseCard["timeline"][number];

export function CaseTimeline({
  items,
  words,
  limit,
  onRemove,
  moreLabel,
}: {
  items: Item[];
  words: Pick<DiaryWords, "all" | "courtRecord" | "yours" | "youTold" | "later" | "remove">;
  /** Show this many until "more" is tapped. */
  limit?: number;
  /** Remove one of the person's own entries. */
  onRemove?: (entryId: number) => void;
  moreLabel?: string;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const [all, setAll] = useState(!limit);
  const shown = items;
  const visible = all || !limit ? shown : shown.slice(0, limit);

  return (
    <div>
      <ol className="relative">
        {visible.map((h, i) => {
          const key = `${h.date}-${h.moved ? "moved" : (h.by ?? "court")}-${h.entryId ?? i}`;
          const isOpen = open === key;
          const yours = h.by === "you";
          return (
            <li key={key} className="arrive relative pb-1">
              {i < visible.length - 1 && <span aria-hidden className="absolute top-4 bottom-0 left-[0.3125rem] w-px bg-border" />}
              <button type="button" onClick={() => setOpen(isOpen ? null : key)} aria-expanded={isOpen} className="press -mx-1.5 grid w-[calc(100%+0.75rem)] grid-cols-[0.625rem_5.5rem_minmax(0,1fr)_1rem] items-start gap-3 rounded-lg px-1.5 py-1.5 text-left hover:bg-ink/5">
                <span
                  aria-hidden
                  className={cn(
                    "relative mt-1.5 size-2.5 rounded-full ring-4 ring-card",
                    h.moved ? "border-2 border-route-todo bg-card" : h.future ? "bg-stamp" : "bg-route-todo",
                  )}
                />
                <span className={cn("tnum text-sm font-semibold", h.moved ? "text-ink2 line-through decoration-ink2/50" : h.future ? "text-stamp" : "text-ink")}>{h.label}</span>
                <span className="min-w-0 [overflow-wrap:anywhere]">
                  <span className="font-medium">{h.stageName}</span>
                  {h.from && <span className="ml-2 rounded-full bg-forest/10 px-2 py-0.5 text-xs font-medium text-forest">{h.from}</span>}
                  {h.gapDays !== undefined && h.gapDays > 0 && <span className="tnum block text-xs text-muted-foreground">{words.later(h.gapDays)}</span>}
                </span>
                <ChevronDown className={cn("mt-1 size-4 text-muted-foreground transition-transform duration-220", isOpen && "rotate-180")} aria-hidden />
              </button>
              <div className="expand" data-open={isOpen} inert={!isOpen}>
                <div>
                  <div className="mb-2 ml-[calc(0.625rem+0.75rem)] space-y-1.5 rounded-xl bg-paper px-3.5 py-3 text-[0.95rem] leading-relaxed">
                    <p className="text-ink/85">{h.means}</p>
                    {h.purposeRaw && !yours && (
                      <p lang="en" className="text-sm text-muted-foreground">
                        “{h.purposeRaw}”
                      </p>
                    )}
                    {h.business && <p className="text-sm text-muted-foreground">{h.business}</p>}
                    {h.note && <p className="text-sm text-muted-foreground">“{h.note}”</p>}
                    {onRemove && h.entryId && (
                      <button type="button" onClick={() => onRemove(h.entryId!)} className="press inline-flex h-9 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-muted-foreground hover:bg-ink/5 hover:text-ink">
                        <Trash2 className="size-4" aria-hidden /> {words.remove}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </li>
          );
        })}
      </ol>
      {limit && !all && shown.length > limit && moreLabel && (
        <button type="button" onClick={() => setAll(true)} className="press mt-2 inline-flex h-10 items-center gap-1 rounded-lg px-3 text-sm font-medium text-stamp hover:bg-stamp/10">
          {moreLabel} <span className="tnum">({shown.length - limit})</span>
        </button>
      )}
    </div>
  );
}
