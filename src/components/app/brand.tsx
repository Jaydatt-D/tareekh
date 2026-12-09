// The Tareekh mark and wordmark, set like an Indian railway station board:
// the name in Devanagari over the name in Latin capitals, navy on yellow.

import Link from "next/link";
import { cn } from "@/lib/utils";

export function BrandMark({ className = "size-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" className={className} aria-hidden>
      <rect x="1" y="1" width="34" height="34" rx="9" fill="#ffcf1a" />
      <rect x="4.5" y="4.5" width="27" height="27" rx="5.5" fill="none" stroke="#0d1b3e" strokeWidth="2" />
      <text x="18" y="24" textAnchor="middle" fontFamily="inherit" fontSize="14" fontWeight="800" fontStretch="125%" fill="#0d1b3e">
        11
      </text>
    </svg>
  );
}

// `onBoard`: the wordmark sits on the yellow header board (no separate mark).
export function Brand({ href = "/", sub, onBoard = false }: { href?: string; sub?: string; onBoard?: boolean }) {
  return (
    <Link href={href} aria-label="Tareekh, home" className="flex min-h-11 items-center gap-2.5 rounded-lg outline-offset-4">
      {!onBoard && <BrandMark />}
      <span className="leading-none">
        <span lang="hi" className={cn("block font-bold whitespace-nowrap text-ink [font-stretch:115%]", onBoard ? "text-[1.55rem] leading-[1.05]" : "text-[1.2rem]")}>
          तारीख़
        </span>
        <span className="block text-[0.7rem] font-semibold tracking-[0.08em] text-ink [font-stretch:125%]">TAREEKH</span>
        {sub && <span className="mt-1 block text-xs text-muted-foreground">{sub}</span>}
      </span>
    </Link>
  );
}
