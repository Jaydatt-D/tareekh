"use client";

// My cases, as the diary's index: each case as a card (its CNR in the mono
// hand, its name in the serif, the next date at the foot), newest first, and
// beside them a month of the calendar with the hearing dates marked. The ones looked up on this phone, plus the
// person's case file on the server: cases found from Telegram once linked,
// and cases kept from a paper or a description (not checked with the court).

import { useEffect, useMemo, useRef, useState } from "react";
import { onLive } from "@/components/live-refresh";
import Link from "next/link";
import { BriefcaseBusiness, ChevronRight, FilePlus2, FolderOpen, LoaderCircle, LogOut, Mic, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { BrandMark } from "@/components/app/brand";
import { DocLang } from "@/components/app/doc-lang";
import { MonthCalendar } from "@/components/app/month-calendar";
import { onLangChange } from "@/components/app/app-lang";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { Lang } from "@/core/domain/types";
import { LANGS } from "@/core/i18n/languages";
import { ui } from "@/core/i18n/ui";
import { phrases } from "@/core/i18n/phrases";
import { displayCnr } from "@/core/cnr/cnr";
import { MORE } from "@/core/diary/words-more";
import { isOutcome } from "@/core/diary/overlay";
import { CASES_PAGE } from "@/core/i18n/case-page";
import { LAWYER_WORDS } from "@/core/i18n/lawyer-words";
import { relativeDay } from "@/core/speech/format";
import { datePassed, forgetCase, keepCases, recentCases, type RecentCase } from "@/components/app/recent-cases";
import { ACCOUNT_WORDS } from "@/core/i18n/account-words";
import { signOut } from "@/components/app/me";
import { MyCasesVoiceActions } from "@/components/voice/app-actions";
import { PageMicSlot } from "@/components/voice/page-mic";

type Detail = {
  step: number;
  steps: number;
  stageName: string;
  hearings: number;
  disposed?: { label?: string; nature?: string };
  waiting: number;
  update?: { lawyer: string; note: string; nextLabel?: string };
  /** The newest lawyer update they accepted. */
  accepted?: { on: string; note?: string; nextLabel?: string; stageName?: string };
};
/** An accepted update in a line: their lawyer's words, else the new date and stage. */
function acceptedLine(a: NonNullable<Detail["accepted"]>, nextWord: string): string {
  if (a.note) return `“${a.note}”`;
  return [a.stageName, a.nextLabel && `${nextWord}: ${a.nextLabel}`].filter(Boolean).join(" · ");
}

type Row = RecentCase & { kept?: "paper" | "said"; opens?: boolean; detail?: Detail };
type ServerCase = { cnr: string; title: string; court?: string; nextDate?: string; source: "court" | "paper" | "said"; lookedUpAt: string; opens?: boolean; detail?: Detail };

/**
 * The account's list on the server is the real one: what this phone kept
 * shows first, then the server's list replaces it (a case removed on another
 * phone goes here too). Only the language each case was looked up in comes
 * from this phone.
 */
function fromServer(local: RecentCase[], server: ServerCase[]): Row[] {
  const fallback = local[0]?.lang ?? "hi";
  const langOf = new Map(local.map((c) => [c.cnr, c.lang]));
  return server
    .map((s): Row => ({
      cnr: s.cnr,
      title: s.title,
      court: s.court ?? "",
      nextDate: s.nextDate ?? undefined,
      lang: langOf.get(s.cnr) ?? fallback,
      sample: false,
      savedAt: s.lookedUpAt,
      ...(s.source !== "court" ? { kept: s.source, opens: s.opens } : {}),
      ...(s.detail ? { detail: s.detail } : {}),
    }))
    .sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}

export function MyCases() {
  const [list, setList] = useState<Row[] | null>(null);
  const [leaving, setLeaving] = useState<string[]>([]);
  // Being removed on the server right now (the button waits).
  const [removing, setRemoving] = useState<string[]>([]);
  // Removed while this page is open: never shown again, whatever arrives later.
  const gone = useRef(new Set<string>());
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
    // The server copy, worded in the chosen language (stage names, dates).
    const load = (want: string) =>
      fetch(`/api/v1/cases/mine?lang=${want}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((b: { cases: ServerCase[] } | null) => {
          // No answer (offline, a failure): what this phone kept stays on screen.
          if (!live || !b) return;
          const rows = fromServer(recentCases(), b.cases.filter((s) => !gone.current.has(s.cnr)));
          setList(rows);
          keepCases(rows);
        })
        .catch(() => undefined)
        .finally(() => {
          if (live) setSyncing(false);
        });
    void load(saved && saved in LANGS ? saved : (recentCases()[0]?.lang ?? "hi"));
    // The language changed from the sidebar or header: the page follows.
    const stop = onLangChange((next) => {
      setChosen(next);
      if (next) {
        setSyncing(true);
        void load(next);
      }
    });
    // Changed elsewhere (a lawyer's update, one accepted on another device): load again.
    const stopLive = onLive(() => void load(localStorage.getItem("tareekh.lang") ?? recentCases()[0]?.lang ?? "hi"));
    return () => {
      live = false;
      stop();
      stopLive();
    };
  }, []);
  // The chosen language; on Automatic, the language of the latest lookup.
  const lang: Lang = chosen ?? list?.[0]?.lang ?? "hi";
  const l = ui(lang);
  const cw = CASES_PAGE[lang];
  const bcp47 = LANGS[lang].bcp47;
  const closed = (list ?? []).filter((c) => c.detail?.disposed);
  const active = (list ?? []).filter((c) => !c.detail?.disposed);
  // For the page mic: "open the case against Sharma".
  const spoken = useMemo(() => (list ?? []).map((c) => ({ cnr: c.cnr, title: c.title, href: c.kept && !c.opens ? "/" : `/case/${c.cnr}?lang=${chosen ?? c.lang}` })), [list, chosen]);
  // The nearest date still ahead, across the active cases.
  const upcoming = today ? active.filter((c) => c.nextDate && !datePassed(c.nextDate, today)).sort((a, b) => a.nextDate!.localeCompare(b.nextDate!)) : [];
  const soonest = upcoming[0];
  const hearingsSoFar = active.reduce((n, c) => n + (c.detail?.hearings ?? 0), 0);
  const waiting = (list ?? []).reduce((n, c) => n + (c.detail?.waiting ?? 0), 0);
  const update = (list ?? []).find((c) => c.detail?.update);
  // Nothing waiting: the update they accepted last, marked as added.
  const accepted = update
    ? undefined
    : (list ?? []).filter((c) => c.detail?.accepted).sort((a, b) => b.detail!.accepted!.on.localeCompare(a.detail!.accepted!.on))[0];
  const fmtShort = (iso: string) => new Intl.DateTimeFormat(bcp47, { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Kolkata" }).format(new Date(`${iso}T00:00:00+05:30`));

  const remove = async (c: Row) => {
    setRemoving((r) => [...r, c.cnr]);
    const res = await fetch("/api/v1/cases/mine", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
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

  return (
    <div lang={lang}>
      {list && <DocLang lang={lang} />}
      <MyCasesVoiceActions lang={lang} cases={spoken} />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="label tnum h-4">{list && list.length > 0 ? cw.counts(active.length, closed.length) : ""}</p>
          <div className="mt-2 flex items-center gap-3"><h1 className="min-w-0 display text-[2.75rem] leading-none text-ink sm:text-[3.5rem]">{l.myCases}</h1><PageMicSlot /></div>
          {list && list.length > 0 && <p className="mt-2.5 max-w-2xl text-[0.95rem] text-ink2">{cw.saved}</p>}
          <p role="status" className="mt-1 flex h-5 items-center gap-1.5 text-sm text-ink2">
            {list && syncing && (
              <span className="enter inline-flex items-center gap-1.5">
                <LoaderCircle className="size-3.5 animate-spin" aria-hidden /> {l.syncing}
              </span>
            )}
          </p>
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          {/* A shared phone: the next person signs in to their own account. */}
          <Button variant="ghost" onClick={() => void signOut()} className="h-10 rounded-lg px-3 text-ink/80">
            <LogOut aria-hidden /> {ACCOUNT_WORDS[lang].signOut}
          </Button>
          <Button asChild variant="outline" className="h-10 rounded-lg bg-sheet px-4">
            <Link href="/">
              <Plus aria-hidden /> {l.newQuestion}
            </Link>
          </Button>
          <Button asChild className="h-10 rounded-lg bg-forest px-4 text-on-forest hover:bg-forest/90">
            <Link href={`/cases/add?lang=${lang}`}>
              <FilePlus2 aria-hidden /> {MORE[lang].addCta}
            </Link>
          </Button>
        </div>
      </div>


      {/* The four numbers that matter across every case. */}
      {list && list.length > 0 && (
        <dl className="enter tnum mt-6 grid grid-cols-2 divide-rule overflow-hidden rounded-2xl border bg-sheet lg:grid-cols-4 lg:divide-x [&>div]:border-rule max-lg:[&>div:nth-child(-n+2)]:border-b max-lg:[&>div:nth-child(odd)]:border-r">
          <Stat label={l.nextDate} value={soonest ? relativeDay(soonest.nextDate!, lang) : cw.noDate} note={soonest ? `${fmtShort(soonest.nextDate!)} · ${soonest.title}` : undefined} tone={soonest ? "marigold" : undefined} />
          <Stat label={cw.hearingsSoFar} value={String(hearingsSoFar)} note={cw.inActive} />
          <Stat label={cw.activeCases} value={String(active.length)} note={cw.closedN(closed.length)} />
          <Stat label={cw.waitingForYou} value={String(waiting)} note={waiting > 0 ? cw.lawyerUpdates : cw.nothingWaiting} tone={waiting > 0 ? "forest" : undefined} />
        </dl>
      )}

      {!list ? (
        <div className="mt-6 grid gap-4 sm:grid-cols-2" aria-hidden>
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-44 rounded-2xl" />
          ))}
        </div>
      ) : list.length === 0 ? (
        <div className="mt-6 flex flex-col items-center rounded-2xl border border-dashed px-6 py-12 text-center">
          <span className="grid size-14 place-items-center rounded-full bg-forest-soft text-forest">
            <FolderOpen className="size-7" aria-hidden />
          </span>
          <p className="display mt-4 max-w-sm text-[1.6rem] leading-tight text-ink">{l.emptyCases}</p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Button asChild className="h-11 rounded-lg bg-forest px-5 text-on-forest hover:bg-forest/90">
              <Link href="/">
                <Mic aria-hidden /> {l.tapToSpeak}
              </Link>
            </Button>
            <Button asChild variant="outline" className="h-11 rounded-lg bg-sheet px-5">
              <Link href={`/cases/add?lang=${lang}`}>
                <FilePlus2 aria-hidden /> {MORE[lang].addCta}
              </Link>
            </Button>
          </div>
        </div>
      ) : (
        <div className="mt-6 grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_19rem]">
          <ul className="grid gap-4 sm:grid-cols-2">
            {list.map((c, i) => {
              const cl = l;
              const days = c.nextDate && today ? Math.round((Date.parse(c.nextDate) - Date.parse(today)) / 86_400_000) : undefined;
              // A saved date that is already over is not the next date: shown greyed, to check again.
              const passed = datePassed(c.nextDate, today);
              const soon = !passed && days !== undefined && days >= 0 && days <= 7;
              const when = c.nextDate ? new Intl.DateTimeFormat(LANGS[lang].bcp47, { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Kolkata" }).format(new Date(`${c.nextDate}T00:00:00+05:30`)) : undefined;
              return (
                // A removed case folds away and the rest close the gap smoothly.
                <li key={c.cnr} className="expand enter" data-open={!leaving.includes(c.cnr)} style={{ transitionDelay: `${Math.min(i, 6) * 40}ms` }}>
                  <div className="group relative flex h-full min-w-0 flex-col rounded-2xl border bg-sheet p-5 transition-[border-color,box-shadow,scale] duration-300 hover:border-forest/40 hover:shadow-soft has-[a:active]:scale-[0.985] motion-reduce:has-[a:active]:scale-100">
                    <div className="flex items-start justify-between gap-3 pr-9">
                      {c.kept ? (
                        <span className="label truncate">{c.kept === "paper" ? cl.fromPaper : cl.asTold}</span>
                      ) : (
                        <span className="label tnum truncate">CNR {displayCnr(c.cnr)}</span>
                      )}
                    </div>
                    {/* The whole card opens the case. The press shrinks the card, never the link:
                        a transform on the link would shrink its card-wide click area to the name. */}
                    <Link
                      // A case kept before it could be opened as a page opens the conversation instead.
                      href={c.kept && !c.opens ? "/" : `/case/${c.cnr}?lang=${chosen ?? c.lang}`}
                      className="mt-2 block min-w-0 rounded-lg outline-none after:absolute after:inset-0 after:rounded-2xl focus-visible:after:ring-2 focus-visible:after:ring-forest"
                    >
                      <span lang={c.lang} className="display block truncate text-[1.85rem] leading-tight text-ink">
                        {c.title}
                      </span>
                      <span lang={c.lang} className="mt-1 block truncate text-[0.95rem] text-ink2">
                        {c.court}
                      </span>
                    </Link>
                    {c.detail && (
                      <p className="mt-3 flex items-center gap-2">
                        <span className="flex gap-0.5" aria-hidden>
                          {Array.from({ length: c.detail.steps }, (_, k) => (
                            <span key={k} className={cn("h-1.5 w-4 rounded-full", c.detail!.disposed || k < c.detail!.step - 1 ? "bg-forest" : k === c.detail!.step - 1 ? "bg-marigold" : "bg-ledger")} />
                          ))}
                        </span>
                        <span className="label tnum truncate">
                          {c.detail.disposed ? l.disposedOn : `${l.stepOf(c.detail.step, c.detail.steps)} · ${c.detail.stageName}`}
                        </span>
                        {c.detail.waiting > 0 && (
                          <span className="ml-auto inline-flex shrink-0 items-center gap-1 rounded-full bg-forest-soft px-2 py-0.5 text-xs font-medium text-forest">
                            <BriefcaseBusiness className="size-3" aria-hidden /> {c.detail.waiting}
                          </span>
                        )}
                      </p>
                    )}
                    {c.detail?.accepted && (c.detail.accepted.note || c.detail.accepted.nextLabel || c.detail.accepted.stageName) && (
                      <p className="mt-2 flex items-start gap-1.5 text-[0.8125rem] text-forest">
                        <BriefcaseBusiness className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                        <span className="line-clamp-2">{acceptedLine(c.detail.accepted, l.nextDate)}</span>
                      </p>
                    )}
                    <div className="mt-auto flex items-center justify-between gap-3 border-t border-rule pt-3.5 [margin-top:max(1rem,auto)]">
                      <span className="flex min-w-0 items-center gap-2 text-[0.95rem] font-medium text-ink">
                        {c.detail?.disposed ? (
                          <span className="tnum truncate text-forest">
                            {c.detail.disposed.nature && isOutcome(c.detail.disposed.nature) ? MORE[lang].outcomes[c.detail.disposed.nature] : l.disposedOn}
                            {c.detail.disposed.label ? ` · ${c.detail.disposed.label}` : ""}
                          </span>
                        ) : when ? (
                          <span className={cn("tnum truncate", passed && "text-ink2 line-through decoration-ink2/40")}>
                            {cl.nextDate}: {when}
                          </span>
                        ) : (
                          <span className="text-ink2">—</span>
                        )}
                        {soon && !c.detail?.disposed && <span className="stamp-mark stamp-land shrink-0 text-[0.625rem]">{days === 0 ? "•" : `${days}d`}</span>}
                        {passed && <Pill tone="amber">{cl.datePassed}</Pill>}
                      </span>
                      <ChevronRight className="size-5 shrink-0 text-ink2 transition-transform group-hover:translate-x-0.5" aria-hidden />
                    </div>
                    <button
                      type="button"
                      aria-label={`${cl.remove}: ${c.title}`}
                      disabled={removing.includes(c.cnr) || leaving.includes(c.cnr)}
                      onClick={() => void remove(c)}
                      className="press absolute top-3 right-3 z-[1] grid size-9 place-items-center rounded-lg text-ink2 opacity-70 hover:bg-verm-soft hover:text-verm hover:opacity-100 disabled:opacity-40"
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </button>
                  </div>
                </li>
              );
            })}
            <li>
              <Link
                href={`/cases/add?lang=${lang}`}
                className="press flex h-full min-h-44 flex-col items-center justify-center rounded-2xl border border-dashed border-rule p-5 text-center hover:border-forest/50 hover:bg-sheet/60"
              >
                <span className="grid size-11 place-items-center rounded-full bg-forest-soft text-forest">
                  <Plus className="size-5" aria-hidden />
                </span>
                <span className="display mt-3 text-[1.5rem] leading-tight text-ink">{MORE[lang].addCta}</span>
              </Link>
            </li>
          </ul>
          <div className="space-y-5 lg:sticky lg:top-6">
            <MonthCalendar
              dates={upcoming.map((c) => ({ date: c.nextDate!, title: c.title, court: c.court, href: c.kept && !c.opens ? undefined : `/case/${c.cnr}?lang=${chosen ?? c.lang}` }))}
              today={today}
              bcp47={bcp47}
            />
            {/* Nothing waiting: the last update they accepted, now on their case. */}
            {accepted?.detail?.accepted && (
              <section className="enter rounded-2xl border bg-sheet p-5" aria-labelledby="lawyer-accepted">
                <h2 id="lawyer-accepted" className="label flex items-center gap-1.5 text-forest">
                  <BriefcaseBusiness className="size-3.5" aria-hidden /> {LAWYER_WORDS[lang].added}
                </h2>
                <p className="mt-3 truncate text-sm text-ink2">{accepted.title}</p>
                <p className="display mt-2 text-[1.25rem] leading-snug text-ink">{acceptedLine(accepted.detail.accepted, l.nextDate)}</p>
                <Button asChild variant="outline" className="mt-4 h-10 rounded-full px-4">
                  <Link href={`/case/${accepted.cnr}?lang=${lang}&tab=lawyer`}>{cw.seeIt}</Link>
                </Button>
              </section>
            )}
            {/* The newest update a lawyer sent, waiting for the person's yes. */}
            {update?.detail?.update && (
              <section className="enter rounded-2xl border bg-sheet p-5" aria-labelledby="lawyer-update">
                <h2 id="lawyer-update" className="label flex items-center gap-1.5">
                  <span className="live-dot size-1.5 rounded-full bg-forest" aria-hidden /> {cw.updateFromLawyer}
                </h2>
                <p className="mt-3 truncate text-sm text-ink2">
                  {update.detail.update.lawyer} · {update.title}
                </p>
                {(update.detail.update.note || update.detail.update.nextLabel) && (
                  <p className="display mt-2 text-[1.25rem] leading-snug text-ink">
                    {update.detail.update.note ? `“${update.detail.update.note}”` : `${l.nextDate}: ${update.detail.update.nextLabel}`}
                  </p>
                )}
                <Button asChild className="mt-4 h-10 rounded-full bg-forest px-4 text-on-forest hover:bg-forest/90">
                  <Link href={`/case/${update.cnr}?lang=${lang}&tab=lawyer`}>
                    <BriefcaseBusiness aria-hidden /> {cw.seeIt}
                  </Link>
                </Button>
                <p className="mt-3 text-xs text-muted-foreground">{cw.untilAccept}</p>
              </section>
            )}
          </div>
        </div>
      )}
      <p className="label mt-8 flex items-center justify-center gap-2">
        <BrandMark className="size-4" /> {l.tagline}
      </p>
    </div>
  );
}

function Stat({ label, value, note, tone }: { label: string; value: string; note?: string; tone?: "marigold" | "forest" }) {
  return (
    <div className="min-w-0 px-5 py-4">
      <dt className="label truncate">{label}</dt>
      <dd className={cn("display mt-1.5 truncate text-[2rem] leading-none", tone === "forest" ? "text-forest" : "text-ink")}>
        {tone === "marigold" && <span className="mr-2 inline-block size-2.5 rounded-full bg-marigold align-middle" aria-hidden />}
        {value}
      </dd>
      {note && <dd className="mt-2 truncate text-xs text-ink2">{note}</dd>}
    </div>
  );
}

function Pill({ tone, children }: { tone: "amber"; children: React.ReactNode }) {
  return <span className={tone === "amber" ? "inline-flex shrink-0 rounded-full bg-marigold px-2 py-0.5 font-mono text-[0.625rem] text-on-marigold uppercase" : ""}>{children}</span>;
}
