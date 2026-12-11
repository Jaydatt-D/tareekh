"use client";

// The case page's working area: the case file, then tabs for the full
// timeline, "update my case", general rules and where each fact came from.
// The page is drawn from the court record; this browser's own updates are
// fetched with its session id and laid over it.

import { useCallback, useEffect, useState } from "react";
import { BookOpen, BriefcaseBusiness, ListOrdered, PencilLine, ShieldCheck } from "lucide-react";
import type { CaseCard } from "@/services/case-card";
import type { Lang } from "@/core/domain/types";
import { DIARY } from "@/core/diary/words";
import { RULES_UI } from "@/core/rules/topics";
import { factLabels } from "@/core/i18n/fact-labels";
import { ui } from "@/core/i18n/ui";
import { CaseFile } from "@/components/app/case-file";
import { CaseTimeline } from "@/components/app/case-timeline";
import { GeneralRules } from "@/components/app/general-rules";
import { UpdateCase } from "@/components/app/update-case";
import { LawyerPanel, useLawyerView } from "@/components/app/lawyer-panel";
import { LAWYER_WORDS } from "@/core/i18n/lawyer-words";
import { sessionId } from "@/components/app/session";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const TABS = ["hearings", "update", "lawyer", "rules", "sources"] as const;
type Tab = (typeof TABS)[number];
const trigger = "h-auto min-h-9 rounded-md px-4 py-1.5 whitespace-normal sm:whitespace-nowrap text-muted-foreground data-[state=active]:text-ink";

export function CaseWorkspace({ initial, lang, tab }: { initial: CaseCard; lang: Lang; tab?: string }) {
  const [card, setCard] = useState(initial);
  const [active, setActive] = useState<Tab>((TABS as readonly string[]).includes(tab ?? "") ? (tab as Tab) : "hearings");
  const l = ui(lang);
  const w = DIARY[lang];
  const fl = factLabels(lang);
  const url = `/api/v1/cases/${initial.cnr}/diary?lang=${lang}`;

  // This browser's own updates, laid over the court record (again after a
  // lawyer's update is accepted).
  const [reload, setReload] = useState(0);
  useEffect(() => {
    let alive = true;
    fetch(url, { headers: { "x-session-id": sessionId() } })
      .then((r) => (r.ok ? r.json() : null))
      .then((b: { card?: CaseCard } | null) => {
        if (alive && b?.card) setCard(b.card);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [url, reload]);
  const lawyer = useLawyerView(initial.cnr, lang);
  const waiting = lawyer.view?.pending.length ?? 0;

  const remove = useCallback(
    async (id: number) => {
      const res = await fetch(url, { method: "DELETE", headers: { "content-type": "application/json", "x-session-id": sessionId() }, body: JSON.stringify({ id }) }).catch(() => null);
      const b = res?.ok ? ((await res.json()) as { card?: CaseCard }) : null;
      if (b?.card) setCard(b.card);
    },
    [url],
  );

  const facts = card.facts.filter((f) => f.key !== "latest_order");

  return (
    <>
      <CaseFile card={card} lang={lang} showOpenLink={false} showTimeline={false} />

      <Tabs value={active} onValueChange={(v) => setActive(v as Tab)} className="min-w-0 gap-4">
        <TabsList className="min-h-11 w-full flex-wrap justify-start rounded-lg p-1 group-data-[orientation=horizontal]/tabs:h-auto sm:w-fit">
          <TabsTrigger value="hearings" className={trigger}>
            <ListOrdered aria-hidden /> {w.timeline} <span className="tnum text-muted-foreground">{card.timeline.length}</span>
          </TabsTrigger>
          {!card.disposed && (
            <TabsTrigger value="update" className={trigger}>
              <PencilLine aria-hidden /> {w.title}
            </TabsTrigger>
          )}
          <TabsTrigger value="lawyer" className={trigger}>
            <BriefcaseBusiness aria-hidden /> {LAWYER_WORDS[lang].tab}
            {waiting > 0 && <span className="tnum grid min-w-5 place-items-center rounded-full bg-ink px-1.5 text-xs font-semibold text-paper">{waiting}</span>}
          </TabsTrigger>
          <TabsTrigger value="rules" className={trigger}>
            <BookOpen aria-hidden /> {RULES_UI[lang].title}
          </TabsTrigger>
          <TabsTrigger value="sources" className={trigger}>
            <ShieldCheck aria-hidden /> {l.whySays}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="hearings" className="enter rounded-xl border bg-card p-5 shadow-soft">
          <CaseTimeline items={card.timeline} words={w} onRemove={remove} />
        </TabsContent>

        {!card.disposed && (
          <TabsContent value="update" id="update" className="enter rounded-xl border bg-card p-5 shadow-soft">
            <UpdateCase card={card} lang={lang} onCard={setCard} />
            {card.diary.length > 0 && (
              <div className="mt-6 border-t pt-4">
                <h3 className="text-sm font-medium text-muted-foreground">{w.youTold}</h3>
                <ul className="mt-2 divide-y">
                  {card.diary.map((e) => (
                    <li key={e.id} className="flex items-start justify-between gap-3 py-2.5 text-[0.95rem]">
                      <span className="min-w-0 [overflow-wrap:anywhere]">
                        <span className="tnum font-semibold">{e.label}</span>
                        {e.stageName && <span> · {e.stageName}</span>}
                        {e.nextLabel && (
                          <span className="block text-sm text-muted-foreground">
                            {w.nextDate}: <span className="tnum">{e.nextLabel}</span>
                          </span>
                        )}
                        {e.note && <span className="block text-sm text-muted-foreground">“{e.note}”</span>}
                      </span>
                      <button type="button" onClick={() => remove(e.id)} className="press h-9 shrink-0 rounded-lg px-2.5 text-sm font-medium text-muted-foreground hover:bg-ink/5 hover:text-ink">
                        {w.remove}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </TabsContent>
        )}

        <TabsContent value="lawyer" className="enter rounded-xl border bg-card p-5 shadow-soft">
          <LawyerPanel lang={lang} view={lawyer.view} post={lawyer.post} onAccepted={() => setReload((n) => n + 1)} />
        </TabsContent>

        <TabsContent value="rules" className="enter rounded-xl border bg-card p-5 shadow-soft">
          <GeneralRules lang={lang} />
        </TabsContent>

        <TabsContent value="sources" className="enter rounded-xl border bg-card p-5 shadow-soft">
          <p className="text-sm text-muted-foreground">{fl.note}</p>
          <dl className="mt-4 divide-y text-sm [overflow-wrap:anywhere]">
            {facts.map((f) => (
              <div key={f.id} className="grid gap-x-4 gap-y-0.5 py-2.5 sm:grid-cols-[11rem_minmax(0,1fr)]">
                <dt className="text-muted-foreground">{fl.label(f.key)}</dt>
                <dd className="text-ink">{f.spoken}</dd>
              </div>
            ))}
          </dl>
        </TabsContent>
      </Tabs>
    </>
  );
}
