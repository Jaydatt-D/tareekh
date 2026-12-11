import Link from "next/link";
import { Accessibility, ArrowRight, Baby, Building2, FileBadge, FileText, HardHat, Hash, IdCard, Lock, Phone, ShieldAlert, Users, Video, Wallet } from "lucide-react";
import { DocLang } from "@/components/app/doc-lang";
import { Reveal } from "@/components/pages/reveal";
import { LANG_CODES } from "@/core/domain/types";
import { helpWords } from "@/core/i18n/help-words";
import { LANGS } from "@/core/i18n/languages";
import type { Lang } from "@/core/domain/types";
import { cn } from "@/lib/utils";


const WAY_ICONS = [Phone, Building2, Video];
const CARRY_ICONS = [FileText, IdCard, Hash, FileBadge];
const WHO_ICONS = [Baby, Users, Accessibility, HardHat, Lock, ShieldAlert, Wallet];

// Prerendered once per language (/help and /help/hi … /help/pa), so it opens instantly.
export function HelpView({ lang }: { lang: Lang }) {
  const w = helpWords(lang);

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-5 pb-20 sm:px-6 sm:pt-8" lang={lang}>
      <DocLang lang={lang} />

      {/* The page in the person's own language, one tap away. */}
      <nav aria-label={w.readIn} className="-mx-4 sm:mx-0">
        <ul className="flex gap-1.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:flex-wrap sm:px-0">
          {LANG_CODES.map((code) => (
            <li key={code} className="shrink-0">
              <Link
                href={code === "en" ? "/help" : `/help/${code}`}
                lang={code}
                aria-current={code === lang ? "page" : undefined}
                className={cn(
                  "press inline-flex h-9 items-center rounded-full border px-3.5 text-sm font-medium",
                  code === lang ? "border-board bg-board text-board-ink" : "bg-card text-ink hover:border-stamp/40 hover:bg-stamp-soft",
                )}
              >
                {LANGS[code].native}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {/* Headline and the one thing to do first: call 15100. */}
      <div className="mt-8 grid items-center gap-8 sm:mt-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,28rem)] lg:gap-14">
        <div className="min-w-0">
          <h1 className="text-[2.4rem] leading-[1.05] font-bold text-ink sm:text-[3.25rem] lg:text-[3.75rem]">{w.title}</h1>
          <p className="mt-5 max-w-xl text-base leading-relaxed text-ink/75 sm:text-lg">{w.lead}</p>
        </div>

        <section aria-labelledby="call" className="relative min-w-0 overflow-hidden rounded-3xl bg-board p-5 text-board-ink shadow-float sm:p-8">
          {/* Thin grid, like a ruled register. */}
          <span
            aria-hidden
            className="pointer-events-none absolute inset-0 opacity-[0.07] [background-image:linear-gradient(to_right,#fff_1px,transparent_1px),linear-gradient(to_bottom,#fff_1px,transparent_1px)] [background-size:28px_28px]"
          />
          <h2 id="call" className="relative text-base font-semibold text-board-ink/90">
            {w.callFirst}
          </h2>
          <a
            href="tel:15100"
            className="press relative mt-4 flex min-w-0 items-center gap-3 rounded-2xl bg-signal px-4 py-4 text-signal-ink shadow-soft hover:bg-signal/90 sm:gap-4 sm:px-6 sm:py-5"
          >
            <span className="grid size-11 shrink-0 place-items-center rounded-full bg-signal-ink/10 sm:size-14">
              <Phone className="size-5 sm:size-6" aria-hidden />
            </span>
            <span className="flex min-w-0 flex-col">
              <span className="text-base leading-tight font-semibold">{w.call}</span>
              <span className="tnum text-[length:min(11vw,3rem)] leading-none font-bold tracking-tight sm:text-6xl"> 15100</span>
            </span>
            <ArrowRight className="ml-auto hidden size-6 shrink-0 sm:block" aria-hidden />
          </a>
          <p className="relative mt-4 text-sm leading-relaxed text-board-ink/85">{w.callNote}</p>
        </section>
      </div>

      {/* Three ways, as a route: phone, in person, video call. */}
      <Reveal as="section" aria-labelledby="ways" className="mt-16 sm:mt-24">
        <h2 id="ways" className="text-[1.75rem] leading-tight font-bold text-ink sm:text-4xl">
          {w.waysTitle}
        </h2>
        <ol className="mt-8 grid gap-4 md:grid-cols-3 md:gap-6">
          {w.ways.map((way, i) => {
            const Icon = WAY_ICONS[i];
            const first = i === 0;
            return (
              <li key={way.title} className="relative min-w-0">
                {/* The line to the next stop: down on phones, across on wide screens. */}
                {i < 2 && <span aria-hidden className="absolute -bottom-4 left-11 h-4 w-0.5 bg-stamp/30 md:top-11 md:-right-6 md:bottom-auto md:left-auto md:h-0.5 md:w-6" />}
                <div className={cn("flex h-full gap-4 rounded-2xl border bg-card p-5 shadow-soft md:flex-col md:gap-5 md:p-6", first && "border-stamp/40")}>
                  <span className={cn("grid size-12 shrink-0 place-items-center rounded-full", first ? "bg-board text-board-ink" : "bg-stamp-soft text-stamp")}>
                    <Icon className="size-5" aria-hidden />
                  </span>
                  <div className="min-w-0">
                    <p className={cn("inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold", first ? "bg-board text-board-ink" : "bg-muted text-ink")}>{way.when}</p>
                    <h3 className="mt-2 text-lg leading-snug font-semibold text-ink">{way.title}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{way.line}</p>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      </Reveal>

      <div className="mt-16 grid gap-6 sm:mt-24 lg:grid-cols-2 lg:gap-8">
        {/* What to carry */}
        <Reveal as="section" aria-labelledby="carry" className="min-w-0 rounded-2xl border bg-card p-5 shadow-soft sm:p-7">
          <h2 id="carry" className="text-2xl font-bold text-ink">
            {w.carryTitle}
          </h2>
          <ul className="mt-5 divide-y">
            {w.carry.map((item, i) => {
              const Icon = CARRY_ICONS[i];
              return (
                <li key={item} className="flex items-center gap-4 py-3 first:pt-0 last:pb-0">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-stamp-soft text-stamp">
                    <Icon className="size-5" aria-hidden />
                  </span>
                  <span className="min-w-0 text-base text-ink">{item}</span>
                </li>
              );
            })}
          </ul>
        </Reveal>

        {/* Who qualifies */}
        <Reveal as="section" aria-labelledby="who" delay={80} className="min-w-0 rounded-2xl border bg-card p-5 shadow-soft sm:p-7">
          <h2 id="who" className="text-2xl font-bold text-ink">
            {w.whoTitle}
          </h2>
          <ul className="mt-5 flex flex-wrap gap-2">
            {w.who.map((item, i) => {
              const Icon = WHO_ICONS[i];
              return (
                <li key={item} className="inline-flex max-w-full items-center gap-2 rounded-xl border bg-paper py-1.5 pr-3.5 pl-1.5 text-sm font-medium text-ink">
                  <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-stamp-soft text-stamp">
                    <Icon className="size-4" aria-hidden />
                  </span>
                  <span className="min-w-0">{item}</span>
                </li>
              );
            })}
          </ul>
          <p className="mt-5 text-sm text-muted-foreground">{w.whoNote}</p>
        </Reveal>
      </div>
    </div>
  );
}
