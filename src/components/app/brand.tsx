// The Tareekh mark and wordmark. The mark is a calendar leaf in peacock with
// the date "11" on it: the hearing date is the product. The wordmark is the
// name in Devanagari with the Latin name beside it, quieter.

import Link from "next/link";
import { cn } from "@/lib/utils";

export function BrandMark({ className = "size-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <rect x="1" y="3" width="30" height="28" rx="8" style={{ fill: "var(--stamp)" }} />
      <rect x="1" y="3" width="30" height="8" rx="4" style={{ fill: "color-mix(in srgb, var(--ink) 35%, var(--stamp))" }} />
      <rect x="9" y="1" width="2.5" height="6" rx="1.25" style={{ fill: "var(--ink)" }} />
      <rect x="20.5" y="1" width="2.5" height="6" rx="1.25" style={{ fill: "var(--ink)" }} />
      <text x="16" y="26" textAnchor="middle" fontFamily="inherit" fontSize="13" fontWeight="800" fontStretch="120%" fill="#fff">
        11
      </text>
    </svg>
  );
}

export function Brand({ href = "/", sub, className }: { href?: string; sub?: string; className?: string }) {
  return (
    <Link href={href} aria-label="Tareekh, home" className={cn("flex min-h-11 items-center gap-2.5 rounded-lg outline-offset-4", className)}>
      <BrandMark />
      <span className="flex items-baseline gap-1.5 leading-none">
        <span lang="hi" className="text-[1.3rem] font-bold whitespace-nowrap text-ink [font-stretch:112%]">
          तारीख़
        </span>
        <span className="text-[0.8rem] font-medium text-muted-foreground max-sm:hidden">Tareekh</span>
      </span>
      {sub && <span className="ml-1 rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">{sub}</span>}
    </Link>
  );
}
