// The forest panel beside a sign-in form (Docket frames C00, L00, L00b): the
// brand, the Saathi line, and two live counts on laptops.

import Link from "next/link";

export function AuthAside({ sub, line, stats }: { sub: string; line: string; stats?: { value: number; label: string }[] }) {
  return (
    <aside className="relative flex flex-col justify-between gap-10 bg-forest px-6 py-8 text-on-forest sm:px-12 sm:py-12">
      <Link href="/" aria-label="Tareekh, home" className="flex w-fit items-center gap-3 rounded-lg outline-offset-4">
        <span aria-hidden className="grid size-9 place-items-center rounded-[28%] bg-on-forest text-forest">
          <svg viewBox="0 0 32 32" className="size-full">
            <text x="16" y="21.5" textAnchor="middle" fontSize="15" fontWeight="500" style={{ fill: "currentColor", fontFamily: "var(--font-indic)" }}>
              ता
            </text>
          </svg>
        </span>
        <span className="flex flex-col leading-none">
          <span className="display text-[1.55rem] leading-[0.95]">Tareekh</span>
          <span className="label mt-1 text-[0.625rem] text-on-forest/75">{sub}</span>
        </span>
      </Link>
      <div className="hidden lg:block">
        <blockquote className="display enter max-w-md text-[2.25rem] leading-[1.15] italic">“The machine reads the record. A person helps when the record isn&apos;t enough.”</blockquote>
        <p className="label mt-4 text-[0.625rem] text-on-forest/75">{line}</p>
        {stats && stats.length > 0 && (
          <dl className="mt-10 flex gap-12">
            {stats.map((s) => (
              <div key={s.label} className="flex flex-col-reverse">
                <dt className="mt-1.5 text-[0.8125rem] text-on-forest/80">{s.label}</dt>
                <dd className="tnum display text-[2.25rem] leading-none">{s.value}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </aside>
  );
}
