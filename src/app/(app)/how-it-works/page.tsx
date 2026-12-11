import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BellRing, CheckCheck, FileSearch, Mic, ShieldCheck, Stamp } from "lucide-react";
import { DocLang } from "@/components/app/doc-lang";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "How it works" };

const STEPS = [
  { icon: Mic, title: "Speak", body: "Say your case the way you know it: names, the court, a CNR, or show a photo of a court paper. Any of ten languages." },
  { icon: CheckCheck, title: "Check", body: "Tareekh reads back the case it found. Say yes, and only then does it answer." },
  { icon: BellRing, title: "Hear, and be reminded", body: "Your next date and what happens on it, spoken. Two days before each hearing, a reminder on WhatsApp, a call or Telegram." },
];

const TRUST = [
  { icon: FileSearch, title: "Only the court record", body: "Every sentence is built from facts in the record. A reply with any date or number that isn't there is stopped before it is spoken." },
  { icon: ShieldCheck, title: "No advice, ever", body: "Tareekh explains; it never predicts or recommends. Questions about what to do go to free legal aid." },
  { icon: Stamp, title: "Shows its source", body: "Each answer says where it came from and when it was checked, and sample data is always marked." },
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

export default function HowItWorks() {
  return (
    <div className="mx-auto w-full max-w-5xl px-4 pt-6 pb-20 sm:px-6 sm:pt-12" lang="en">
      <DocLang lang="en" />
      <p className="text-sm font-medium text-stamp">How it works</p>
      <h1 className="mt-2 max-w-3xl text-[1.9rem] leading-[1.15] font-semibold text-balance text-ink sm:text-[2.75rem]">A voice that reads the court record for people who cannot</h1>
      <p className="mt-4 max-w-2xl text-[1.05rem] leading-relaxed text-ink/75 sm:text-lg">
        More than five crore cases are pending in Indian courts. The people in them often cannot read the English case-status page that holds their next date. Tareekh lets them ask by voice, in their language, and hear the answer.
      </p>

      <ol className="mt-10 grid gap-4 md:grid-cols-3">
        {STEPS.map((s, i) => (
          <li key={s.title} className="rounded-xl border bg-card p-5 shadow-soft">
            <div className="flex items-center justify-between">
              <span className="grid size-11 place-items-center rounded-lg bg-stamp text-stamp-foreground">
                <s.icon className="size-5" aria-hidden />
              </span>
              <span className="tnum text-sm font-semibold text-muted-foreground">0{i + 1}</span>
            </div>
            <h2 className="mt-4 text-lg font-semibold">{s.title}</h2>
            <p className="mt-1 text-[0.97rem] leading-relaxed text-ink/75">{s.body}</p>
          </li>
        ))}
      </ol>

      <section className="mt-14" aria-labelledby="trust">
        <h2 id="trust" className="text-xl font-semibold sm:text-2xl">
          Why you can trust the answer
        </h2>
        <div className="mt-5 grid gap-x-8 gap-y-6 md:grid-cols-3">
          {TRUST.map((t) => (
            <div key={t.title}>
              <t.icon className="size-6 text-stamp" aria-hidden />
              <h3 className="mt-3 font-semibold">{t.title}</h3>
              <p className="mt-1 text-[0.97rem] leading-relaxed text-ink/75">{t.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-14" aria-labelledby="hood">
        <h2 id="hood" className="text-xl font-semibold sm:text-2xl">
          Under the hood
        </h2>
        <Accordion type="single" collapsible className="mt-4 rounded-xl border bg-card px-5 shadow-soft">
          {UNDER_THE_HOOD.map((m) => (
            <AccordionItem key={m.name} value={m.name}>
              <AccordionTrigger className="py-4 text-base font-semibold hover:no-underline">{m.name}</AccordionTrigger>
              <AccordionContent className="text-[0.97rem] leading-relaxed text-ink/75">{m.body}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </section>

      <div className="mt-14 flex flex-col items-start justify-between gap-4 rounded-xl bg-ink p-6 text-paper sm:flex-row sm:items-center sm:p-8">
        <div>
          <p className="text-xl font-semibold">Ask about a case</p>
          <p className="mt-1 text-paper/70">Try the sample cases with no sign-up. Operators can open the console.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild size="lg" className="h-12 rounded-lg bg-signal px-6 text-base text-signal-ink hover:bg-signal/90">
            <Link href="/">
              <Mic aria-hidden /> Ask by voice
            </Link>
          </Button>
          <Button asChild size="lg" variant="ghost" className="h-12 rounded-lg px-5 text-base text-paper hover:bg-paper/10 hover:text-paper">
            <Link href="/console">
              Console <ArrowRight aria-hidden />
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
