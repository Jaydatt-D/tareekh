import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Bell, ListOrdered, ShieldCheck } from "lucide-react";
import { speech } from "@/adapters";
import { isValidCnr, normalizeCnr } from "@/core/cnr/cnr";
import { composeAnswer } from "@/core/grounding/templates";
import { isLang } from "@/core/i18n/languages";
import { ui } from "@/core/i18n/ui";
import { caseCard } from "@/services/case-card";
import { caseService } from "@/services/case-service";
import { CaseFile } from "@/components/app/case-file";
import { ListenButton, RemindForm } from "@/components/app/case-actions";
import { TelegramLink } from "@/components/app/telegram-link";
import { DocLang } from "@/components/app/doc-lang";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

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
  // Only a clip already stored (free). A new one is made when Listen is tapped.
  const audio = await speech.cached(summary, lang).catch(() => null);
  const l = ui(lang);

  const facts = card.facts.filter((f) => f.key !== "latest_order");

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-4 pb-16 sm:px-6" lang={lang}>
      <DocLang lang={lang} />
      <Link href="/" className="press -ml-2 inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-muted-foreground hover:bg-ink/5 hover:text-ink">
        <ArrowLeft className="size-4" aria-hidden /> {l.newQuestion}
      </Link>

      <div className="mt-3 grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-8">
        {/* What Tareekh would say, then the case file */}
        <div className="min-w-0 space-y-5">
          <section className="rounded-3xl bg-stamp-soft/70 p-5 sm:p-6" aria-label={l.listen}>
            <p className="text-[1.15rem] leading-relaxed text-ink sm:text-[1.25rem]">{summary}</p>
            <div className="mt-4">
              <ListenButton text={summary} lang={lang} audioUrl={audio?.url} cnr={cnr} />
            </div>
          </section>
          <CaseFile card={card} lang={lang} showOpenLink={false} />
        </div>

        {/* Things to do: stays in view beside the file on wide screens */}
        <aside className="space-y-5 lg:sticky lg:top-20 lg:row-span-2" aria-label={l.remind}>
          <section className="rounded-3xl border bg-card p-5 shadow-soft" aria-labelledby="remind">
            <h2 id="remind" className="flex items-center gap-2 text-lg font-semibold">
              <Bell className="size-[1.1rem] text-stamp" aria-hidden /> {l.remind}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">{l.remindHint}</p>
            <div className="mt-4">
              <RemindForm cnr={cnr} lang={lang} disabled={!card.next} />
            </div>
          </section>
          <TelegramLink cnr={cnr} lang={lang} framed />
        </aside>

        {/* The record behind it, one tab at a time */}
        <Tabs defaultValue="hearings" className="min-w-0 gap-4">
          <TabsList className="h-auto min-h-11 w-full flex-wrap justify-start rounded-3xl p-1 sm:w-fit sm:rounded-full">
            <TabsTrigger value="hearings" className="h-auto min-h-9 rounded-full px-4 py-1.5 whitespace-normal sm:whitespace-nowrap text-muted-foreground data-[state=active]:text-ink">
              <ListOrdered aria-hidden /> {l.hearings} <span className="tnum text-muted-foreground">{card.timeline.length}</span>
            </TabsTrigger>
            <TabsTrigger value="sources" className="h-auto min-h-9 rounded-full px-4 py-1.5 whitespace-normal sm:whitespace-nowrap text-muted-foreground data-[state=active]:text-ink">
              <ShieldCheck aria-hidden /> {l.whySays}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="hearings" className="rounded-3xl border bg-card p-5 shadow-soft">
            <ol className="relative space-y-4 before:absolute before:top-2 before:bottom-2 before:left-[0.3125rem] before:w-px before:bg-border">
              {card.timeline.map((h) => (
                <li key={`${h.date}-${h.purposeRaw}`} className="relative grid grid-cols-[0.625rem_5.5rem_minmax(0,1fr)] gap-3 [overflow-wrap:anywhere]">
                  <span className={`relative mt-1.5 size-2.5 rounded-full ring-4 ring-card ${h.future ? "bg-stamp" : "bg-route-todo"}`} aria-hidden />
                  <span className={`tnum text-sm font-semibold ${h.future ? "text-stamp" : "text-ink"}`}>{h.label}</span>
                  <span>
                    <span className="font-medium">{h.stageName}</span>
                    <span className="block text-sm text-muted-foreground">“{h.purposeRaw}”</span>
                    {h.business && <span className="block text-sm text-muted-foreground">{h.business}</span>}
                  </span>
                </li>
              ))}
            </ol>
          </TabsContent>

          <TabsContent value="sources" className="rounded-3xl border bg-card p-5 shadow-soft">
            <p lang="en" className="text-sm text-muted-foreground">
              Every sentence Tareekh speaks is built from these facts in the court record. A reply that mentions any date or number not on this list is rejected before it is spoken.
            </p>
            <dl lang="en" className="mt-4 divide-y text-sm [overflow-wrap:anywhere]">
              {facts.map((f) => (
                <div key={f.id} className="grid gap-x-4 gap-y-0.5 py-2.5 sm:grid-cols-[2rem_11rem_minmax(0,1fr)]">
                  <span className="tnum text-muted-foreground max-sm:hidden">{f.id}</span>
                  <dt className="font-medium text-ink">{FACT_LABEL[f.key] ?? f.key}</dt>
                  <dd>
                    <span lang={lang}>{f.spoken}</span>
                    <span className="block text-xs text-muted-foreground">{f.source}</span>
                  </dd>
                </div>
              ))}
            </dl>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
