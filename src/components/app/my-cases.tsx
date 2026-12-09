"use client";

// My cases: each case as a small khaki file with its next date in red,
// newest first. Kept only on this phone.

import { useEffect, useState } from "react";
import Link from "next/link";
import { Mic, Trash2 } from "lucide-react";
import { LANGS } from "@/core/i18n/languages";
import { ui } from "@/core/i18n/ui";
import { displayCnr } from "@/core/cnr/cnr";
import { forgetCase, recentCases, type RecentCase } from "@/components/app/recent-cases";

export function MyCases() {
  const [list, setList] = useState<RecentCase[] | null>(null);
  // localStorage is only readable in the browser, after hydration.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setList(recentCases()), []);
  const lang = list?.[0]?.lang ?? "hi";
  const l = ui(lang);

  if (!list) return null;
  return (
    <div lang={lang}>
      <h1 className="display text-[2rem] text-ink">{l.myCases}</h1>
      {list.length === 0 ? (
        <div className="mt-5 rounded-[1.75rem] bg-file/70 p-1.5 ring-1 ring-file-edge ring-inset">
          <div className="px-5 pt-5 pb-4">
            <p className="text-lg text-file-ink">{l.emptyCases}</p>
          </div>
          <div aria-hidden className="tape -mx-1.5 h-2.5 opacity-80" />
          <div className="px-5 py-5">
            <Link href="/" className="press inline-flex h-12 items-center gap-2 rounded-full bg-stamp px-5 font-semibold text-white hover:bg-stamp/90">
              <Mic className="size-5" aria-hidden /> {l.tapToSpeak}
            </Link>
          </div>
        </div>
      ) : (
        <ul className="mt-5 grid gap-3">
          {list.map((c) => {
            const bcp47 = LANGS[c.lang].bcp47;
            const d = c.nextDate ? new Date(`${c.nextDate}T00:00:00+05:30`) : undefined;
            const day = d && new Intl.DateTimeFormat(bcp47, { day: "numeric", timeZone: "Asia/Kolkata" }).format(d);
            const month = d && new Intl.DateTimeFormat(bcp47, { month: "short", timeZone: "Asia/Kolkata" }).format(d);
            return (
              <li key={c.cnr} className="flex items-stretch gap-1 rounded-[1.5rem] bg-file p-1.5">
                <Link href={`/case/${c.cnr}?lang=${c.lang}`} lang={c.lang} className="press flex min-w-0 flex-1 items-center gap-4 rounded-[1.15rem] px-3 py-2.5 hover:bg-white/40">
                  <span className="grid w-16 shrink-0 place-items-center text-center" aria-hidden={!day}>
                    {day ? (
                      <>
                        <span className="date-numeral tnum text-[2.6rem] text-tareekh">{day}</span>
                        <span className="label mt-1 text-sm text-file-ink">{month}</span>
                      </>
                    ) : (
                      <span className="text-file-muted">—</span>
                    )}
                  </span>
                  <span className="min-w-0">
                    <span className="display block truncate text-lg text-file-ink">{c.title}</span>
                    <span className="tnum block truncate text-sm text-file-muted">{c.court}</span>
                    <span className="tnum block truncate text-sm text-file-muted">
                      CNR {displayCnr(c.cnr)}
                      {c.sample && <span className="ml-2 text-amber">{ui(c.lang).sampleData}</span>}
                    </span>
                  </span>
                </Link>
                <button
                  type="button"
                  aria-label={`Remove ${c.title}`}
                  onClick={() => {
                    forgetCase(c.cnr);
                    setList(recentCases());
                  }}
                  className="press grid w-12 shrink-0 place-items-center rounded-[1.15rem] text-file-muted hover:bg-white/40 hover:text-tareekh"
                >
                  <Trash2 className="size-5" aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
