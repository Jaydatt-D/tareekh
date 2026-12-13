import Link from "next/link";
import { Building2, Briefcase, Info, Phone, Video } from "lucide-react";
import { ListenButton } from "@/components/app/case-actions";
import { PrintButton } from "@/components/pages/print-button";
import { DocLang } from "@/components/app/doc-lang";
import { Reveal } from "@/components/pages/reveal";
import { LANG_CODES } from "@/core/domain/types";
import { helpExtra, helpWords } from "@/core/i18n/help-words";
import { ui } from "@/core/i18n/ui";
import { LANGS } from "@/core/i18n/languages";
import type { Lang } from "@/core/domain/types";
import { cn } from "@/lib/utils";
import { PageMicSlot } from "@/components/voice/page-mic";

const WAY_ICONS = [Phone, Building2, Video];

// Free legal help, as a page of the diary: the number to call first in a
// forest card, the three ways to a free lawyer as numbered cards, what to
// carry as a checklist, and beside them who qualifies and the page in every
// language. Prerendered once per language (/help and /help/hi … /help/pa).
export function HelpView({ lang }: { lang: Lang }) {
  const w = helpWords(lang);
  const x = helpExtra(lang);
  const l = ui(lang);
  const spoken = [w.title, w.lead, w.callFirst, "15100.", w.callNote, w.waysTitle, ...w.ways.map((v) => `${v.title}. ${v.line}`), w.carryTitle, ...w.carry].join(" ");
  // Four languages in view and the rest one tap away, the current one always shown.
  const top: Lang[] = ["en", "hi", "mr", "ta"];
  if (!top.includes(lang)) top[3] = lang;
  const rest = LANG_CODES.filter((c) => !top.includes(c));

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-6 pb-20 sm:px-6 sm:pt-10 lg:px-10" lang={lang}>
      <DocLang lang={lang} />

      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <nav aria-label={w.title} className="label flex items-center gap-2">
          <span className="text-ink">{w.title}</span>
          <span aria-hidden>/</span>
          <span>{LANGS[lang].native}</span>
        </nav>
        <div className="flex items-center gap-2">
          <ListenButton text={spoken} lang={lang} quiet />
          <PrintButton label={x.print} />
        </div>
      </div>

      <p className="label">{x.eyebrow}</p>
      <div className="mt-3 flex items-center gap-3"><h1 className="min-w-0 display text-[3rem] leading-[0.95] text-ink sm:text-[4.5rem] lg:text-[5.25rem]">{w.title}</h1><PageMicSlot /></div>
      <p className="mt-5 max-w-2xl text-base leading-relaxed text-ink2 sm:text-lg">{w.lead}</p>

      <div className="mt-8 grid items-start gap-6 sm:mt-10 lg:grid-cols-[minmax(0,1fr)_19rem] lg:gap-8">
        <div className="min-w-0">
          {/* The one thing to do first: call 15100. */}
          <section aria-labelledby="call" className="relative min-w-0 overflow-hidden rounded-2xl bg-forest p-6 text-on-forest sm:p-8">
            <h2 id="call" className="text-base font-semibold">
              {w.callFirst}
            </h2>
            <div className="mt-1 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
              <p aria-hidden className="display tnum text-[5.5rem] leading-[0.9] sm:text-[8.5rem]">
                15100
              </p>
              <div className="flex flex-col items-start gap-2 sm:items-end">
                <a
                  href="tel:15100"
                  className="press inline-flex h-12 items-center gap-2.5 rounded-xl bg-marigold px-5 text-base font-semibold text-on-marigold hover:bg-marigold/90"
                >
                  <Phone className="size-5" aria-hidden />
                  <span>
                    {w.call} <span className="tnum">15100</span>
                  </span>
                </a>
                <span className="label text-on-forest/70">{x.daily}</span>
              </div>
            </div>
            <p className="mt-5 max-w-xl text-[0.95rem] leading-relaxed text-on-forest/85">{w.callNote}</p>
          </section>

          {/* Three ways, numbered: phone, in person, video call. */}
          <Reveal as="section" aria-labelledby="ways" className="mt-10 sm:mt-12">
            <h2 id="ways" className="display text-[2rem] leading-tight text-ink sm:text-[2.5rem]">
              {w.waysTitle}
            </h2>
            <ol className="mt-5 grid gap-4 md:grid-cols-3">
              {w.ways.map((way, i) => {
                const Icon = WAY_ICONS[i];
                const first = i === 0;
                return (
                  <li key={way.title} className="flex min-w-0 flex-col rounded-2xl border bg-sheet p-5">
                    <div className="flex items-center justify-between">
                      <span aria-hidden className={cn("tnum grid size-8 place-items-center rounded-full text-sm font-semibold", first ? "bg-marigold text-on-marigold" : "bg-ledger text-ink")}>
                        {i + 1}
                      </span>
                      <Icon className="size-5 text-forest" aria-hidden />
                    </div>
                    <h3 className="mt-4 text-lg leading-snug font-semibold text-ink">{way.title}</h3>
                    <p className="mt-1.5 text-[0.95rem] leading-relaxed text-ink2">{way.line}</p>
                    <p className={cn("label mt-auto inline-flex self-start rounded-md px-2 py-1 [margin-top:max(1rem,auto)]", first ? "bg-forest-soft text-forest" : "bg-ledger")}>{way.when}</p>
                  </li>
                );
              })}
            </ol>
          </Reveal>

          {/* What to carry */}
          <Reveal as="section" aria-labelledby="carry" className="mt-6 min-w-0 rounded-2xl border bg-sheet p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3 border-b border-rule pb-3">
              <h2 id="carry" className="flex items-center gap-2.5 text-lg font-semibold text-ink">
                <Briefcase className="size-5 text-ink2" aria-hidden /> {w.carryTitle}
              </h2>
              <span className="label tnum">{x.things(w.carry.length)}</span>
            </div>
            <ul className="divide-y divide-rule">
              {w.carry.map((item) => (
                <li key={item} className="flex items-center gap-3.5 py-3.5 last:pb-0">
                  <span aria-hidden className="size-5 shrink-0 rounded-[5px] border-2 border-ink2/50" />
                  <span className="min-w-0 text-base text-ink">{item}</span>
                </li>
              ))}
            </ul>
          </Reveal>
        </div>

        <aside className="grid min-w-0 gap-5">
          {/* Who qualifies */}
          <section aria-labelledby="who" className="rounded-2xl border bg-sheet p-5">
            <h2 id="who" className="text-lg font-semibold text-ink">
              {w.whoTitle}
            </h2>
            <ul className="mt-3 space-y-2.5">
              {w.who.map((item) => (
                <li key={item} className="flex gap-3 text-[0.95rem] leading-snug text-ink">
                  <span aria-hidden className="mt-1.5 size-1.5 shrink-0 rounded-full bg-marigold" />
                  <span className="min-w-0">{item}</span>
                </li>
              ))}
            </ul>
            <p className="mt-4 border-t border-rule pt-3 text-sm text-ink2">{w.whoNote}</p>
          </section>

          {/* The page in the person's own language, one tap away. */}
          <nav aria-label={w.readIn} className="rounded-2xl bg-ledger p-5">
            <p className="font-semibold text-ink">{w.readIn}</p>
            <ul className="mt-3 flex flex-wrap gap-1.5">
              {top.map((code) => (
                <li key={code}>
                  <LangLink code={code} current={lang} />
                </li>
              ))}
            </ul>
            <details className="group mt-1.5">
              <summary className="press label inline-flex h-9 cursor-pointer list-none items-center rounded-full px-2 hover:text-ink [&::-webkit-details-marker]:hidden">{x.more(rest.length)}</summary>
              <ul className="mt-1.5 flex flex-wrap gap-1.5">
                {rest.map((code) => (
                  <li key={code}>
                    <LangLink code={code} current={lang} />
                  </li>
                ))}
              </ul>
            </details>
          </nav>

          {/* What Tareekh is, and what it is not. */}
          <section aria-labelledby="what-does" className="rounded-2xl border bg-sheet p-5">
            <h2 id="what-does" className="flex items-center gap-2 font-semibold text-ink">
              <Info className="size-4 text-ink2" aria-hidden /> {x.whatDoes}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-ink2">{l.disclaimer}</p>
          </section>
        </aside>
      </div>
    </div>
  );
}

function LangLink({ code, current }: { code: Lang; current: Lang }) {
  return (
    <Link
      href={code === "en" ? "/help" : `/help/${code}`}
      lang={code}
      aria-current={code === current ? "page" : undefined}
      className={cn(
        "press inline-flex h-9 items-center rounded-full border px-3.5 text-sm font-medium",
        code === current ? "border-ink bg-ink text-paper" : "bg-sheet text-ink hover:border-forest/40 hover:bg-forest-soft",
      )}
    >
      {LANGS[code].native}
    </Link>
  );
}
