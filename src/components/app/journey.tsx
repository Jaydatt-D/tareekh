// The case journey: every kind of case follows a known path, and the person
// sees which step they are on and what comes next. Steps are numbered
// because they are a real sequence.

import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

type Step = { stage: string; name: string; means: string };

export function Journey({
  steps,
  index,
  done,
  detour,
  label,
  stepOf,
}: {
  steps: Step[];
  index: number;
  done: boolean;
  detour?: string;
  label: string;
  stepOf: string;
}) {
  const current = steps[index];
  const progress = done ? 1 : steps.length > 1 ? index / (steps.length - 1) : 0;
  return (
    <section aria-label={label}>
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="label text-sm text-muted-foreground">{label}</h3>
        <span className="tnum text-sm font-medium text-ink">{stepOf}</span>
      </div>
      <div className="relative mt-3">
        {/* The thread behind the steps, inked up to where the case stands. */}
        <div aria-hidden className="absolute top-[0.9rem] right-[1.1rem] left-[1.1rem] h-1 rounded-full bg-border">
          <div className="h-full rounded-full bg-ink" style={{ width: `${progress * 100}%` }} />
        </div>
        <ol className="relative flex items-start justify-between">
          {steps.map((s, i) => {
            const state = done || i < index ? "done" : i === index ? "current" : "todo";
            return (
              <li key={`${s.stage}-${i}`} className="flex w-0 flex-1 flex-col items-center first:items-start last:items-end" aria-current={state === "current" ? "step" : undefined}>
                <span
                  className={cn(
                    "tnum grid shrink-0 place-items-center rounded-full font-semibold",
                    state === "done" && "size-7 bg-ink text-xs text-white",
                    state === "current" && "size-9 -mt-1 bg-stamp text-sm text-white ring-4 ring-stamp/20",
                    state === "todo" && "size-7 border-2 border-border bg-card text-xs text-muted-foreground",
                  )}
                  title={s.name}
                >
                  {state === "done" ? <Check className="size-3.5" strokeWidth={3} aria-hidden /> : i + 1}
                  <span className="sr-only">{s.name}</span>
                </span>
              </li>
            );
          })}
        </ol>
      </div>
      {current && !done && (
        <div className="mt-4 rounded-xl bg-stamp-soft px-4 py-3">
          <p className="display text-lg text-stamp">{current.name}</p>
          <p className="mt-0.5 text-[0.98rem] leading-relaxed text-ink/85">{current.means}</p>
          {detour && <p className="mt-2 inline-block rounded-md bg-amber-soft px-2 py-0.5 text-sm text-amber">{detour}</p>}
        </div>
      )}
    </section>
  );
}
