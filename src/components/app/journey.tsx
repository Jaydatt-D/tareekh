"use client";

// The case journey: a row of segments, one per stop, then the same stops as a
// vertical route: stops passed are filled in, the
// current stop is ringed and explained, stops ahead are pale. Every kind of
// case follows a known route, so the person sees where they are and what
// comes next. Any stop can be tapped to read what it means.
//
// When the person's own update moved the case (either way) from where the
// court record puts it, the bar says so: the court record's place is marked,
// and the step they moved it to is labelled as theirs. With onSetStage, any
// step can be picked as "where my case is now".

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

type Step = { stage: string; name: string; means: string };

export function Journey({
  steps,
  index,
  done,
  detour,
  label,
  stepOf,
  courtIndex,
  byYou = false,
  words,
  onSetStage,
  setHereLabel,
  dates,
  footer,
}: {
  steps: Step[];
  index: number;
  done: boolean;
  detour?: string;
  label: string;
  stepOf: string;
  /** Where the court record alone puts the case (when an update moved it). */
  courtIndex?: number;
  byYou?: boolean;
  words?: { here: string; movedByYou: string; courtRecord: string; tapStep: string };
  onSetStage?: (stage: string) => void;
  setHereLabel?: string;
  /** A short date for each step (when the case reached it), shown at its right. */
  dates?: (string | undefined)[];
  /** Below the route: a link of the page's own. */
  footer?: React.ReactNode;
}) {
  const [open, setOpen] = useState<number | null>(null);
  const progress = done ? 1 : steps.length > 1 ? index / (steps.length - 1) : 0;
  const courtProgress = byYou && courtIndex !== undefined && steps.length > 1 ? courtIndex / (steps.length - 1) : undefined;
  // Moved ahead of the court record: the extra part is striped. Moved back: the bar simply ends sooner.
  const ahead = courtProgress !== undefined && progress > courtProgress;
  return (
    <section aria-label={label}>
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="label">{label}</h3>
        <span className="label tnum text-forest">{stepOf}</span>
      </div>
      {/* One segment per stop: forest for the stops passed, marigold for where the
          case is now, ledger for the stops ahead. Stops only the person's own
          update covers are striped. They fill in one after another. */}
      <div className="mt-2.5 flex gap-1" aria-hidden>
        {steps.map((s, i) => {
          const passed = done || i < index;
          const here = !done && i === index;
          const mine = byYou && courtIndex !== undefined && ahead && i > courtIndex && i <= index;
          return (
            <span
              key={`${s.stage}-seg-${i}`}
              className={cn(
                "seg h-1.5 flex-1 rounded-full",
                passed ? "bg-forest" : here ? "bg-marigold" : "bg-ledger",
                mine && "bg-[repeating-linear-gradient(135deg,var(--forest)_0_4px,transparent_4px_8px)] opacity-70",
              )}
              style={{ animationDelay: `${i * 60}ms` }}
            />
          );
        })}
      </div>
      {words && <p className="mt-2 text-xs text-ink2">{words.tapStep}</p>}
      <ol className="mt-3">
        {steps.map((s, i) => {
          const state = done || i < index ? "done" : i === index ? "current" : "todo";
          const last = i === steps.length - 1;
          const travelled = done || i < index;
          const shown = open === null ? state === "current" : open === i;
          const isCourt = byYou && courtIndex === i;
          return (
            <li key={`${s.stage}-${i}`} className="relative flex gap-3 pb-1.5 last:pb-0" aria-current={state === "current" ? "step" : undefined}>
              {!last && (
                <span
                  aria-hidden
                  className={cn(
                    "absolute top-5 bottom-0 left-[0.5625rem] w-0.5 -translate-x-1/2",
                    travelled ? (byYou && courtIndex !== undefined && i >= courtIndex ? "bg-forest/50" : "bg-forest") : "bg-ledger",
                  )}
                />
              )}
              <span
                aria-hidden
                className={cn(
                  "relative z-[1] mt-2.5 size-[1.125rem] shrink-0 rounded-full border-2",
                  state === "done" && "border-forest bg-forest",
                  state === "current" && "border-2 border-marigold bg-sheet",
                  state === "current" && byYou && "border-dashed",
                  state === "todo" && "border-rule bg-sheet",
                )}
              >
                {state === "current" && <span className="absolute inset-[3px] rounded-full bg-marigold" />}
              </span>
              <div className="min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => setOpen(shown && open !== null ? null : i)}
                  aria-expanded={shown}
                  className="press -ml-1.5 flex min-h-10 w-full items-center justify-between gap-2 rounded-lg px-1.5 text-left hover:bg-ledger/60"
                >
                  <span className={cn("min-w-0 leading-snug [overflow-wrap:anywhere]", state === "current" ? "font-semibold text-ink" : state === "done" ? "text-ink/80" : "text-ink2")}>
                    {s.name}
                    {state === "current" && words && (
                      <span className="ml-2 inline-block rounded-full bg-marigold px-2 py-0.5 align-middle font-mono text-[0.6875rem] text-on-marigold uppercase">{byYou ? words.movedByYou : words.here}</span>
                    )}
                    {isCourt && words && <span className="ml-2 inline-block rounded-full bg-ledger px-2 py-0.5 align-middle font-mono text-[0.6875rem] text-ink2 uppercase">{words.courtRecord}</span>}
                  </span>
                  {dates?.[i] && <span className="label tnum ml-auto shrink-0 font-normal">{dates[i]}</span>}
                  <ChevronDown className={cn("size-4 shrink-0 text-muted-foreground transition-transform duration-200", shown && "rotate-180")} aria-hidden />
                </button>
                <div className="expand" data-open={shown} inert={!shown}>
                  <div>
                    <p className="pb-2 text-[0.95rem] leading-relaxed text-ink/75">{s.means}</p>
                    {state === "current" && detour && <p className="mb-2 inline-block rounded-lg bg-amber-soft px-2 py-0.5 text-sm text-amber-ink">{detour}</p>}
                    {onSetStage && setHereLabel && (state !== "current" || done) && (
                      <button
                        type="button"
                        onClick={() => onSetStage(s.stage)}
                        className="press mb-2 inline-flex h-9 items-center rounded-lg border border-forest/30 bg-sheet px-3 text-sm font-medium text-forest hover:bg-forest-soft"
                      >
                        {setHereLabel}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </li>
          );
        })}
      </ol>
      {footer}
    </section>
  );
}
