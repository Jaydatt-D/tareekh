"use client";

// Before the first question: the diary opened at today. Today's date in the
// mono hand, the greeting set large in the serif, one Listen button for people
// who can't read it, and a few numbered things to try asking. Speaking, a photo
// and typing all live in the input bar below (its mic introduces itself).

import { useSyncExternalStore } from "react";
import { ArrowRight, Bell, CalendarDays, FileText, Mic, Volume2, X } from "lucide-react";
import type { Lang } from "@/core/domain/types";
import { LANGS } from "@/core/i18n/languages";
import { ui } from "@/core/i18n/ui";
import { ASK, partOfDay } from "@/core/i18n/ask-words";
import { UX_WORDS } from "@/core/i18n/ux-words";

const INTRO_DONE = "tareekh.intro.done";
const introListeners = new Set<() => void>();
function useIntroDone(): [boolean, () => void] {
  const done = useSyncExternalStore(
    (f) => {
      introListeners.add(f);
      return () => introListeners.delete(f);
    },
    () => {
      try {
        return localStorage.getItem(INTRO_DONE) === "1";
      } catch {
        return true;
      }
    },
    // Not on the server: it appears after load, only for a first visit.
    () => true,
  );
  const finish = () => {
    try {
      localStorage.setItem(INTRO_DONE, "1");
    } catch {
      // Private mode: shown again next time.
    }
    introListeners.forEach((f) => f());
  };
  return [done, finish];
}

const STEP_ICONS = [Mic, CalendarDays, Bell];

/** The first visit only: what Tareekh does, in three steps, then never again. */
function Intro({ lang }: { lang: Lang }) {
  const [done, finish] = useIntroDone();
  if (done) return null;
  const w = UX_WORDS[lang].intro;
  return (
    <section aria-labelledby="intro-title" lang={lang} className="enter mb-8 rounded-2xl border bg-sheet p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <h2 id="intro-title" className="label text-forest">
          {w.title}
        </h2>
        <button type="button" onClick={finish} aria-label={w.done} className="press -mt-1.5 -mr-1.5 grid size-9 place-items-center rounded-lg text-ink2 hover:bg-ink/5 hover:text-ink">
          <X className="size-4" aria-hidden />
        </button>
      </div>
      <ol className="mt-4 grid gap-4 sm:grid-cols-3">
        {w.steps.map(([title, line], i) => {
          const Icon = STEP_ICONS[i] ?? Mic;
          return (
            <li key={title} className="flex gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-forest-soft text-forest" aria-hidden>
                <Icon className="size-5" />
              </span>
              <span className="min-w-0">
                <span className="block font-semibold text-ink">
                  <span className="tnum font-mono text-xs text-forest">{i + 1}.</span> {title}
                </span>
                <span className="mt-0.5 block text-[0.9375rem] leading-snug text-ink2">{line}</span>
              </span>
            </li>
          );
        })}
      </ol>
      <button type="button" onClick={finish} className="press mt-5 inline-flex h-10 items-center rounded-lg bg-forest px-4 text-sm font-semibold text-on-forest hover:bg-forest/90">
        {w.done}
      </button>
    </section>
  );
}

export function Welcome({
  greeting,
  lang,
  demo,
  onListen,
  onTry,
  onSampleOrder,
}: {
  greeting?: { text: string; lang: Lang };
  lang: Lang;
  demo: { lang: Lang; text: string }[];
  onListen: () => void;
  onTry: (d: { lang: Lang; text: string }) => void;
  onSampleOrder: () => void;
}) {
  const l = ui(lang);
  const a = ASK[lang];
  const now = new Date();
  // The chosen language's examples first, then English, then the rest;
  // three keeps it calm.
  const rank = (d: { lang: Lang }) => (d.lang === lang ? 0 : d.lang === "en" ? 1 : 2);
  const shown = [...demo].sort((a, b) => rank(a) - rank(b)).slice(0, 3);
  const today = new Intl.DateTimeFormat(LANGS[lang].bcp47, { weekday: "long", day: "numeric", month: "short", timeZone: "Asia/Kolkata" }).format(now);
  return (
    <div className="flex flex-col pt-[6vh] pb-6 sm:pt-[10vh]">
      <Intro lang={lang} />
      <p className="label text-forest" suppressHydrationWarning>
        {today} · {a.greet[partOfDay(now)]}
      </p>
      <p lang={greeting?.lang} className="display mt-4 max-w-[18ch] text-[2.5rem] leading-[1.02] text-balance text-ink sm:text-[3.75rem]">
        {greeting?.text ?? " "}
      </p>
      <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2">
        <p className="text-[1rem] text-ink2">{l.voiceOnlyHint}</p>
        <button type="button" onClick={onListen} disabled={!greeting} className="press inline-flex h-10 items-center gap-2 rounded-lg border bg-sheet px-4 text-sm font-medium text-ink hover:border-forest/40 disabled:opacity-0">
          <Volume2 className="size-4" aria-hidden /> {l.listen}
        </button>
      </div>

      <div className="mt-10 w-full">
        <h2 className="label mb-3">{l.tryDemo}</h2>
        <ul className="grid gap-3 sm:grid-cols-3">
          {shown.map((d, i) => (
            <li key={d.text} className="enter" style={{ transitionDelay: `${i * 40}ms` }}>
              <button
                type="button"
                lang={d.lang}
                onClick={() => onTry(d)}
                className="press group flex h-full min-h-14 w-full flex-col gap-3 rounded-2xl border bg-sheet px-4 py-3.5 text-left hover:border-forest/40 sm:min-h-36 sm:px-5 sm:py-4"
              >
                <span className="font-mono text-xs text-forest tnum" aria-hidden>
                  {String(i + 1).padStart(2, "0")}
                </span>
                <span className="line-clamp-3 text-[1.0625rem] leading-snug text-ink">“{d.text}”</span>
                <ArrowRight className="mt-auto ml-auto hidden size-4 text-ink2 transition-transform duration-220 group-hover:translate-x-0.5 sm:block" aria-hidden />
              </button>
            </li>
          ))}
          <li className="sm:col-span-3">
            <button type="button" onClick={onSampleOrder} className="press flex min-h-14 w-full items-center gap-3 rounded-2xl border border-dashed bg-transparent px-4 py-3 text-left hover:border-forest/50 sm:px-5">
              <FileText className="size-4 shrink-0 text-forest" aria-hidden />
              <span className="text-[0.98rem] text-ink">{l.sampleOrder}</span>
            </button>
          </li>
        </ul>
      </div>
    </div>
  );
}
