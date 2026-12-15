import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CheckCheck, FileSearch, Mic, Scale, Stamp } from "lucide-react";
import { DocLang } from "@/components/app/doc-lang";
import { CheckVignette, DateVignette, SpeakVignette } from "@/components/pages/how-vignettes";
import { Reveal } from "@/components/pages/reveal";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { LANG_CODES } from "@/core/domain/types";
import { LANGS } from "@/core/i18n/languages";
import { PageMicSlot } from "@/components/voice/page-mic";

export const metadata: Metadata = { title: "How it works" };

const STEPS = [
  { title: "Speak", caption: "Names, the court or the CNR, or a photo of a court paper. Any of ten languages.", Vignette: SpeakVignette },
  { title: "Say yes", caption: "Tareekh reads back the case it found. Only after your yes does it answer.", Vignette: CheckVignette },
  { title: "Hear the date", caption: "Your next date, spoken. A reminder on Telegram two days before.", Vignette: DateVignette },
];

const TRUST = [
  { icon: FileSearch, title: "Only the court record", line: "A date or number that isn’t in the record is stopped before it is spoken." },
  { icon: Scale, title: "Advice, with limits", line: "Practical advice for your stage when you ask. It never predicts a verdict or names a lawyer, and a free lawyer can check it.", help: true },
  { icon: Stamp, title: "Shows its source", line: "Where each answer came from and when it was checked." },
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
  return (
    <div className="w-full px-4 pb-20 sm:px-6 lg:px-10" lang="en">
      <DocLang lang="en" />
      <div className="mx-auto max-w-6xl">
        {/* Headline */}
        <section className="pt-8 sm:pt-14" aria-labelledby="top">
          <div className="flex items-center justify-between gap-3">
            <p className="label">How it works</p>
            <Link href="/" className="press inline-flex h-10 items-center gap-2 rounded-full bg-forest px-4 text-sm font-semibold text-on-forest hover:bg-forest/90">
              <Mic className="size-4" aria-hidden /> Ask now
            </Link>
            <PageMicSlot />
          </div>
          <h1 id="top" className="display mt-4 max-w-4xl text-[3rem] leading-[0.98] text-ink sm:text-[4.5rem] lg:text-[5.5rem]">
            Ask by voice.{" "}
            <span className="block italic text-forest">
              <span className="date-mark">Hear your next date.</span>
            </span>
          </h1>
          <p className="mt-6 max-w-xl text-base leading-relaxed text-ink2 sm:text-lg">
            The people in India’s court cases often cannot read the English page that holds their next date. Tareekh reads it for them, in their language.
          </p>
          <ul className="mt-10 grid grid-cols-1 divide-y divide-rule border-y border-rule sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            {STATS.map((s) => (
              <li key={s.big} className="flex items-baseline gap-3 py-4 sm:block sm:px-6 sm:py-6 sm:first:pl-0">
                <span className="display tnum block shrink-0 text-[2.25rem] text-ink sm:text-[3rem] sm:leading-none">{s.big}</span>{" "}
                <span className="block text-sm text-ink2 sm:mt-2">{s.small}</span>
              </li>
            ))}
          </ul>
        </section>

        {/* The flow, as three cards with a picture each */}
        <section className="mt-16 sm:mt-20" aria-labelledby="flow">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <h2 id="flow" className="display text-[2.25rem] leading-tight text-ink sm:text-[2.75rem]">
              Three steps, all by voice
            </h2>
            <p className="label">About a minute, start to finish</p>
          </div>
          <ol className="mt-6 grid gap-5 lg:grid-cols-3">
            {STEPS.map(({ title, caption, Vignette }, i) => (
              <Reveal as="li" key={title} delay={i * 90} className="flex min-w-0 flex-col overflow-hidden rounded-2xl border bg-sheet">
                <div className="bg-ledger/70 p-4 sm:p-5">
                  <Vignette />
                </div>
                <div className="border-t border-rule p-5">
                  <div className="flex items-center gap-3">
                    <span className="tnum grid size-7 place-items-center rounded-full bg-ink text-sm font-semibold text-paper">{i + 1}</span>
                    <h3 className="display text-[1.6rem] text-ink">{title}</h3>
                  </div>
                  <p className="mt-2 text-[0.95rem] leading-relaxed text-ink2">{caption}</p>
                </div>
              </Reveal>
            ))}
          </ol>
        </section>

        {/* Ten languages, shown in their own scripts */}
        <Reveal as="section" className="mt-16 sm:mt-20" aria-labelledby="langs">
          <div className="grid items-center gap-6 lg:grid-cols-[auto_minmax(0,1fr)] lg:gap-14">
            <div>
              <p aria-hidden className="display tnum text-[6rem] leading-[0.85] text-ink sm:text-[8.5rem]">
                10
              </p>
              <h2 id="langs" className="mt-2 text-lg font-semibold text-ink">
                <span className="sr-only">10 </span>languages, by voice
              </h2>
            </div>
            <ul className="flex flex-wrap gap-2 sm:gap-2.5">
              {LANG_CODES.map((code) => (
                <li key={code} lang={code} className="rounded-xl border bg-sheet px-4 py-2 text-lg text-ink sm:text-xl">
                  {LANGS[code].native}
                </li>
              ))}
            </ul>
          </div>
        </Reveal>

        {/* Why you can trust it: a forest card */}
        <section className="mt-16 rounded-3xl bg-forest text-on-forest sm:mt-20" aria-labelledby="trust">
          <div className="px-5 py-10 sm:px-10 sm:py-14">
            <h2 id="trust" className="label text-on-forest/75">
              Why you can trust it
            </h2>
            <p className="display mt-4 max-w-3xl text-[2.5rem] leading-[1.02] sm:text-[3.5rem]">Real advice, never a guess</p>
            <ul className="mt-10 grid gap-8 sm:grid-cols-2 lg:grid-cols-4 lg:gap-0 lg:divide-x lg:divide-on-forest/20">
              {TRUST.map((t) => (
                <li key={t.title} className="lg:px-6 lg:first:pl-0 lg:last:pr-0">
                  <span className="grid size-10 place-items-center rounded-lg bg-on-forest/10">
                    <t.icon className="size-5" aria-hidden />
                  </span>
                  <p className="mt-4 text-lg font-semibold">{t.title}</p>
                  <p className="mt-1.5 text-sm leading-relaxed text-on-forest/80">
                    {t.line}
                    {t.help && (
                      <>
                        {" "}
                        <Link href="/help" className="font-semibold text-on-forest underline decoration-marigold decoration-2 underline-offset-4 hover:no-underline">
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

        {/* For the curious */}
        <Reveal as="section" className="mt-16 sm:mt-20" aria-labelledby="hood">
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-14">
            <div>
              <p className="label">Under the hood</p>
              <h2 id="hood" className="display mt-3 text-[2.25rem] leading-tight text-ink sm:text-[2.75rem]">
                Seven parts, one tap each.
              </h2>
              <p className="mt-2 text-sm text-ink2">For partners, lawyers and the curious.</p>
            </div>
            <Accordion type="single" collapsible className="border-t border-rule">
              {UNDER_THE_HOOD.map((m, i) => (
                <AccordionItem key={m.name} value={m.name} className="border-rule">
                  <AccordionTrigger className="py-4 text-base font-semibold hover:no-underline">
                    <span className="flex items-baseline gap-4">
                      <span className="label tnum">{String(i + 1).padStart(2, "0")}</span>
                      {m.name}
                    </span>
                  </AccordionTrigger>
                  <AccordionContent className="pl-9 text-[0.97rem] leading-relaxed text-ink2">{m.body}</AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </div>
        </Reveal>

        {/* The one thing to do next */}
        <Reveal as="section" className="mt-16 sm:mt-20" aria-labelledby="ask">
          <div className="flex flex-col gap-6 rounded-2xl border bg-sheet p-6 sm:p-8 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 id="ask" className="display text-[2rem] leading-tight text-ink sm:text-[2.5rem]">
                Try it with your own case
              </h2>
              <p className="mt-1 text-ink2">Say the names of both sides, or the CNR. It works in your language.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button asChild size="lg" className="press h-12 rounded-xl bg-forest px-6 text-base font-semibold text-on-forest hover:bg-forest/90">
                <Link href="/">
                  <Mic aria-hidden /> Ask by voice
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="press h-12 rounded-xl bg-paper px-5 text-base">
                <Link href="/help">Free legal help</Link>
              </Button>
              <Button asChild size="lg" variant="ghost" className="press h-12 rounded-xl px-4 text-base">
                <Link href="/console">
                  Console <ArrowRight aria-hidden />
                </Link>
              </Button>
            </div>
          </div>
        </Reveal>
      </div>
    </div>
  );
}
