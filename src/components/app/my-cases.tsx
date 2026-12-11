"use client";

// My cases: each case as a row led by the same date tile the conversation
// uses, newest first. The ones looked up on this phone, plus the
// person's case file on the server: cases found from Telegram once linked,
// and cases kept from a paper or a description (not checked with the court).

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronRight, FilePlus2, FolderOpen, LoaderCircle, Mic, Plus, Trash2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { BrandMark } from "@/components/app/brand";
import { DocLang } from "@/components/app/doc-lang";
import { DateTile } from "@/components/app/date-tile";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { Lang } from "@/core/domain/types";
import { LANGS } from "@/core/i18n/languages";
import { ui } from "@/core/i18n/ui";
import { phrases } from "@/core/i18n/phrases";
import { displayCnr } from "@/core/cnr/cnr";
import { MORE } from "@/core/diary/words-more";
import { datePassed, forgetAllCases, forgetCase, recentCases, type RecentCase } from "@/components/app/recent-cases";
import { newSession, sessionId } from "@/components/app/session";

type Row = RecentCase & { kept?: "paper" | "said"; opens?: boolean };
type ServerCase = { cnr: string; title: string; court?: string; nextDate?: string; source: "court" | "paper" | "said"; lookedUpAt: string; opens?: boolean };

function merge(local: RecentCase[], server: ServerCase[]): Row[] {
  const lang = local[0]?.lang ?? "hi";
  const byCnr = new Map<string, Row>(local.map((c) => [c.cnr, c]));
  for (const s of server) {
    const seen = byCnr.get(s.cnr);
    // The server's next date follows the person's own updates (moved, none, decided): it wins.
    if (seen) {
      byCnr.set(s.cnr, { ...seen, nextDate: s.nextDate ?? undefined });
      continue;
    }
    byCnr.set(s.cnr, { cnr: s.cnr, title: s.title, court: s.court ?? "", nextDate: s.nextDate, lang, sample: false, savedAt: s.lookedUpAt, ...(s.source !== "court" ? { kept: s.source, opens: s.opens } : {}) });
  }
  return [...byCnr.values()].sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}

export function MyCases() {
  const [list, setList] = useState<Row[] | null>(null);
  const [leaving, setLeaving] = useState<string[]>([]);
  // Being removed on the server right now (the button waits).
  const [removing, setRemoving] = useState<string[]>([]);
  // Removed while this page is open: never shown again, whatever arrives later.
  const gone = useRef(new Set<string>());
  // A shared phone: "New person" asks once before starting fresh.
  const [asking, setAsking] = useState(false);
  const newPersonButton = useRef<HTMLButtonElement>(null);
  // Today in India, for "tomorrow" highlighting; set after hydration.
  const [today, setToday] = useState("");
  // The language the person picked on the home screen (none: Automatic).
  const [chosen, setChosen] = useState<Lang | null>(null);
  // The server copy is on its way: the saved list shows at once, with a quiet "Updating…".
  const [syncing, setSyncing] = useState(true);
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
        setList(merge(recentCases(), b.cases.filter((s) => !gone.current.has(s.cnr))));
      })
      .catch(() => undefined)
      .finally(() => {
        if (live) setSyncing(false);
      });
    return () => {
      live = false;
    };
  }, []);
  // The chosen language; on Automatic, the language of the latest lookup.
  const lang: Lang = chosen ?? list?.[0]?.lang ?? "hi";
  const l = ui(lang);

  const remove = async (c: Row) => {
    setRemoving((r) => [...r, c.cnr]);
    const res = await fetch("/api/v1/cases/mine", {
      method: "DELETE",
      headers: { "Content-Type": "application/json", "X-Session-Id": sessionId() },
      body: JSON.stringify({ cnr: c.cnr }),
    }).catch(() => null);
    setRemoving((r) => r.filter((x) => x !== c.cnr));
    // Not removed on the server (no connection, a failure): it stays, and the person is told.
    if (!res || res.status === 429 || res.status >= 500) {
      toast(!res ? l.offline : res.status === 429 ? phrases(lang).rateLimited : phrases(lang).error, { id: "remove" });
      return;
    }
    forgetCase(c.cnr);
    gone.current.add(c.cnr);
    setLeaving((x) => [...x, c.cnr]);
    toast(`${l.removed}: ${c.title}`);
    window.setTimeout(() => {
      setList((prev) => prev && prev.filter((x) => x.cnr !== c.cnr));
      setLeaving((x) => x.filter((y) => y !== c.cnr));
    }, 240);
  };

  // The next person on a shared phone starts with a new session and an empty list.
  const startFresh = () => {
    newSession();
    forgetAllCases();
    window.location.reload();
  };

  return (
    <div lang={lang}>
      {list && <DocLang lang={lang} />}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-[1.75rem] leading-tight font-semibold text-ink sm:text-[2rem]">{l.myCases}</h1>
          <p role="status" className="mt-1 flex h-5 items-center gap-1.5 text-sm text-muted-foreground">
            {list && syncing && (
              <span className="enter inline-flex items-center gap-1.5">
                <LoaderCircle className="size-3.5 animate-spin" aria-hidden /> {l.syncing}
              </span>
            )}
          </p>
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <Button asChild variant="outline" className="h-10 rounded-lg px-4">
            <Link href={`/cases/add?lang=${lang}`}>
              <FilePlus2 aria-hidden /> {MORE[lang].addCta}
            </Link>
          </Button>
          <Button asChild variant="outline" className="h-10 rounded-lg px-4">
            <Link href="/">
              <Plus aria-hidden /> {l.newQuestion}
            </Link>
          </Button>
        </div>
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
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Button asChild className="h-11 rounded-lg px-5">
              <Link href="/">
                <Mic aria-hidden /> {l.tapToSpeak}
              </Link>
            </Button>
            <Button asChild variant="outline" className="h-11 rounded-lg px-5">
              <Link href={`/cases/add?lang=${lang}`}>
                <FilePlus2 aria-hidden /> {MORE[lang].addCta}
              </Link>
            </Button>
          </div>
        </div>
      ) : (
        <ul className="mt-6 grid">
          {list.map((c) => {
            const cl = l;
            const days = c.nextDate && today ? Math.round((Date.parse(c.nextDate) - Date.parse(today)) / 86_400_000) : undefined;
            // A saved date that is already over is not the next date: shown greyed, to check again.
            const passed = datePassed(c.nextDate, today);
            return (
              // A removed case folds away and the rest close the gap smoothly.
              <li key={c.cnr} className="expand" data-open={!leaving.includes(c.cnr)}>
                <div className="pb-2.5">
                <div className="group flex min-w-0 items-center gap-1 rounded-xl border bg-card p-2.5 shadow-soft transition-colors duration-300 hover:border-stamp/40">
                <Link
                  // A case kept before it could be opened as a page opens the conversation instead.
                  href={c.kept && !c.opens ? "/" : `/case/${c.cnr}?lang=${chosen ?? c.lang}`}
                  className="press flex min-w-0 flex-1 items-center gap-3.5 rounded-lg pr-1"
                >
                  <DateTile date={c.nextDate} bcp47={LANGS[lang].bcp47} soon={!passed && days !== undefined && days >= 0 && days <= 1} className={passed ? "bg-muted text-muted-foreground" : undefined} />
                  <span className="min-w-0 flex-1">
                    <span lang={c.lang} className="block truncate text-[1.05rem] font-semibold text-ink">{c.title}</span>
                    <span lang={c.lang} className="block truncate text-sm text-muted-foreground">{c.court}</span>
                    <span className="mt-1 flex flex-wrap gap-1.5">
                      {c.kept ? (
                        <Pill tone="amber">{c.kept === "paper" ? cl.fromPaper : cl.asTold}</Pill>
                      ) : (
                        <span className="tnum truncate text-xs text-muted-foreground">CNR {displayCnr(c.cnr)}</span>
                      )}
                      {passed && <Pill tone="amber">{cl.datePassed}</Pill>}
                    </span>
                  </span>
                  <ChevronRight className="size-5 shrink-0 text-muted-foreground/60 transition-transform group-hover:translate-x-0.5" aria-hidden />
                </Link>
                <button
                  type="button"
                  aria-label={`${cl.remove}: ${c.title}`}
                  disabled={removing.includes(c.cnr) || leaving.includes(c.cnr)}
                  onClick={() => void remove(c)}
                  className="press grid size-10 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-tareekh/10 hover:text-tareekh disabled:opacity-50"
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
      {list && (
        // A family phone passed to someone else: their own, empty list (asked once, here, before it happens).
        <div className="mt-8 border-t pt-5">
          <Button ref={newPersonButton} variant="ghost" aria-expanded={asking} onClick={() => setAsking((a) => !a)} className="h-11 rounded-lg px-4 text-ink/80">
            <UserPlus aria-hidden /> {l.newPerson}
          </Button>
          {asking && (
            <div role="group" aria-label={l.newPerson} className="enter mt-2 rounded-xl border bg-card p-4 shadow-soft">
              <p className="text-[1rem] text-ink">{l.newPersonAsk}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button onClick={startFresh} className="h-11 rounded-lg px-5">
                  {l.newPersonYes}
                </Button>
                <Button
                  variant="ghost"
                  onClick={() => {
                    setAsking(false);
                    newPersonButton.current?.focus();
                  }}
                  className="h-11 rounded-lg px-5"
                >
                  {l.no}
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
      <p className="mt-8 flex items-center justify-center gap-2 text-xs text-muted-foreground">
        <BrandMark className="size-4" /> {l.tagline}
      </p>
    </div>
  );
}

function Pill({ tone, children }: { tone: "amber"; children: React.ReactNode }) {
  return <span className={tone === "amber" ? "inline-flex rounded-md bg-amber-soft px-2 py-0.5 text-xs font-semibold text-amber-ink" : ""}>{children}</span>;
}
