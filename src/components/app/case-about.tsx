"use client";

// The case page's "What this case is about" (from the record, with the
// person's own words under it) and "What you can do now".

import { useEffect, useState } from "react";
import Link from "next/link";
import { Bell, CalendarDays, Lightbulb, MapPin, MessageCircle, NotebookPen } from "lucide-react";
import type { Lang } from "@/core/domain/types";
import { ABOUT_WORDS } from "@/core/i18n/about-words";
import { OPEN_FILE_EVENT } from "@/components/app/case-top-actions";

export function CaseAbout({ lang, cnr, lines, story: initial, canWrite }: { lang: Lang; cnr: string; lines: string[]; story?: string; canWrite: boolean }) {
  const w = ABOUT_WORDS[lang];
  const [story, setStory] = useState(initial ?? "");
  const [draft, setDraft] = useState<string | null>(null);
  const [state, setState] = useState<"idle" | "saving" | "saved" | "failed">("idle");
  // Saved by voice ("in my words, ..."): shown at once.
  useEffect(() => {
    const show = (e: Event) => {
      const text = (e as CustomEvent<string>).detail;
      if (typeof text !== "string") return;
      setStory(text);
      setState("saved");
      setTimeout(() => setState((s) => (s === "saved" ? "idle" : s)), 2500);
    };
    window.addEventListener("tareekh:story", show);
    return () => window.removeEventListener("tareekh:story", show);
  }, []);

  const save = async () => {
    if (draft === null) return;
    setState("saving");
    const res = await fetch(`/api/v1/cases/${encodeURIComponent(cnr)}/story`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: draft }),
    }).catch(() => null);
    if (!res?.ok) return setState("failed");
    const out = (await res.json()) as { text: string };
    setStory(out.text);
    setDraft(null);
    setState("saved");
    setTimeout(() => setState((s) => (s === "saved" ? "idle" : s)), 2500);
  };

  return (
    <section className="enter overflow-hidden rounded-2xl border bg-sheet" aria-labelledby="about-title">
      <div className="flex min-h-12 items-center border-b border-rule px-5 sm:px-7">
        <h3 id="about-title" className="label">
          {w.title}
        </h3>
      </div>
      <div className="space-y-4 px-5 py-5 sm:px-7">
        {lines.length > 0 && (
          <div className="space-y-2 text-[1rem] leading-relaxed text-ink">
            {lines.map((line) => (
              <p key={line}>{line}</p>
            ))}
          </div>
        )}
        {canWrite && (
          <div className="rounded-xl border border-rule px-4 py-3.5">
            <div className="flex items-center justify-between gap-3">
              <h4 className="label flex items-center gap-1.5">
                <NotebookPen className="size-4" aria-hidden /> {w.storyTitle}
              </h4>
              {draft === null && story && (
                <button type="button" onClick={() => setDraft(story)} className="press rounded-md px-2 py-1 text-sm font-medium text-forest hover:bg-forest-soft">
                  {w.edit}
                </button>
              )}
            </div>
            {draft === null ? (
              story ? (
                <p className="mt-2 text-[1rem] leading-relaxed whitespace-pre-line text-ink [overflow-wrap:anywhere]">{story}</p>
              ) : (
                <div className="mt-2">
                  <p className="text-sm text-muted-foreground">{w.storyEmpty}</p>
                  <button type="button" onClick={() => setDraft("")} className="press mt-2 h-10 rounded-lg border px-3 text-sm font-medium text-forest hover:bg-forest-soft">
                    {w.write}
                  </button>
                </div>
              )
            ) : (
              <div className="mt-2">
                <p className="text-sm text-ink2">{w.storyHint}</p>
                <label htmlFor="story-text" className="sr-only">
                  {w.storyTitle}
                </label>
                <textarea
                  id="story-text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  maxLength={2000}
                  rows={5}
                  placeholder={w.storyPlaceholder}
                  className="mt-2 w-full rounded-lg border bg-paper px-3 py-2 text-[1rem] leading-relaxed text-ink focus-visible:ring-2 focus-visible:ring-forest focus-visible:outline-none"
                />
                <div className="mt-2 flex gap-2">
                  <button type="button" onClick={() => void save()} disabled={state === "saving"} className="press h-10 rounded-lg bg-ink px-4 text-sm font-semibold text-paper hover:bg-ink/90 disabled:opacity-60">
                    {w.save}
                  </button>
                  <button type="button" onClick={() => setDraft(null)} className="press h-10 rounded-lg px-3 text-sm font-medium text-ink2 hover:bg-ink/5">
                    {w.cancel}
                  </button>
                </div>
              </div>
            )}
            <p role="status" className="mt-1 text-sm text-forest">
              {state === "saved" ? w.saved : state === "failed" ? w.failed : ""}
            </p>
          </div>
        )}
      </div>
    </section>
  );
}

/**
 * The top of the case page: the next date, where, what happens, and what to
 * do about it, with one button to be reminded. A first-time visitor needs
 * nothing below it; the tabs hold the rest.
 */
export function CaseAdvice({
  lang,
  cnr,
  text,
  next,
  court,
  canRemind,
  labels,
}: {
  lang: Lang;
  cnr: string;
  text: string;
  next?: { label: string; weekday: string; relative: string; what: string };
  court?: string;
  canRemind?: boolean;
  labels: { nextDate: string; remind: string };
}) {
  const w = ABOUT_WORDS[lang];
  return (
    <section className="enter overflow-hidden rounded-2xl border bg-sheet" aria-labelledby="advice-title">
      <div className="flex min-h-12 items-center border-b border-rule px-5 sm:px-7">
        <h2 id="advice-title" className="label flex items-center gap-1.5">
          <Lightbulb className="size-4 text-forest" aria-hidden /> {w.adviceTitle}
        </h2>
      </div>
      <div className="grid gap-5 px-5 py-5 sm:px-7 md:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] md:gap-8">
        {next && (
          <div className="min-w-0">
            <p className="label flex items-center gap-1.5 text-forest">
              <CalendarDays className="size-3.5" aria-hidden /> {labels.nextDate}
            </p>
            <p className="display mt-1.5 text-[2rem] leading-none text-ink">{next.label}</p>
            <p className="mt-1.5 text-sm text-ink2">
              {next.weekday} · {next.relative}
            </p>
            {court && (
              <p className="mt-2 flex items-start gap-1.5 text-sm text-ink2">
                <MapPin className="mt-0.5 size-3.5 shrink-0" aria-hidden /> <span className="min-w-0 [overflow-wrap:anywhere]">{court}</span>
              </p>
            )}
          </div>
        )}
        <div className="min-w-0">
          {next?.what && <p className="mb-2 font-semibold text-ink">{next.what}</p>}
          <p className="text-[1rem] leading-relaxed text-ink">{text}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {canRemind && (
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent(OPEN_FILE_EVENT, { detail: "remind" }))}
                className="press inline-flex h-10 items-center gap-1.5 rounded-lg bg-forest px-4 text-sm font-semibold text-on-forest hover:bg-forest/90"
              >
                <Bell className="size-4" aria-hidden /> {labels.remind}
              </button>
            )}
            <Link href={`/?case=${cnr}&lang=${lang}`} className="press inline-flex h-10 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium text-forest hover:bg-forest-soft">
              <MessageCircle className="size-4" aria-hidden /> {w.askMore}
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
