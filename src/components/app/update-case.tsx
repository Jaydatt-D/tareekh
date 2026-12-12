"use client";

// "Update my case": the person tells us what happened at their hearing and
// what comes next: a next date, no next date yet, or that the case was
// decided. Say it in your own words and we fill the form; check it; save.
// Their update is used for their dates, reminders and answers (the newest
// information wins), and the court record is shown beside it. An update
// can be changed later: pass `editing`.

import { useState } from "react";
import { Check, Sparkles } from "lucide-react";
import { toast } from "sonner";
import type { CaseCard } from "@/services/case-card";
import type { Lang } from "@/core/domain/types";
import { OUTCOMES, type Outcome } from "@/core/diary/overlay";
import { DIARY, type DiaryProblem } from "@/core/diary/words";
import { MORE } from "@/core/diary/words-more";
import { todayIst } from "@/core/speech/format";
import { sessionId } from "@/components/app/session";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { SlideMarker } from "@/components/ui/slide-marker";

type Draft = { happenedOn: string; stage?: string; nextDate?: string; nextStage?: string; note?: string; outcome?: Outcome; noNext?: boolean };
type Mode = "next" | "none" | "decided";
type Entry = CaseCard["diary"][number];

const select =
  "h-11 w-full rounded-lg border border-input bg-card px-3 text-[1rem] text-ink focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-50";

const modeOf = (d: { outcome?: unknown; noNext?: boolean }): Mode => (d.outcome ? "decided" : d.noNext ? "none" : "next");

export function UpdateCase({
  card,
  lang,
  onCard,
  editing,
  onDoneEditing,
}: {
  card: CaseCard;
  lang: Lang;
  onCard: (card: CaseCard) => void;
  /** An update of theirs to change, instead of adding a new one. */
  editing?: Entry;
  onDoneEditing?: () => void;
}) {
  const w = DIARY[lang];
  const m = MORE[lang];
  const today = todayIst();
  const [words, setWords] = useState("");
  // Editing one: its values in the form (the form is drawn afresh for each, by key).
  const [d, setD] = useState<Draft>(() => (editing ? { happenedOn: editing.happenedOn, stage: editing.stage, nextDate: editing.nextDate, nextStage: editing.nextStage, note: editing.note } : { happenedOn: today }));
  const [mode, setMode] = useState<Mode>(() => (editing ? modeOf(editing) : "next"));
  const [outcome, setOutcome] = useState<Outcome>(editing?.outcome ?? "won");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<DiaryProblem | null>(null);
  const url = `/api/v1/cases/${card.cnr}/diary?lang=${lang}`;
  const headers = () => ({ "content-type": "application/json", "x-session-id": sessionId() });
  // A stage read from words, as one of this case's own steps ("evidence" →
  // the plaintiff's evidence in a civil suit). Not on the route: not sure.
  const fit = (stage?: string) => card.updateStages.find((s) => s.stage === stage || s.also?.includes(stage as never))?.stage;

  async function read() {
    if (!words.trim()) return;
    setBusy(true);
    try {
      const res = await fetch(url, { method: "POST", headers: headers(), body: JSON.stringify({ words }) });
      const body = (await res.json()) as { draft: Draft | null; problem: DiaryProblem | null };
      if (body.draft) {
        setD({ ...body.draft, stage: fit(body.draft.stage), nextStage: fit(body.draft.nextStage), note: body.draft.note ?? words });
        setMode(modeOf(body.draft));
        if (body.draft.outcome) setOutcome(body.draft.outcome);
      }
      setProblem(body.problem && body.problem !== "empty" ? body.problem : null);
    } catch {
      toast.error(w.problem.bad_date);
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setWords("");
    setD({ happenedOn: today });
    setMode("next");
    setProblem(null);
    onDoneEditing?.();
  }

  async function save() {
    setBusy(true);
    setProblem(null);
    try {
      const base = { happenedOn: d.happenedOn, stage: d.stage, note: d.note };
      const what = mode === "decided" ? { outcome } : mode === "none" ? { noNext: true } : { nextDate: d.nextDate, nextStage: d.nextDate ? d.nextStage : undefined };
      const entry = Object.fromEntries(Object.entries({ ...base, ...what }).filter(([, v]) => v !== undefined && v !== ""));
      const res = await fetch(url, { method: editing ? "PATCH" : "POST", headers: headers(), body: JSON.stringify(editing ? { id: editing.id, entry } : { entry }) });
      const body = (await res.json()) as { card?: CaseCard; problem?: DiaryProblem };
      if (!res.ok || !body.card) {
        setProblem(body.problem ?? "bad_date");
        return;
      }
      onCard(body.card);
      toast.success(mode === "decided" ? m.savedDecided : d.nextDate && mode === "next" ? m.savedNext(body.card.next?.label ?? d.nextDate) : w.saved);
      reset();
    } catch {
      toast.error(w.problem.bad_date);
    } finally {
      setBusy(false);
    }
  }

  const modes: { key: Mode; label: string }[] = [
    { key: "next", label: w.nextDate },
    { key: "none", label: m.noNextLabel },
    { key: "decided", label: m.decidedLabel },
  ];

  return (
    <div className="space-y-5">
      <p className="text-[0.95rem] leading-relaxed text-ink/80">{m.hint}</p>

      {/* In their own words first: the form fills itself in. */}
      {!editing && (
        <div className="rounded-xl bg-stamp-soft/60 p-3.5">
          <Label htmlFor="update-words" className="sr-only">
            {w.read}
          </Label>
          <Textarea id="update-words" value={words} onChange={(e) => setWords(e.target.value.slice(0, 500))} placeholder={w.placeholder} rows={2} className="bg-card text-[1rem]" />
          <Button type="button" variant="secondary" onClick={read} disabled={busy || !words.trim()} className="mt-2.5 h-10 rounded-lg">
            <Sparkles aria-hidden /> {w.read}
          </Button>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="update-day">{w.day}</Label>
          <Input id="update-day" type="date" max={today} value={d.happenedOn} onChange={(e) => setD({ ...d, happenedOn: e.target.value })} className="h-11 text-[1rem]" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="update-stage">{w.whatHappened}</Label>
          <select id="update-stage" className={select} value={d.stage ?? ""} onChange={(e) => setD({ ...d, stage: e.target.value || undefined })}>
            <option value="">{w.notSure}</option>
            {card.updateStages.map((s) => (
              <option key={s.stage} value={s.stage}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* What comes next: a date, none yet, or the case is over. */}
      <div role="radiogroup" aria-label={w.nextDate} className="relative grid grid-cols-3 gap-1 rounded-lg bg-paper p-1">
        <SlideMarker match='[aria-checked="true"]' className="rounded-md bg-card shadow-soft" />
        {modes.map((o) => (
          <button
            key={o.key}
            type="button"
            role="radio"
            aria-checked={mode === o.key}
            onClick={() => setMode(o.key)}
            className={cn(
              "press relative z-[1] min-h-10 rounded-md px-2 py-1.5 text-sm leading-tight font-medium",
              mode === o.key ? "text-ink" : "text-muted-foreground hover:bg-ink/5 hover:text-ink",
            )}
          >
            {o.label}
          </button>
        ))}
      </div>

      {mode === "next" && (
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="update-next">{w.nextDate}</Label>
            <Input id="update-next" type="date" min={d.happenedOn} value={d.nextDate ?? ""} onChange={(e) => setD({ ...d, nextDate: e.target.value || undefined })} className="h-11 text-[1rem]" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="update-next-stage">{w.nextFor}</Label>
            <select id="update-next-stage" className={select} value={d.nextStage ?? ""} onChange={(e) => setD({ ...d, nextStage: e.target.value || undefined })} disabled={!d.nextDate}>
              <option value="">{w.notSure}</option>
              {card.updateStages.map((s) => (
                <option key={s.stage} value={s.stage}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}
      {mode === "decided" && (
        <div className="space-y-1.5 sm:max-w-[calc(50%-0.5rem)]">
          <Label htmlFor="update-outcome">{m.howEnded}</Label>
          <select id="update-outcome" className={select} value={outcome} onChange={(e) => setOutcome(e.target.value as Outcome)}>
            {OUTCOMES.map((o) => (
              <option key={o} value={o}>
                {m.outcomes[o]}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="space-y-1.5">
        <Label htmlFor="update-note">{w.yourNote}</Label>
        <Textarea id="update-note" value={d.note ?? ""} onChange={(e) => setD({ ...d, note: e.target.value.slice(0, 200) || undefined })} rows={2} className="text-[1rem]" />
      </div>

      {problem && (
        <p role="alert" className="rounded-lg bg-amber-soft px-3 py-2 text-sm text-amber-ink">
          {w.problem[problem]}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={save} disabled={busy} className="h-11 rounded-lg px-5">
          <Check aria-hidden /> {editing ? m.saveChanges : w.save}
        </Button>
        {editing && (
          <Button type="button" variant="ghost" onClick={reset} disabled={busy} className="h-11 rounded-lg px-4">
            {m.cancel}
          </Button>
        )}
      </div>
    </div>
  );
}
