"use client";

// A quiet "show more": a labelled row that opens to reveal detail in place.

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

export function Collapsible({ label, icon, children, className, defaultOpen = false }: { label: React.ReactNode; icon?: React.ReactNode; children: React.ReactNode; className?: string; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className={cn("rounded-xl border bg-card", className)}>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex min-h-12 w-full items-center justify-between gap-2 px-4 text-left text-sm font-medium text-ink [&_svg]:size-4">
        <span className="flex items-center gap-2 text-ink/80">
          {icon}
          {label}
        </span>
        <ChevronDown className={cn("text-muted-foreground transition-transform duration-220 ease-[var(--ease-out)]", open && "rotate-180")} aria-hidden />
      </button>
      <div className="expand" data-open={open} inert={!open}>
        <div>
          <div className="border-t px-4 py-3 text-[0.95rem] leading-relaxed text-ink/85">{children}</div>
        </div>
      </div>
    </div>
  );
}
