"use client";

// My cases: each case as a row led by a small station board holding its
// next date, newest first. Kept only on this phone.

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
        <div className="mt-5 rounded-[1.75rem] bg-card p-5">
          <p className="text-lg text-ink">{l.emptyCases}</p>
          <div className="mt-4">
            <Link href="/" className="press inline-flex h-12 items-center gap-2 rounded-full bg-ink px-5 font-semibold text-board hover:bg-ink/90">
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
              <li key={c.cnr} className="flex min-w-0 items-stretch gap-1 rounded-[1.5rem] bg-card p-1.5 shadow-[0_1px_2px_rgba(13,27,62,0.06)]">
                <Link href={`/case/${c.cnr}?lang=${c.lang}`} lang={c.lang} className="press flex min-w-0 flex-1 items-center gap-4 rounded-[1.15rem] pr-3 hover:bg-paper/70">
                  <span className={day ? "board grid w-[5.25rem] shrink-0 place-items-center self-stretch rounded-[1.15rem] py-3 text-center" : "grid w-[5.25rem] shrink-0 place-items-center"} aria-hidden={!day}>
                    {day ? (
                      <>
                        <span className="date-numeral tnum text-[2.5rem]">{day}</span>
                        <span className="mt-1.5 text-sm font-bold">{month}</span>
                      </>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </span>
                  <span className="min-w-0">
                    <span className="display block truncate text-lg text-ink">{c.title}</span>
                    <span className="tnum block truncate text-sm text-muted-foreground">{c.court}</span>
                    <span className="tnum block truncate text-sm text-muted-foreground">
                      CNR {displayCnr(c.cnr)}
                    </span>
                    {c.sample && <span className="mt-0.5 block text-sm font-semibold text-amber">{ui(c.lang).sampleData}</span>}
                  </span>
                </Link>
                <button
                  type="button"
                  aria-label={`Remove ${c.title}`}
                  onClick={() => {
                    forgetCase(c.cnr);
                    setList(recentCases());
                  }}
                  className="press grid w-12 shrink-0 place-items-center rounded-[1.15rem] text-muted-foreground hover:bg-tareekh/10 hover:text-tareekh"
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
