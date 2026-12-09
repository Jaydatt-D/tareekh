// The case journey, drawn as a route line with stops, the way a metro map
// shows a line: stops passed are filled in, the current stop is the board-coloured
// station marker, stops ahead are pale. Every kind of case follows a known
// route, so the person sees where they are and what comes next.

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
  return (
    <section aria-label={label}>
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="label text-sm text-muted-foreground">{label}</h3>
        <span className="tnum text-sm font-semibold text-ink">{stepOf}</span>
      </div>
      <ol className="mt-3">
        {steps.map((s, i) => {
          const state = done || i < index ? "done" : i === index ? "current" : "todo";
          const last = i === steps.length - 1;
          // The line below a stop is blue once the case has travelled past it.
          const travelled = done || i < index;
          return (
            <li key={`${s.stage}-${i}`} className="relative flex gap-3.5 pb-3 last:pb-0" aria-current={state === "current" ? "step" : undefined}>
              {!last && <span aria-hidden className={cn("absolute top-5 bottom-0 left-[0.6875rem] w-1 -translate-x-1/2 rounded-full", travelled ? "bg-route" : "bg-route-todo")} />}
              <span
                aria-hidden
                className={cn(
                  "relative z-[1] mt-0.5 size-[1.375rem] shrink-0 rounded-full border-4",
                  state === "done" && "border-route bg-route",
                  state === "current" && "border-board-ink bg-board shadow-[0_0_0_4px_color-mix(in_srgb,var(--board)_45%,transparent)]",
                  state === "todo" && "border-route-todo bg-card",
                )}
              />
              <div className={cn("min-w-0", state === "current" && "pb-1")}>
                <p className={cn("leading-snug", state === "current" ? "text-[1.15rem] font-bold text-ink" : state === "done" ? "font-semibold text-ink" : "text-muted-foreground")}>{s.name}</p>
                {state === "current" && <p className="mt-0.5 text-[0.98rem] leading-relaxed text-ink/85">{s.means}</p>}
                {state === "current" && detour && <p className="mt-2 inline-block rounded-md bg-amber-soft px-2 py-0.5 text-sm text-amber">{detour}</p>}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
