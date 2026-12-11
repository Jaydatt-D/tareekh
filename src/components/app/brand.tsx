// The Tareekh mark and wordmark. The mark is a calendar leaf with the date
// "11" on it: the hearing date is the product. The page is in ink, the top
// band and the date in the card colour, so dark mode flips it: a dark band
// and date on a light page. The wordmark is the name in Devanagari with the
// Latin name beside it, quieter.

import Link from "next/link";
import { cn } from "@/lib/utils";

export function BrandMark({ className = "size-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      {/* The page in ink; the top band in the card colour, outlined so it shows on a light screen. */}
      <rect x="2" y="2.5" width="28" height="28.5" rx="6" style={{ fill: "var(--ink)", stroke: "var(--ink)" }} strokeWidth="2" />
      <path d="M2 8.5a6 6 0 0 1 6-6h16a6 6 0 0 1 6 6v1.5H2z" style={{ fill: "var(--card)", stroke: "var(--ink)" }} strokeWidth="2" />
      <rect x="8.75" y="0.5" width="3" height="5.5" rx="1.5" style={{ fill: "var(--ink)", stroke: "var(--card)" }} strokeWidth="1" />
      <rect x="20.25" y="0.5" width="3" height="5.5" rx="1.5" style={{ fill: "var(--ink)", stroke: "var(--card)" }} strokeWidth="1" />
      <text x="16" y="24.6" textAnchor="middle" fontFamily="inherit" fontSize="12.5" fontWeight="800" style={{ fill: "var(--card)" }}>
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
        <span lang="hi" className="text-[1.3rem] font-semibold whitespace-nowrap text-ink">
          तारीख़
        </span>
        <span className="text-[0.8rem] font-medium text-muted-foreground max-sm:hidden">Tareekh</span>
      </span>
      {sub && <span className="ml-1 rounded-md bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">{sub}</span>}
    </Link>
  );
}
