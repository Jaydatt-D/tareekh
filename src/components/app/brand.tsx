// The Tareekh mark and wordmark, The Docket: a forest seal with "ता" (the
// first letter of तारीख़) in paper colour, the name set in the serif beside
// it, and a small capitals line under it saying whose diary this is. In dark
// mode the seal turns sage with dark letters, like every forest surface.

import Link from "next/link";
import { cn } from "@/lib/utils";

export function BrandMark({ className = "size-9" }: { className?: string }) {
  return (
    <span aria-hidden className={cn("grid shrink-0 place-items-center rounded-[28%] bg-forest text-on-forest", className)}>
      <svg viewBox="0 0 32 32" className="size-full">
        <text x="16" y="21.5" textAnchor="middle" fontSize="15" fontWeight="500" style={{ fill: "currentColor", fontFamily: "var(--font-indic)" }}>
          ता
        </text>
      </svg>
    </span>
  );
}

/** "Tareekh" in the serif with a marigold dot: the phone header's wordmark. */
export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn("display inline-flex items-baseline text-[1.75rem] leading-none text-ink", className)}>
      Tareekh
      <span aria-hidden className="ml-1 inline-block size-[0.28em] rounded-full bg-marigold" />
    </span>
  );
}

export function Brand({ href = "/", sub = "Your court diary", className }: { href?: string; sub?: string; className?: string }) {
  return (
    <Link href={href} aria-label="Tareekh, home" className={cn("flex min-h-11 items-center gap-3 rounded-lg outline-offset-4", className)}>
      <BrandMark />
      <span className="flex min-w-0 flex-col leading-none">
        <span className="display text-[1.55rem] leading-[0.95] whitespace-nowrap text-ink">Tareekh</span>
        <span lang="en" className="label mt-1 text-[0.625rem] whitespace-nowrap text-ink2">
          {sub}
        </span>
      </span>
    </Link>
  );
}
