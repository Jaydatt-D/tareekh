"use client";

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
    <>
      <h1 className="text-2xl font-semibold">{l.myCases}</h1>
      {list.length === 0 ? (
        <div className="ruled mt-4 rounded-xl border border-dashed bg-white/60 p-8 text-center">
          <p className="text-lg">{l.emptyCases}</p>
          <Link href="/" className="mt-4 inline-flex h-11 items-center gap-2 rounded-full bg-stamp px-5 font-semibold text-white">
            <Mic className="size-4" aria-hidden /> {l.tapToSpeak}
          </Link>
        </div>
      ) : (
        <ul className="mt-4 divide-y rounded-xl border bg-white">
          {list.map((c) => {
            const bcp47 = LANGS[c.lang].bcp47;
            const date = c.nextDate ? new Intl.DateTimeFormat(bcp47, { day: "numeric", month: "short", timeZone: "Asia/Kolkata" }).format(new Date(`${c.nextDate}T00:00:00+05:30`)) : undefined;
            return (
              <li key={c.cnr} className="flex items-center gap-4 px-4 py-3">
                <div className="tnum grid w-16 shrink-0 place-items-center rounded-md border py-1.5 text-center">
                  {date ? <span className="text-sm leading-tight font-bold text-tareekh">{date}</span> : <span className="text-xs text-muted-foreground">—</span>}
                </div>
                <Link href={`/case/${c.cnr}?lang=${c.lang}`} lang={c.lang} className="min-w-0 flex-1 hover:text-stamp">
                  <span className="block truncate font-semibold">{c.title}</span>
                  <span className="tnum block truncate text-sm text-muted-foreground">
                    {c.court} · {displayCnr(c.cnr)}
                    {c.sample && ` · ${ui(c.lang).sampleData}`}
                  </span>
                </Link>
                <button
                  type="button"
                  aria-label={`Remove ${c.title}`}
                  onClick={() => {
                    forgetCase(c.cnr);
                    setList(recentCases());
                  }}
                  className="grid size-9 place-items-center rounded-full text-muted-foreground hover:bg-ink/5 hover:text-tareekh"
                >
                  <Trash2 className="size-4" aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
