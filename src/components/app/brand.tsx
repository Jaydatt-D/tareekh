// The Tareekh mark: a calendar leaf with a red date line. Wordmark in
// Latin and Devanagari.

import Link from "next/link";

export function BrandMark({ className = "size-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" className={className} aria-hidden>
      <rect x="2" y="3" width="32" height="31" rx="6" fill="#ffffff" stroke="#dde0ea" />
      <path d="M2 9a6 6 0 0 1 6-6h20a6 6 0 0 1 6 6v3H2z" fill="#2d43a3" />
      <circle cx="10" cy="6.5" r="1.4" fill="#f6f7fa" />
      <circle cx="26" cy="6.5" r="1.4" fill="#f6f7fa" />
      <rect x="9" y="17" width="18" height="4" rx="2" fill="#c0292b" />
      <rect x="12" y="25" width="12" height="3" rx="1.5" fill="#161c38" opacity="0.25" />
    </svg>
  );
}

export function Brand({ href = "/", sub }: { href?: string; sub?: string }) {
  return (
    <Link href={href} className="flex items-center gap-2.5 rounded-lg outline-offset-4">
      <BrandMark />
      <span className="leading-none">
        <span className="block text-lg font-bold tracking-tight whitespace-nowrap text-ink">
          Tareekh <span className="hidden font-semibold text-ink/60 sm:inline">तारीख़</span>
        </span>
        {sub && <span className="mt-0.5 hidden text-xs text-muted-foreground sm:block">{sub}</span>}
      </span>
    </Link>
  );
}
