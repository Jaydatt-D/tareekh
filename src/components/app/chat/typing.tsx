"use client";

// "Tareekh is thinking": three calm dots in a reply bubble, beside the mark,
// so the wait looks like the conversation it belongs to.

import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { BrandMark } from "@/components/app/brand";

export function Dots({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center gap-1.5", className)} aria-hidden>
      <span className="think-dot size-2 rounded-full bg-current" />
      <span className="think-dot size-2 rounded-full bg-current" />
      <span className="think-dot size-2 rounded-full bg-current" />
    </span>
  );
}

export function Typing({ label, title, steps }: { label: string; title?: string; steps?: string[] }) {
  if (steps && title) return <Steps label={label} title={title} steps={steps} />;
  return (
    <div className="enter flex items-start gap-3" role="status" aria-label={label}>
      <BrandMark className="size-8 shrink-0" />
      <div className="flex items-center gap-3 rounded-2xl rounded-tl-md border bg-sheet px-4 py-3.5">
        <Dots className="text-stamp" />
        <span className="text-sm text-muted-foreground">{label}</span>
      </div>
    </div>
  );
}

/**
 * An answer about an open case on its way (phone D04): the steps it takes,
 * ticked off one after another. The last one stays in progress until the
 * answer comes, so nothing is shown as done before it is.
 */
function Steps({ label, title, steps }: { label: string; title: string; steps: string[] }) {
  const [done, setDone] = useState(0);
  useEffect(() => {
    const timers = steps.slice(0, -1).map((_, i) => window.setTimeout(() => setDone(i + 1), 700 + i * 1100));
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [steps]);
  return (
    <div className="enter flex items-start gap-3" role="status" aria-label={label}>
      <BrandMark className="size-8 shrink-0" />
      <div className="min-w-64 rounded-2xl rounded-tl-md border bg-sheet px-4 py-3.5">
        <p className="label">{title}</p>
        <ol className="mt-2.5 space-y-2">
          {steps.map((s, i) => (
            <li key={s} className={cn("flex items-center gap-2.5 text-sm transition-colors duration-300", i < done ? "text-ink" : i === done ? "text-ink" : "text-ink2/60")}>
              <span aria-hidden className={cn("grid size-5 shrink-0 place-items-center rounded-full transition-colors duration-300", i < done ? "bg-forest text-on-forest" : "border border-rule")}>
                {i < done ? <Check className="size-3" /> : i === done ? <Dots className="scale-50 text-stamp" /> : null}
              </span>
              {s}
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
