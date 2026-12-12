"use client";

// Before the first question: the diary opened at today. Today's date in the
// mono hand, the greeting set large in the serif, one Listen button for people
// who can't read it, and a few numbered things to try asking.

import { ArrowRight, Camera, FileText, Keyboard, Mic, Volume2 } from "lucide-react";
import type { Lang } from "@/core/domain/types";
import { LANGS } from "@/core/i18n/languages";
import { ui } from "@/core/i18n/ui";
import { ASK, partOfDay } from "@/core/i18n/ask-words";
import { LANG_CODES } from "@/core/domain/types";

export function Welcome({
  greeting,
  lang,
  demo,
  onListen,
  onTry,
  onSampleOrder,
  onMic,
  onPhoto,
  onType,
}: {
  greeting?: { text: string; lang: Lang };
  lang: Lang;
  demo: { lang: Lang; text: string }[];
  onListen: () => void;
  onTry: (d: { lang: Lang; text: string }) => void;
  onSampleOrder: () => void;
  onMic: () => void;
  onPhoto: () => void;
  onType: () => void;
}) {
  const l = ui(lang);
  const a = ASK[lang];
  const now = new Date();
  // A few of the languages it hears, the person's own first.
  const heard = [lang, ...LANG_CODES.filter((c) => c !== lang && c !== "en")].slice(0, 4).map((c) => LANGS[c].native);
  // The chosen language's examples first, then English, then the rest;
  // three keeps it calm.
  const rank = (d: { lang: Lang }) => (d.lang === lang ? 0 : d.lang === "en" ? 1 : 2);
  const shown = [...demo].sort((a, b) => rank(a) - rank(b)).slice(0, 3);
  const today = new Intl.DateTimeFormat(LANGS[lang].bcp47, { weekday: "long", day: "numeric", month: "short", timeZone: "Asia/Kolkata" }).format(now);
  return (
    <div className="flex flex-col pt-[6vh] pb-6 sm:pt-[10vh]">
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

      {/* The one thing to do: tap and speak. Or a photo of a paper, or typing. */}
      <div className="mt-10 flex flex-col items-start gap-4 sm:flex-row sm:items-center">
        <button
          type="button"
          onClick={onMic}
          className="press group inline-flex items-center gap-4 rounded-full bg-forest py-2.5 pr-6 pl-2.5 text-left text-on-forest shadow-soft hover:bg-forest/90"
        >
          <span className="relative grid size-14 place-items-center rounded-full bg-on-forest/15">
            <span aria-hidden className="absolute inset-0 rounded-full bg-on-forest/10 motion-safe:animate-ping [animation-duration:2.4s]" />
            <Mic className="size-6" aria-hidden />
          </span>
          <span className="text-[1.0625rem] font-semibold">{a.tapSpeak}</span>
        </button>
        <div className="flex gap-2">
          <button type="button" onClick={onPhoto} className="press inline-flex h-11 items-center gap-2 rounded-full border bg-sheet px-4 text-sm font-medium text-ink hover:border-forest/40">
            <Camera className="size-4" aria-hidden /> {l.photo}
          </button>
          <button type="button" onClick={onType} className="press inline-flex h-11 items-center gap-2 rounded-full border bg-sheet px-4 text-sm font-medium text-ink hover:border-forest/40">
            <Keyboard className="size-4" aria-hidden /> {a.type}
          </button>
        </div>
      </div>
      <p className="label mt-3 hidden lg:block">
        {a.holdSpace} · {heard.join(" · ")} · …
      </p>

      <div className="mt-12 w-full">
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
