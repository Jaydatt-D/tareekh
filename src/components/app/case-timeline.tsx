"use client";

// Every date in the case, newest first: the court record's hearings and the
// days the person told us about, told apart at a glance (a solid dot is the
// court's, a dashed ring is theirs). Between dates, how long they waited.
// Tap a date to read what that stage means and the court's own words.

import { useMemo, useState } from "react";
import { ChevronDown, Trash2 } from "lucide-react";
import type { CaseCard } from "@/services/case-card";
import type { DiaryWords } from "@/core/diary/words";
import { cn } from "@/lib/utils";

type Item = CaseCard["timeline"][number];
type Filter = "all" | "court" | "you";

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
  const [filter, setFilter] = useState<Filter>("all");
  const [open, setOpen] = useState<string | null>(null);
  const [all, setAll] = useState(!limit);
  const hasYours = items.some((t) => t.by === "you" || t.note);
  const shown = useMemo(() => items.filter((t) => filter === "all" || (filter === "you" ? t.by === "you" || Boolean(t.note) : t.by !== "you")), [items, filter]);
  const visible = all || !limit ? shown : shown.slice(0, limit);

  return (
    <div>
      {hasYours && (
        <div role="group" className="mb-4 flex flex-wrap gap-1.5">
          {(["all", "court", "you"] as const).map((f) => (
            <button
              key={f}
              type="button"
              aria-pressed={filter === f}
              onClick={() => setFilter(f)}
              className={cn("press h-9 rounded-full px-3.5 text-sm font-medium", filter === f ? "bg-stamp text-white" : "bg-paper text-ink/80 hover:bg-ink/5")}
            >
              {f === "all" ? words.all : f === "court" ? words.courtRecord : words.yours}
            </button>
          ))}
        </div>
      )}
      <ol className="relative">
        {visible.map((h, i) => {
          const key = `${h.date}-${h.by ?? "court"}-${h.entryId ?? i}`;
          const isOpen = open === key;
          const yours = h.by === "you";
          return (
            <li key={key} className="relative pb-1">
              {i < visible.length - 1 && <span aria-hidden className="absolute top-4 bottom-0 left-[0.3125rem] w-px bg-border" />}
              <button type="button" onClick={() => setOpen(isOpen ? null : key)} aria-expanded={isOpen} className="press -mx-1.5 grid w-[calc(100%+0.75rem)] grid-cols-[0.625rem_5.5rem_minmax(0,1fr)_1rem] items-start gap-3 rounded-lg px-1.5 py-1.5 text-left hover:bg-ink/5">
                <span
                  aria-hidden
                  className={cn(
                    "relative mt-1.5 size-2.5 rounded-full ring-4 ring-card",
                    yours ? "border-2 border-dashed border-amber bg-card" : h.future ? "bg-stamp" : "bg-route-todo",
                  )}
                />
                <span className={cn("tnum text-sm font-semibold", h.future ? "text-stamp" : "text-ink")}>{h.label}</span>
                <span className="min-w-0 [overflow-wrap:anywhere]">
                  <span className="font-medium">{h.stageName}</span>
                  {yours && <span className="ml-2 inline-block rounded-md bg-amber-soft px-1.5 py-0.5 align-middle text-xs font-medium text-amber-ink">{words.youTold}</span>}
                  {h.gapDays !== undefined && h.gapDays > 0 && <span className="tnum block text-xs text-muted-foreground">{words.later(h.gapDays)}</span>}
                </span>
                <ChevronDown className={cn("mt-1 size-4 text-muted-foreground transition-transform duration-200", isOpen && "rotate-180")} aria-hidden />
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
                    {h.note && (
                      <p className="text-sm text-amber">
                        {words.youTold}: “{h.note}”
                      </p>
                    )}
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
