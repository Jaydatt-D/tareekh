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
  return (
    <section aria-label={label}>
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-sm font-semibold text-muted-foreground">{label}</h3>
        <span className="tnum text-sm text-muted-foreground">{stepOf}</span>
      </div>
      <ol className="mt-3 flex items-start gap-0 overflow-x-auto pb-1 [scrollbar-width:none]">
        {steps.map((s, i) => {
          const state = done || i < index ? "done" : i === index ? "current" : "todo";
          return (
            <li key={`${s.stage}-${i}`} className="flex min-w-[2.75rem] flex-1 flex-col items-center" aria-current={state === "current" ? "step" : undefined}>
              <div className="flex w-full items-center">
                <span className={cn("h-0.5 flex-1", i === 0 ? "bg-transparent" : state === "todo" ? "bg-border" : "bg-ink")} />
                <span
                  className={cn(
                    "tnum grid size-7 shrink-0 place-items-center rounded-full text-xs font-semibold",
                    state === "done" && "bg-ink text-white",
                    state === "current" && "bg-stamp text-white ring-4 ring-stamp/20",
                    state === "todo" && "border-2 border-border bg-white text-muted-foreground",
                  )}
                  title={s.name}
                >
                  {state === "done" ? <Check className="size-3.5" strokeWidth={3} /> : i + 1}
                </span>
                <span className={cn("h-0.5 flex-1", i === steps.length - 1 ? "bg-transparent" : i < index || done ? "bg-ink" : "bg-border")} />
              </div>
              <span className={cn("mt-1.5 hidden px-0.5 text-center text-[0.7rem] leading-tight sm:block", state === "current" ? "font-semibold text-stamp" : "text-muted-foreground")}>
                {s.name}
              </span>
            </li>
          );
        })}
      </ol>
      {current && !done && (
        <p className="mt-3 text-[0.95rem] leading-relaxed">
          <span className="font-semibold text-stamp">{current.name}.</span> <span className="text-ink/85">{current.means}</span>
          {detour && <span className="ml-1 rounded bg-amber-soft px-1.5 py-0.5 text-sm text-amber">{detour}</span>}
        </p>
      )}
    </section>
  );
}
