// "Tareekh is thinking": three calm dots in a reply bubble, beside the mark,
// so the wait looks like the conversation it belongs to.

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

export function Typing({ label }: { label: string }) {
  return (
    <div className="enter flex items-start gap-3" role="status" aria-label={label}>
      <BrandMark className="size-8 shrink-0" />
      <div className="flex items-center gap-3 rounded-2xl rounded-tl-md border bg-card px-4 py-3.5 shadow-soft">
        <Dots className="text-stamp" />
        <span className="text-sm text-muted-foreground">{label}</span>
      </div>
    </div>
  );
}
