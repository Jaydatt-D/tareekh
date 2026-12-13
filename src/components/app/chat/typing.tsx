"use client";

// "Tareekh is thinking": three calm dots in a reply bubble, beside the mark,
// and a line saying what it is doing, changing as it goes and going round
// again until the answer comes, so the wait never looks stuck.

import { useEffect, useState } from "react";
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

export function Typing({ label, phrases }: { label: string; phrases: readonly string[] }) {
  const [at, setAt] = useState(0);
  const said = phrases.length ? phrases : [label];
  useEffect(() => {
    if (said.length < 2) return;
    const t = window.setInterval(() => setAt((n) => n + 1), 1900);
    return () => window.clearInterval(t);
  }, [said.length]);
  const now = said[at % said.length];
  return (
    // The label is for screen readers, once; the changing line is only to look at.
    <div className="enter flex items-start gap-3" role="status" aria-label={label}>
      <BrandMark className="size-8 shrink-0" />
      <div className="flex min-w-0 items-center gap-3 rounded-2xl rounded-tl-md border bg-sheet px-4 py-3.5">
        <Dots className="shrink-0 text-stamp" />
        <span aria-hidden key={at} className="think-word min-w-0 text-sm">
          {now}
        </span>
      </div>
    </div>
  );
}
