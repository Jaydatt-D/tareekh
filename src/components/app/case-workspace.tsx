"use client";

// The case page's working area: tabs for the case file (the Docket's DL04
// layout), the full timeline, "update my case", the person's lawyer, general
// rules and where each fact came from.
// The page is drawn from the case as this person knows it (their updates
// applied); after they change something the page is drawn again, so the
// summary, the card and the reminder form all follow.

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { BookOpen, BriefcaseBusiness, FolderOpen, ListOrdered, PencilLine, ShieldCheck } from "lucide-react";
import type { CaseCard } from "@/services/case-card";
import type { Lang } from "@/core/domain/types";
import { DIARY } from "@/core/diary/words";
import { MORE } from "@/core/diary/words-more";
import { todayIst } from "@/core/speech/format";
import { RULES_UI } from "@/core/rules/topics";
import { factLabels } from "@/core/i18n/fact-labels";
import { ui } from "@/core/i18n/ui";
import { CaseFileTab, type FileTabTarget } from "@/components/app/case-page-file";
import { CaseTimeline } from "@/components/app/case-timeline";
import { GeneralRules } from "@/components/app/general-rules";
import { UpdateCase } from "@/components/app/update-case";
import { LawyerPanel, useLawyerView } from "@/components/app/lawyer-panel";
import { onLive } from "@/components/live-refresh";
import { LAWYER_WORDS } from "@/core/i18n/lawyer-words";
import { OPEN_FILE_EVENT } from "@/components/app/case-top-actions";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SlideMarker } from "@/components/ui/slide-marker";
import { cn } from "@/lib/utils";

const TABS = ["file", "hearings", "update", "lawyer", "rules", "sources"] as const;
type Tab = (typeof TABS)[number];
// The line under the chosen tab is a SlideMarker, so it glides from tab to tab.
const trigger = "h-auto min-h-11 flex-none rounded-none border-0 border-b-2 border-transparent bg-transparent px-1 py-2 whitespace-nowrap text-ink2 shadow-none hover:text-ink data-[state=active]:bg-transparent data-[state=active]:font-medium data-[state=active]:text-ink data-[state=active]:shadow-none group-data-[variant=default]/tabs-list:data-[state=active]:shadow-none dark:data-[state=active]:border-transparent dark:data-[state=active]:bg-transparent [&_svg]:transition-transform [&_svg]:duration-220 hover:[&_svg]:scale-110";

export function CaseWorkspace({
  initial,
  lang,
  tab,
  summary,
  listen,
  remind,
  help,
  about,
  advice,
  readOnly = false,
}: {
  initial: CaseCard;
  lang: Lang;
  tab?: string;
  summary: string;
  listen: React.ReactNode;
  remind: React.ReactNode;
  help: React.ReactNode;
  about?: React.ReactNode;
  advice?: React.ReactNode;
  /** The court record only (staff opening a case from the console): no one's own updates, lawyers or edits. */
  readOnly?: boolean;
}) {
  const [card, setCardOnly] = useState(initial);
  const [editing, setEditing] = useState<CaseCard["diary"][number] | undefined>();
  const router = useRouter();
  const m = MORE[lang];
  const [active, setActive] = useState<Tab>((TABS as readonly string[]).includes(tab ?? "") ? (tab as Tab) : "file");
  const l = ui(lang);
  const w = DIARY[lang];
  const fl = factLabels(lang);
  const url = `/api/v1/cases/${initial.cnr}/diary?lang=${lang}`;

  // This browser's own updates, laid over the court record (again after a
  // lawyer's update is accepted).
  const [reload, setReload] = useState(0);
  useEffect(() => {
    if (readOnly) return;
    let alive = true;
    fetch(url)
      .then((r) => (r.ok ? r.json() : null))
      .then((b: { card?: CaseCard } | null) => {
        if (alive && b?.card) setCardOnly(b.card);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [url, reload, readOnly]);
  // Something changed elsewhere (their lawyer sent or they accepted an update): load again.
  useEffect(() => (readOnly ? undefined : onLive(() => setReload((n) => n + 1))), [readOnly]);
  const lawyer = useLawyerView(initial.cnr, lang, !readOnly);
  const waiting = lawyer.view?.pending.length ?? 0;
  // Their lawyer sent something while the page was open: say so, with a way to it.
  const seen = useRef<{ pending: Set<number>; messages: Set<number> } | null>(null);
  useEffect(() => {
    const v = lawyer.view;
    if (!v) return;
    const now = { pending: new Set(v.pending.map((r) => r.id)), messages: new Set(v.messages.map((m) => m.id)) };
    const before = seen.current;
    seen.current = now;
    if (!before) return;
    const lw = LAWYER_WORDS[lang];
    const open = {
      label: lw.tab,
      onClick: () => {
        setActive("lawyer");
        requestAnimationFrame(() => document.getElementById("case-tabs")?.scrollIntoView({ behavior: "smooth", block: "start" }));
      },
    };
    const update = v.pending.find((r) => !before.pending.has(r.id));
    if (update) toast(`${update.lawyer ?? lw.tab} ${lw.wantsToAdd}`, { id: `lawyer-update-${update.id}`, description: update.draft.note, action: open });
    const message = v.messages.find((m) => !before.messages.has(m.id));
    if (message) toast(`${lw.messages}${message.lawyer ? ` · ${message.lawyer}` : ""}`, { id: `lawyer-message-${message.id}`, description: message.text, action: open });
  }, [lawyer.view, lang]);

  // A change they made: the new card now, and the page (summary, reminders) drawn again.
  const setCard = useCallback(
    (c: CaseCard) => {
      setCardOnly(c);
      router.refresh();
    },
    [router],
  );

  const remove = useCallback(
    async (id: number) => {
      const res = await fetch(url, { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ id }) }).catch(() => null);
      const b = res?.ok ? ((await res.json()) as { card?: CaseCard }) : null;
      if (b?.card) setCard(b.card);
      if (editing?.id === id) setEditing(undefined);
    },
    [url, setCard, editing],
  );

  // "My case is at this step now", picked on the progress: an update for today.
  const setStage = useCallback(
    async (stage: string) => {
      const res = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ entry: { happenedOn: todayIst(), stage } }),
      }).catch(() => null);
      const b = res?.ok ? ((await res.json()) as { card?: CaseCard }) : null;
      if (b?.card) {
        setCard(b.card);
        toast.success(w.saved);
      } else toast.error(w.problem.bad_date);
    },
    [url, setCard, w],
  );

  // A link in the case file to another tab: open it, and bring the tabs into view.
  const goTo = useCallback((t: FileTabTarget) => {
    setActive(t);
    requestAnimationFrame(() => document.getElementById("case-tabs")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }, []);

  // The top bar's "Remind me": the case file, scrolled to its reminder form.
  useEffect(() => {
    const open = (e: Event) => {
      setActive("file");
      const id = (e as CustomEvent<string>).detail;
      requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "center" }));
    };
    window.addEventListener(OPEN_FILE_EVENT, open);
    return () => window.removeEventListener(OPEN_FILE_EVENT, open);
  }, []);

  const facts = card.facts.filter((f) => f.key !== "latest_order");

  return (
    <>
      <Tabs id="case-tabs" value={active} onValueChange={(v) => setActive(v as Tab)} className="min-w-0 scroll-mt-4 gap-5">
        {/* Phones: one row you swipe sideways. Wider: the tabs wrap, so a mouse reaches every one. */}
        <TabsList className="relative min-h-11 w-full flex-wrap justify-start gap-x-6 rounded-none border-b border-rule bg-transparent p-0 group-data-[orientation=horizontal]/tabs:h-auto @max-xl/main:flex-nowrap @max-xl/main:overflow-x-auto @max-xl/main:overflow-y-hidden @max-xl/main:[scrollbar-width:none] @max-xl/main:[&::-webkit-scrollbar]:hidden">
          <SlideMarker match='[data-state="active"]' variant="underline" />
          <TabsTrigger value="file" className={trigger}>
            <FolderOpen aria-hidden /> {l.caseFile}
          </TabsTrigger>
          <TabsTrigger value="hearings" className={trigger}>
            <ListOrdered aria-hidden /> {w.timeline} <span className="tnum text-muted-foreground">{card.timeline.length}</span>
          </TabsTrigger>
          {/* Always there: a decided case can be reopened, a date moved either way. */}
          {!readOnly && (
            <TabsTrigger value="update" className={trigger}>
              <PencilLine aria-hidden /> {w.title}
            </TabsTrigger>
          )}
          {!readOnly && (
            <TabsTrigger value="lawyer" className={trigger}>
              <BriefcaseBusiness aria-hidden /> {LAWYER_WORDS[lang].tab}
              {waiting > 0 && <span className="tnum grid min-w-5 place-items-center rounded-full bg-ink px-1.5 text-xs font-semibold text-paper">{waiting}</span>}
            </TabsTrigger>
          )}
          <TabsTrigger value="rules" className={trigger}>
            <BookOpen aria-hidden /> {RULES_UI[lang].title}
          </TabsTrigger>
          <TabsTrigger value="sources" className={trigger}>
            <ShieldCheck aria-hidden /> {l.whySays}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="file">
          <CaseFileTab
            card={card}
            lang={lang}
            summary={summary}
            listen={listen}
            remind={remind}
            help={help}
            lawyers={lawyer.view?.lawyers}
            onSetStage={readOnly ? undefined : setStage}
            onTab={goTo}
            about={about}
            advice={advice}
          />
        </TabsContent>

        <TabsContent value="hearings" className="enter rounded-2xl border bg-sheet p-5">
          <CaseTimeline items={card.timeline} words={w} onRemove={readOnly ? undefined : remove} />
        </TabsContent>

        {!readOnly && <TabsContent value="update" id="update" className="enter rounded-2xl border bg-sheet p-5">
          <UpdateCase key={editing?.id ?? "new"} card={card} lang={lang} onCard={setCard} editing={editing} onDoneEditing={() => setEditing(undefined)} />
          {card.diary.length > 0 && (
            <div className="mt-6 border-t pt-4">
              <h3 className="label">{m.updates}</h3>
              <ul className="mt-2 divide-y">
                {card.diary.map((e) => (
                  <li key={e.id} className={cn("flex items-start justify-between gap-3 py-2.5 text-[0.95rem]", editing?.id === e.id && "-mx-2 rounded-lg bg-forest-soft/60 px-2")}>
                    <span className="min-w-0 [overflow-wrap:anywhere]">
                      <span className="tnum font-semibold">{e.label}</span>
                      {e.stageName && <span> · {e.stageName}</span>}
                      {e.outcome ? (
                        <span className="block text-sm text-muted-foreground">
                          {m.decidedLabel}: {m.outcomes[e.outcome]}
                        </span>
                      ) : e.noNext ? (
                        <span className="block text-sm text-muted-foreground">{m.noNextLabel}</span>
                      ) : (
                        e.nextLabel && (
                          <span className="block text-sm text-muted-foreground">
                            {w.nextDate}: <span className="tnum">{e.nextLabel}</span>
                          </span>
                        )
                      )}
                      {e.note && <span className="block text-sm text-muted-foreground">“{e.note}”</span>}
                    </span>
                    <span className="flex shrink-0 gap-1">
                      <button type="button" onClick={() => {
                          setEditing(e);
                          document.getElementById("update")?.scrollIntoView({ behavior: "smooth", block: "start" });
                        }} className="press h-9 rounded-lg px-2.5 text-sm font-medium text-forest hover:bg-forest-soft">
                        {m.edit}
                      </button>
                      <button type="button" onClick={() => remove(e.id)} className="press h-9 rounded-lg px-2.5 text-sm font-medium text-muted-foreground hover:bg-ink/5 hover:text-ink">
                        {w.remove}
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </TabsContent>}

        {!readOnly && (
          <TabsContent value="lawyer" className="enter rounded-2xl border bg-sheet p-5">
            <LawyerPanel lang={lang} view={lawyer.view} post={lawyer.post} onAccepted={() => {
                setReload((n) => n + 1);
                router.refresh();
              }} />
          </TabsContent>
        )}

        <TabsContent value="rules" className="enter rounded-2xl border bg-sheet p-5">
          <GeneralRules lang={lang} />
        </TabsContent>

        <TabsContent value="sources" className="enter rounded-2xl border bg-sheet p-5">
          <p className="text-sm text-muted-foreground">{fl.note}</p>
          <dl className="mt-4 divide-y text-sm [overflow-wrap:anywhere]">
            {facts.map((f) => (
              <div key={f.id} className="grid gap-x-4 gap-y-0.5 py-2.5 sm:grid-cols-[11rem_minmax(0,1fr)]">
                <dt className="label self-center">{fl.label(f.key)}</dt>
                <dd className="text-ink">{f.spoken}</dd>
              </div>
            ))}
          </dl>
        </TabsContent>
      </Tabs>
    </>
  );
}
