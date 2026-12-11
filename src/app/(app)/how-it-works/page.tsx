import type { Metadata } from "next";
import Link from "next/link";
import { ArrowDown, ArrowRight, CheckCheck, FileSearch, Mic, Scale, Stamp } from "lucide-react";
import { LADDER_ORDER } from "@/adapters";
import { publicLadder } from "@/platform/registry";
import { DocLang } from "@/components/app/doc-lang";
import { LadderStrip } from "@/components/ladder-view";
import { CheckVignette, DateVignette, SpeakVignette } from "@/components/pages/how-vignettes";
import { Reveal } from "@/components/pages/reveal";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { LANG_CODES } from "@/core/domain/types";
import { LANGS } from "@/core/i18n/languages";

export const metadata: Metadata = { title: "How it works" };
// The provider strip is live.
// Prerendered, and refreshed at most once a minute: the provider status stays current without a server render per visit.
export const revalidate = 60;

const STEPS = [
  { title: "Speak", caption: "Names, the court or the CNR, or a photo of a court paper. Any of ten languages.", Vignette: SpeakVignette },
  { title: "Say yes", caption: "Tareekh reads back the case it found. Only after your yes does it answer.", Vignette: CheckVignette },
  { title: "Hear the date", caption: "Your next date, spoken. A reminder two days before, on WhatsApp, a call or Telegram.", Vignette: DateVignette },
];

const TRUST = [
  { icon: FileSearch, title: "Only the court record", line: "A date or number that isn’t in the record is stopped before it is spoken." },
  { icon: Scale, title: "Never advice", line: "It explains; it never predicts or recommends. What to do goes to free legal aid.", help: true },
  { icon: Stamp, title: "Shows its source", line: "Where each answer came from and when it was checked. Sample data is always marked." },
  { icon: CheckCheck, title: "Reads back first", line: "Nothing is answered until you say yes." },
];

const UNDER_THE_HOOD = [
  {
    name: "One turn, end to end",
    body: "Listen (Wispr Flow, Sarvam or ElevenLabs, or the browser) → understand (rules in ten languages; a language model for photos and messy descriptions, if switched on) → find the case → explain from a fact ledger → speak and remind.",
  },
  {
    name: "Case Resolver",
    body: "Litigants rarely know their 16-character CNR. Tareekh decodes it from speech (\"B for Bombay, double zero, ek do teen\"), reads the court from its prefix, and matches party names across Devanagari, Bengali, Tamil and Latin spellings. When two cases are close, it asks only about the detail that differs.",
  },
  {
    name: "Legal Lexicon and case journeys",
    body: "Courts write \"P.E.\", \"For W.S.\", \"S/R awaited\". The lexicon maps that shorthand to 26 stages with plain explanations, and places every case on its journey: civil suit, criminal trial, cheque bounce, family, motor accident.",
  },
  {
    name: "Grounded Speech",
    body: "Every spoken sentence comes from a typed fact ledger. A Fact Guard rejects any reply with a date or number not in the record, and an Advice Firewall stops predictions and recommendations.",
  },
  {
    name: "Case Watch",
    body: "Tracked cases are refreshed and compared snapshot to snapshot. A changed date, a new order or a disposal becomes an event, and subscribers hear about it in their language.",
  },
  {
    name: "Resilience Ladder",
    body: "Every outside service sits on a ladder of alternatives with circuit breakers and a free floor. If a provider fails or gets expensive, Tareekh steps down instead of going silent. The live state is on the console's System page.",
  },
  {
    name: "Saathi Console",
    body: "What the machine cannot do (find a case with no CNR, take an advice request) goes to a legal-aid volunteer's queue, so Tareekh fits the way District Legal Services Authorities already work.",
  },
];

const STATS = [
  { big: "5 crore+", small: "cases pending in Indian courts" },
  { big: "10", small: "languages, by voice" },
  { big: "2 days", small: "before each hearing, a reminder" },
];

export default function HowItWorks() {
  const ladder = publicLadder({ stt: LADDER_ORDER.stt, tts: LADDER_ORDER.tts, llm: LADDER_ORDER.llm, courts: LADDER_ORDER.courts, messaging: LADDER_ORDER.messaging });

  return (
    <div className="w-full pb-20" lang="en">
      <DocLang lang="en" />

      {/* Headline */}
      <section className="mx-auto max-w-6xl px-4 pt-8 sm:px-6 sm:pt-16" aria-labelledby="top">
        <p className="text-sm font-semibold text-stamp">How it works</p>
        <h1 id="top" className="mt-3 max-w-4xl text-[2.5rem] leading-[1.03] font-bold text-ink sm:text-6xl lg:text-[4.5rem]">
          Ask by voice. <span className="text-stamp">Hear your next date.</span>
        </h1>
        <p className="mt-5 max-w-xl text-base leading-relaxed text-ink/75 sm:text-lg">
          The people in India’s court cases often cannot read the English page that holds their next date. Tareekh reads it for them, in their language.
        </p>
        <ul className="mt-10 grid grid-cols-1 divide-y border-y sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          {STATS.map((s) => (
            <li key={s.big} className="flex items-baseline gap-3 py-4 sm:block sm:px-6 sm:py-6 sm:first:pl-0">
              <span className="tnum block shrink-0 text-3xl font-bold text-ink sm:text-[2.5rem] sm:leading-none">{s.big}</span>{" "}
              <span className="block text-sm text-muted-foreground sm:mt-2">{s.small}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* The flow, as three pictures joined by arrows */}
      <section className="mx-auto mt-16 max-w-6xl px-4 sm:mt-24 sm:px-6" aria-labelledby="flow">
        <h2 id="flow" className="text-[1.75rem] leading-tight font-bold text-ink sm:text-4xl">
          Three steps, all by voice
        </h2>
        <ol className="mt-8 grid gap-14 lg:grid-cols-3 lg:gap-12">
          {STEPS.map(({ title, caption, Vignette }, i) => (
            <Reveal as="li" key={title} delay={i * 90} className="relative min-w-0">
              {i < STEPS.length - 1 && (
                <span aria-hidden className="absolute -bottom-[2.875rem] left-1/2 grid size-9 -translate-x-1/2 place-items-center rounded-full border bg-paper text-stamp lg:top-[9.5rem] lg:-right-[2.625rem] lg:bottom-auto lg:left-auto lg:translate-x-0 lg:-translate-y-1/2">
                  <ArrowDown className="size-4 lg:hidden" />
                  <ArrowRight className="hidden size-4 lg:block" />
                </span>
              )}
              <div className="mb-3 flex items-center gap-3">
                <span className="tnum grid size-8 place-items-center rounded-full bg-board text-sm font-bold text-board-ink">{i + 1}</span>
                <h3 className="text-xl font-bold text-ink">{title}</h3>
              </div>
              <Vignette />
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{caption}</p>
            </Reveal>
          ))}
        </ol>
      </section>

      {/* Ten languages, shown in their own scripts */}
      <Reveal as="section" className="mx-auto mt-20 max-w-6xl px-4 sm:mt-28 sm:px-6" aria-labelledby="langs">
        <div className="grid items-center gap-6 lg:grid-cols-[auto_minmax(0,1fr)] lg:gap-14">
          <div>
            <p aria-hidden className="tnum text-[5.5rem] leading-[0.9] font-bold text-ink sm:text-[7.5rem]">
              10
            </p>
            <h2 id="langs" className="mt-2 text-xl font-bold text-ink sm:text-2xl">
              <span className="sr-only">10 </span>languages
            </h2>
          </div>
          <ul className="flex flex-wrap gap-2 sm:gap-2.5">
            {LANG_CODES.map((code) => (
              <li key={code} lang={code} className="rounded-xl border bg-card px-3.5 py-2 text-lg font-semibold text-ink shadow-soft sm:px-4 sm:py-2.5 sm:text-2xl">
                {LANGS[code].native}
              </li>
            ))}
          </ul>
        </div>
      </Reveal>

      {/* Why you can trust it: a navy band, edge to edge */}
      <section className="mt-20 bg-board text-board-ink sm:mt-28" aria-labelledby="trust">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20">
          <h2 id="trust" className="text-base font-semibold text-board-ink/85">
            Why you can trust it
          </h2>
          <p className="mt-3 max-w-3xl text-[2rem] leading-[1.08] font-bold tracking-[-0.018em] sm:text-5xl">Tareekh explains. It never advises.</p>
          <ul className="mt-10 grid gap-px overflow-hidden rounded-2xl border border-white/15 bg-white/15 sm:grid-cols-2 lg:grid-cols-4">
            {TRUST.map((t) => (
              <li key={t.title} className="bg-board p-5 sm:p-6">
                <span className="grid size-11 place-items-center rounded-full bg-white/10">
                  <t.icon className="size-5" aria-hidden />
                </span>
                <p className="mt-4 text-lg font-semibold">{t.title}</p>
                <p className="mt-1 text-sm leading-relaxed text-board-ink/80">
                  {t.line}
                  {t.help && (
                    <>
                      {" "}
                      <Link href="/help" className="font-semibold text-board-ink underline underline-offset-4 hover:no-underline">
                        Free legal help
                      </Link>
                    </>
                  )}
                </p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Live provider status */}
      <Reveal as="section" className="mx-auto mt-20 max-w-6xl px-4 sm:mt-24 sm:px-6" aria-labelledby="status">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="status" className="text-2xl font-bold text-ink sm:text-3xl">
              Running right now
            </h2>
            <p className="mt-1 max-w-xl text-sm text-muted-foreground">Every job has backups. If a service fails, Tareekh steps down to the next one instead of going silent.</p>
          </div>
          <p className="inline-flex items-center gap-2 rounded-full border bg-card px-3 py-1 text-sm font-medium text-ink">
            <span aria-hidden className="size-2 rounded-full bg-seal" /> Live
          </p>
        </div>
        <div className="mt-6">
          <LadderStrip ladder={ladder} />
        </div>
      </Reveal>

      {/* For the curious */}
      <Reveal as="section" className="mx-auto mt-20 max-w-6xl px-4 sm:mt-24 sm:px-6" aria-labelledby="hood">
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-14">
          <div>
            <h2 id="hood" className="text-2xl font-bold text-ink sm:text-3xl">
              Under the hood
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">Seven parts, one tap each.</p>
          </div>
          <Accordion type="single" collapsible className="rounded-2xl border bg-card px-5 shadow-soft">
            {UNDER_THE_HOOD.map((m) => (
              <AccordionItem key={m.name} value={m.name}>
                <AccordionTrigger className="py-4 text-base font-semibold hover:no-underline">{m.name}</AccordionTrigger>
                <AccordionContent className="text-[0.97rem] leading-relaxed text-ink/75">{m.body}</AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>
      </Reveal>

      {/* The one thing to do next */}
      <Reveal as="section" className="mx-auto mt-20 max-w-6xl px-4 sm:mt-24 sm:px-6" aria-labelledby="ask">
        <div className="relative overflow-hidden rounded-3xl border bg-card px-6 py-10 text-center shadow-soft sm:py-14">
          <span
            aria-hidden
            className="pointer-events-none absolute inset-0 opacity-[0.5] [background-image:linear-gradient(to_right,var(--border)_1px,transparent_1px),linear-gradient(to_bottom,var(--border)_1px,transparent_1px)] [background-size:32px_32px] [mask-image:radial-gradient(ellipse_at_center,black,transparent_75%)]"
          />
          <h2 id="ask" className="relative text-[1.75rem] font-bold text-ink sm:text-4xl">
            Ask about a case
          </h2>
          <p className="relative mx-auto mt-2 max-w-md text-muted-foreground">Try the sample cases with no sign-up. Operators can open the console.</p>
          <div className="relative mt-7 flex flex-wrap justify-center gap-2">
            <Button asChild size="lg" className="press h-12 rounded-xl bg-signal px-6 text-base font-semibold text-signal-ink hover:bg-signal/90">
              <Link href="/">
                <Mic aria-hidden /> Ask by voice
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="press h-12 rounded-xl px-5 text-base">
              <Link href="/console">
                Console <ArrowRight aria-hidden />
              </Link>
            </Button>
          </div>
        </div>
      </Reveal>
    </div>
  );
}
