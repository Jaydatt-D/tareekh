// The Tareekh mark: a khaki court file tied with red tape, a red date on its
// cover. Wordmark in Latin and Devanagari.

import Link from "next/link";

export function BrandMark({ className = "size-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" className={className} aria-hidden>
      <rect x="3" y="2.5" width="30" height="31" rx="7" fill="#ebddb5" />
      <rect x="3" y="2.5" width="30" height="31" rx="7" fill="none" stroke="#d9c690" />
      <rect x="3" y="20.5" width="30" height="3.5" fill="#b42318" />
      <rect x="9" y="8" width="11" height="3" rx="1.5" fill="#3f3114" opacity="0.35" />
      <text x="9" y="18.2" fontFamily="inherit" fontSize="9.5" fontWeight="800" fill="#c8252c">
        11
      </text>
      <rect x="9" y="27.5" width="14" height="2.5" rx="1.25" fill="#3f3114" opacity="0.25" />
    </svg>
  );
}

export function Brand({ href = "/", sub }: { href?: string; sub?: string }) {
  return (
    <Link href={href} className="flex items-center gap-2.5 rounded-xl outline-offset-4">
      <BrandMark />
      <span className="leading-none">
        <span className="display block text-[1.2rem] whitespace-nowrap text-ink">
          Tareekh <span lang="hi" className="hidden font-semibold text-ink/60 sm:inline">तारीख़</span>
        </span>
        {sub && <span className="mt-0.5 hidden text-xs text-muted-foreground sm:block">{sub}</span>}
      </span>
    </Link>
  );
}
