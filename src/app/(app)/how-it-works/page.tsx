import type { Metadata } from "next";
import Link from "next/link";
import { LADDER_ORDER } from "@/adapters";
import { publicLadder } from "@/platform/registry";
import { LadderView } from "@/components/ladder-view";

export const metadata: Metadata = { title: "How it works" };
export const dynamic = "force-dynamic";

const PIPELINE = [
  { name: "Listen", body: "Wispr Flow, Sarvam or ElevenLabs turn speech into text, keeping Hinglish and self-corrections. Without a key, the browser listens." },
  { name: "Understand", body: "Rules in ten languages catch CNRs, yes/no, phone numbers and advice requests exactly. A language model, if switched on, reads photos and messy descriptions." },
  { name: "Find the case", body: "Spoken CNRs are decoded across languages; party names are matched across scripts and spellings; one clear match is read back for a yes." },
  { name: "Explain", body: "The answer is built from a fact ledger of the court record, in the person's language, then checked so no date or number is invented." },
  { name: "Speak and remind", body: "The reply is spoken. Two days before each hearing, a WhatsApp voice note or a phone call reminds them, and changes are announced." },
];

const MOAT = [
  {
    name: "Case Resolver",
    body: "Litigants rarely know their 16-character CNR. Tareekh decodes it from speech (\"B for Bombay, double zero, ek do teen\"), reads the court name from its prefix, and matches party names across Devanagari, Bengali, Tamil and Latin spellings. When two cases are close, it asks only about the one detail that differs.",
  },
  {
    name: "Legal Lexicon and case journeys",
    body: "Courts write \"P.E.\", \"For W.S.\", \"S/R awaited\". The lexicon maps that shorthand to 26 stages with plain explanations in five languages, and places every case on its journey: civil suit, criminal trial, cheque bounce, family, motor accident.",
  },
  {
    name: "Grounded Speech",
    body: "Every spoken sentence comes from a typed fact ledger. A Fact Guard rejects any reply with a date or number that is not in the record, and an Advice Firewall stops predictions and recommendations. Each answer shows where it came from and when it was checked.",
  },
  {
    name: "Case Watch",
    body: "Tracked cases are refreshed and compared snapshot to snapshot. A changed date, a new order or a disposal becomes an event, and subscribers hear about it in their language.",
  },
  {
    name: "Resilience Ladder",
    body: "Every outside service sits on a ladder of alternatives with circuit breakers and a free floor. If a provider fails or gets expensive, Tareekh steps down instead of going silent.",
  },
  {
    name: "Saathi Console",
    body: "What the machine cannot do (find a case with no CNR, take an advice request) goes to a legal-aid volunteer's queue, so Tareekh fits into the way District Legal Services Authorities already work.",
  },
];

export default function HowItWorks() {
  const ladder = publicLadder({ stt: LADDER_ORDER.stt, tts: LADDER_ORDER.tts, llm: LADDER_ORDER.llm, courts: LADDER_ORDER.courts, messaging: LADDER_ORDER.messaging });
  return (
    <div className="mx-auto max-w-5xl px-4 pb-20">
      <h1 className="max-w-3xl text-3xl leading-tight font-semibold text-balance sm:text-4xl">A voice that reads the court record for people who cannot</h1>
      <p className="mt-3 max-w-prose text-lg text-ink/80">
        More than five crore cases are pending in Indian courts. The people in them often cannot read the English case-status page that holds their next date. Tareekh lets them ask by voice, in their language, and hear the answer.
      </p>

      <section className="mt-10" aria-labelledby="turn">
        <h2 id="turn" className="text-xl font-semibold">
          One turn, end to end
        </h2>
        <ol className="mt-4 grid gap-3 md:grid-cols-5">
          {PIPELINE.map((p, i) => (
            <li key={p.name} className="rounded-xl border bg-white p-4">
              <span className="tnum grid size-7 place-items-center rounded-full bg-stamp text-sm font-semibold text-white">{i + 1}</span>
              <h3 className="mt-3 font-semibold">{p.name}</h3>
              <p className="mt-1 text-sm leading-relaxed text-ink/75">{p.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mt-12" aria-labelledby="moat">
        <h2 id="moat" className="text-xl font-semibold">
          What is hard to copy
        </h2>
        <div className="mt-4 grid gap-x-8 gap-y-6 md:grid-cols-2">
          {MOAT.map((m) => (
            <div key={m.name} className="border-l-4 border-docket pl-4">
              <h3 className="font-semibold">{m.name}</h3>
              <p className="mt-1 leading-relaxed text-ink/80">{m.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-12" aria-labelledby="ladder">
        <h2 id="ladder" className="text-xl font-semibold">
          Live status: what this server is using right now
        </h2>
        <p className="mt-1 max-w-prose text-ink/75">
          Each capability tries its providers in order. Without any keys, Tareekh still runs end to end on the free floor: browser speech, rules and templates, and sample cases.
        </p>
        <div className="mt-4">
          <LadderView ladder={ladder} />
        </div>
      </section>

      <p className="mt-12 text-ink/75">
        The full architecture is in <code className="rounded bg-muted px-1.5 py-0.5 text-sm">docs/ARCHITECTURE.md</code>. Operators can open the{" "}
        <Link href="/console" className="font-medium text-stamp hover:underline">
          console
        </Link>
        .
      </p>
    </div>
  );
}
