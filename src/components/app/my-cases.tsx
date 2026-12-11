"use client";

// My cases: each case as a row led by the same date tile the conversation
// uses, newest first. The ones looked up on this phone, plus the
// person's case file on the server: cases found from Telegram once linked,
// and cases kept from a paper or a description (not checked with the court).

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRight, FolderOpen, Mic, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { BrandMark } from "@/components/app/brand";
import { DocLang } from "@/components/app/doc-lang";
import { DateTile } from "@/components/app/date-tile";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { Lang } from "@/core/domain/types";
import { LANGS } from "@/core/i18n/languages";
import { ui } from "@/core/i18n/ui";
import { displayCnr } from "@/core/cnr/cnr";
import { forgetCase, recentCases, type RecentCase } from "@/components/app/recent-cases";
import { sessionId } from "@/components/app/session";

type Row = RecentCase & { kept?: "paper" | "said" };
type ServerCase = { cnr: string; title: string; court?: string; nextDate?: string; source: "court" | "paper" | "said"; lookedUpAt: string };

function merge(local: RecentCase[], server: ServerCase[]): Row[] {
  const lang = local[0]?.lang ?? "hi";
  const byCnr = new Map<string, Row>(local.map((c) => [c.cnr, c]));
  for (const s of server) {
    if (byCnr.has(s.cnr)) continue;
    byCnr.set(s.cnr, { cnr: s.cnr, title: s.title, court: s.court ?? "", nextDate: s.nextDate, lang, sample: false, savedAt: s.lookedUpAt, ...(s.source !== "court" ? { kept: s.source } : {}) });
  }
  return [...byCnr.values()].sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}

export function MyCases() {
  const [list, setList] = useState<Row[] | null>(null);
  const [server, setServer] = useState<ServerCase[]>([]);
  const [leaving, setLeaving] = useState<string[]>([]);
  // Today in India, for "tomorrow" highlighting; set after hydration.
  const [today, setToday] = useState("");
  // The language the person picked on the home screen (none: Automatic).
  const [chosen, setChosen] = useState<Lang | null>(null);
  useEffect(() => {
    // localStorage is only readable in the browser, after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setList(recentCases());
    setToday(new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10));
    const saved = localStorage.getItem("tareekh.lang");
    if (saved && saved in LANGS) setChosen(saved as Lang);
    let live = true;
    fetch("/api/v1/cases/mine", { headers: { "X-Session-Id": sessionId() } })
      .then((r) => (r.ok ? r.json() : { cases: [] }))
      .then((b: { cases: ServerCase[] }) => {
        if (!live) return;
        setServer(b.cases);
        setList(merge(recentCases(), b.cases));
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);
  // The chosen language; on Automatic, the language of the latest lookup.
  const lang: Lang = chosen ?? list?.[0]?.lang ?? "hi";
  const l = ui(lang);

  return (
    <div lang={lang}>
      {list && <DocLang lang={lang} />}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-[1.75rem] leading-tight font-semibold text-ink sm:text-[2rem]">{l.myCases}</h1>
        </div>
        <Button asChild variant="outline" className="h-10 rounded-lg px-4">
          <Link href="/">
            <Plus aria-hidden /> {l.newQuestion}
          </Link>
        </Button>
      </div>

      {!list ? (
        <div className="mt-6 grid gap-3" aria-hidden>
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-[5.5rem] rounded-xl" />
          ))}
        </div>
      ) : list.length === 0 ? (
        <div className="mt-6 flex flex-col items-center rounded-xl border border-dashed px-6 py-12 text-center">
          <span className="grid size-14 place-items-center rounded-lg bg-stamp-soft text-stamp">
            <FolderOpen className="size-7" aria-hidden />
          </span>
          <p className="mt-4 max-w-sm text-[1.05rem] text-ink">{l.emptyCases}</p>
          <Button asChild className="mt-5 h-11 rounded-lg px-5">
            <Link href="/">
              <Mic aria-hidden /> {l.tapToSpeak}
            </Link>
          </Button>
        </div>
      ) : (
        <ul className="mt-6 grid">
          {list.map((c) => {
            const cl = l;
            const days = c.nextDate && today ? Math.round((Date.parse(c.nextDate) - Date.parse(today)) / 86_400_000) : undefined;
            return (
              // A removed case folds away and the rest close the gap smoothly.
              <li key={c.cnr} className="expand" data-open={!leaving.includes(c.cnr)}>
                <div className="pb-2.5">
                <div className="group flex min-w-0 items-center gap-1 rounded-xl border bg-card p-2 shadow-soft transition-colors hover:border-stamp/35">
                <Link
                  // A kept case has no court page yet: it opens the conversation instead.
                  href={c.kept ? "/" : `/case/${c.cnr}?lang=${chosen ?? c.lang}`}
                  className="press flex min-w-0 flex-1 items-center gap-3.5 rounded-lg pr-1"
                >
                  <DateTile date={c.nextDate} bcp47={LANGS[lang].bcp47} soon={days !== undefined && days >= 0 && days <= 1} />
                  <span className="min-w-0 flex-1">
                    <span lang={c.lang} className="block truncate text-[1.05rem] font-semibold text-ink">{c.title}</span>
                    <span lang={c.lang} className="block truncate text-sm text-muted-foreground">{c.court}</span>
                    <span className="mt-1 flex flex-wrap gap-1.5">
                      {c.kept ? (
                        <Pill tone="amber">{c.kept === "paper" ? cl.fromPaper : cl.asTold}</Pill>
                      ) : (
                        <span className="tnum truncate text-xs text-muted-foreground">CNR {displayCnr(c.cnr)}</span>
                      )}
                      {c.sample && <Pill tone="amber">{cl.sampleData}</Pill>}
                    </span>
                  </span>
                  <ChevronRight className="size-5 shrink-0 text-muted-foreground/60 transition-transform group-hover:translate-x-0.5" aria-hidden />
                </Link>
                <button
                  type="button"
                  aria-label={`Remove ${c.title}`}
                  onClick={() => {
                    forgetCase(c.cnr);
                    void fetch("/api/v1/cases/mine", {
                      method: "DELETE",
                      headers: { "Content-Type": "application/json", "X-Session-Id": sessionId() },
                      body: JSON.stringify({ cnr: c.cnr }),
                    }).catch(() => undefined);
                    setLeaving((l) => [...l, c.cnr]);
                    toast(`${ui(lang).removed}: ${c.title}`);
                    window.setTimeout(() => {
                      setList(merge(recentCases(), server).filter((x) => x.cnr !== c.cnr));
                      setLeaving((l) => l.filter((x) => x !== c.cnr));
                    }, 240);
                  }}
                  className="press grid size-10 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-tareekh/10 hover:text-tareekh"
                >
                  <Trash2 className="size-[1.1rem]" aria-hidden />
                </button>
                </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <p className="mt-8 flex items-center justify-center gap-2 text-xs text-muted-foreground">
        <BrandMark className="size-4" /> {l.tagline}
      </p>
    </div>
  );
}

function Pill({ tone, children }: { tone: "amber"; children: React.ReactNode }) {
  return <span className={tone === "amber" ? "inline-flex rounded-md bg-amber-soft px-2 py-0.5 text-xs font-semibold text-amber" : ""}>{children}</span>;
}
