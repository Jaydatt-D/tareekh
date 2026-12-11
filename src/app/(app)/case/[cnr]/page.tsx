import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { speech } from "@/adapters";
import { isValidCnr, normalizeCnr } from "@/core/cnr/cnr";
import { composeAnswer } from "@/core/grounding/templates";
import { isLang, LANGS } from "@/core/i18n/languages";
import { ui } from "@/core/i18n/ui";
import { caseCard } from "@/services/case-card";
import { caseService } from "@/services/case-service";
import { CaseFile } from "@/components/app/case-file";
import { ListenButton, RemindForm } from "@/components/app/case-actions";
import { TelegramLink } from "@/components/app/telegram-link";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ cnr: string }>; searchParams: Promise<{ lang?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: `Case ${normalizeCnr((await params).cnr)}` };
}

const FACT_LABEL: Record<string, string> = {
  court: "Court",
  parties: "Parties",
  case_type: "Case type",
  next_date: "Next hearing date",
  next_purpose: "Next hearing is for",
  last_date: "Last hearing date",
  last_purpose: "Last hearing was for",
  stage: "Stage",
  journey_step: "Step on the journey",
  disposed: "Disposed",
  decision_date: "Decision date",
  days_pending: "Days pending",
  hearings_count: "Hearings so far",
  latest_order: "Latest order",
};

export default async function CasePage({ params, searchParams }: Props) {
  const cnr = normalizeCnr((await params).cnr);
  const langParam = (await searchParams).lang;
  const lang = isLang(langParam) ? langParam : "hi";
  if (!isValidCnr(cnr)) notFound();
  const res = await caseService.get(cnr);
  if (!res) notFound();
  const card = await caseCard(res.record, lang, { outdated: res.outdated });
  const summary = composeAnswer(res.record, lang, { outdated: res.outdated }).text;
  const audio = await speech.synthesize(summary, lang).catch(() => null);
  const l = ui(lang);

  return (
    <div className="mx-auto max-w-3xl px-4 pb-16" lang={lang}>
      <Link href="/" className="press -ml-2 inline-flex h-11 items-center gap-1.5 rounded-full px-3 font-medium text-stamp hover:bg-stamp-soft">
        <ArrowLeft className="size-4" aria-hidden /> {l.newQuestion}
      </Link>

      <div className="mt-3">
        <p className="text-[1.3rem] leading-[1.55] font-medium text-ink">{summary}</p>
        <div className="mt-4">
          <ListenButton text={summary} lang={lang} audioUrl={audio?.url} />
        </div>
      </div>

      <div className="mt-7">
        <CaseFile card={card} lang={lang} showOpenLink={false} />
      </div>

      <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-2">
        <section className="rounded-[1.75rem] bg-card p-5" aria-labelledby="remind">
          <h2 id="remind" className="display text-xl">
            {l.remind}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">Two days before each hearing, in {LANGS[lang].native}. Updates when the date changes.</p>
          <div className="mt-4">
            <RemindForm cnr={cnr} lang={lang} disabled={!card.next} />
          </div>
        </section>

        <section className="rounded-[1.75rem] bg-card p-5" aria-labelledby="timeline">
          <h2 id="timeline" className="display text-xl">
            {l.hearings}
          </h2>
          <ol className="mt-3 space-y-3">
            {card.timeline.map((h) => (
              <li key={`${h.date}-${h.purposeRaw}`} className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-3 [overflow-wrap:anywhere]">
                <span className={`tnum text-sm font-semibold ${h.future ? "text-stamp" : "text-ink"}`}>{h.label}</span>
                <span>
                  <span className="font-medium">{h.stageName}</span>
                  <span className="ml-1.5 text-sm text-muted-foreground">“{h.purposeRaw}”</span>
                  {h.business && <span className="block text-sm text-muted-foreground">{h.business}</span>}
                </span>
              </li>
            ))}
          </ol>
        </section>
      </div>

      <TelegramLink cnr={cnr} lang={lang} framed />

      <details className="mt-5 rounded-[1.75rem] bg-card p-5">
        <summary className="display flex min-h-11 cursor-pointer items-center text-lg">Why Tareekh says this</summary>
        <p className="mt-2 text-sm text-muted-foreground">
          Every sentence Tareekh speaks is built from these facts in the court record. A reply that mentions any date or number not on this list is rejected before it is spoken.
        </p>
        <div className="mt-3 overflow-x-auto">
        <table className="w-full text-sm [overflow-wrap:anywhere]">
          <tbody>
            {card.facts
              .filter((f) => f.key !== "latest_order")
              .map((f) => (
                <tr key={f.id} className="border-t align-top">
                  <td className="tnum w-10 py-2 text-muted-foreground">{f.id}</td>
                  <td className="py-2 pr-3 font-medium">{FACT_LABEL[f.key] ?? f.key}</td>
                  <td className="py-2 pr-3">{f.spoken}</td>
                  <td className="py-2 text-muted-foreground">{f.source}</td>
                </tr>
              ))}
          </tbody>
        </table>
        </div>
      </details>
    </div>
  );
}
