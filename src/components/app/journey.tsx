// The case journey, as a vertical route: stops passed are filled in, the
// current stop is ringed and explained, stops ahead are pale. Every kind of
// case follows a known route, so the person sees where they are and what
// comes next.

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
  const progress = done ? 1 : steps.length > 1 ? index / (steps.length - 1) : 0;
  return (
    <section aria-label={label}>
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-sm font-medium text-muted-foreground">{label}</h3>
        <span className="tnum text-sm font-semibold text-stamp">{stepOf}</span>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-route-todo" aria-hidden>
        <div className="h-full rounded-full bg-stamp transition-[width] duration-700" style={{ width: `${Math.max(progress * 100, 4)}%` }} />
      </div>
      <ol className="mt-4">
        {steps.map((s, i) => {
          const state = done || i < index ? "done" : i === index ? "current" : "todo";
          const last = i === steps.length - 1;
          const travelled = done || i < index;
          return (
            <li key={`${s.stage}-${i}`} className="relative flex gap-3 pb-3.5 last:pb-0" aria-current={state === "current" ? "step" : undefined}>
              {!last && <span aria-hidden className={cn("absolute top-5 bottom-0 left-[0.5625rem] w-0.5 -translate-x-1/2", travelled ? "bg-stamp" : "bg-route-todo")} />}
              <span
                aria-hidden
                className={cn(
                  "relative z-[1] mt-0.5 size-[1.125rem] shrink-0 rounded-full border-2",
                  state === "done" && "border-stamp bg-stamp",
                  state === "current" && "border-stamp bg-card shadow-[0_0_0_4px_var(--stamp-soft)]",
                  state === "todo" && "border-route-todo bg-card",
                )}
              >
                {state === "current" && <span className="absolute inset-[3px] rounded-full bg-stamp" />}
              </span>
              <div className="min-w-0">
                <p className={cn("leading-snug", state === "current" ? "font-semibold text-ink" : state === "done" ? "text-ink/80" : "text-muted-foreground")}>{s.name}</p>
                {state === "current" && <p className="mt-0.5 text-[0.95rem] leading-relaxed text-ink/75">{s.means}</p>}
                {state === "current" && detour && <p className="mt-2 inline-block rounded-lg bg-amber-soft px-2 py-0.5 text-sm text-amber">{detour}</p>}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
