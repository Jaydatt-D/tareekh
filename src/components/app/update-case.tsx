"use client";

// "Update my case": the person tells us what happened at their hearing and
// the next date they were given. Say it in your own words and we fill the
// form; check it; save. It shows on the same progress bar and timeline,
// marked as theirs. The court record itself is never changed.

import { useState } from "react";
import { Check, Sparkles } from "lucide-react";
import { toast } from "sonner";
import type { CaseCard } from "@/services/case-card";
import type { Lang } from "@/core/domain/types";
import { DIARY, type DiaryProblem } from "@/core/diary/words";
import { todayIst } from "@/core/speech/format";
import { sessionId } from "@/components/app/session";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

type Draft = { happenedOn: string; stage?: string; nextDate?: string; nextStage?: string; note?: string };

const select =
  "h-11 w-full rounded-lg border border-input bg-card px-3 text-[1rem] text-ink focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none";

export function UpdateCase({ card, lang, onCard }: { card: CaseCard; lang: Lang; onCard: (card: CaseCard) => void }) {
  const w = DIARY[lang];
  const today = todayIst();
  const [words, setWords] = useState("");
  const [d, setD] = useState<Draft>({ happenedOn: today });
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
      if (body.draft) setD({ ...body.draft, stage: fit(body.draft.stage), nextStage: fit(body.draft.nextStage), note: body.draft.note ?? words });
      setProblem(body.problem && body.problem !== "empty" ? body.problem : null);
    } catch {
      toast.error(w.problem.bad_date);
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    setBusy(true);
    setProblem(null);
    try {
      const entry = Object.fromEntries(Object.entries(d).filter(([, v]) => v !== undefined && v !== ""));
      const res = await fetch(url, { method: "POST", headers: headers(), body: JSON.stringify({ entry }) });
      const body = (await res.json()) as { card?: CaseCard; problem?: DiaryProblem };
      if (!res.ok || !body.card) {
        setProblem(body.problem ?? "bad_date");
        return;
      }
      onCard(body.card);
      setWords("");
      setD({ happenedOn: today });
      toast.success(w.saved);
    } catch {
      toast.error(w.problem.bad_date);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <p className="text-[0.95rem] leading-relaxed text-ink/80">{w.hint}</p>

      {/* In their own words first: the form fills itself in. */}
      <div className="rounded-xl bg-stamp-soft/60 p-3.5">
        <Label htmlFor="update-words" className="sr-only">
          {w.read}
        </Label>
        <Textarea id="update-words" value={words} onChange={(e) => setWords(e.target.value.slice(0, 500))} placeholder={w.placeholder} rows={2} className="bg-card text-[1rem]" />
        <Button type="button" variant="secondary" onClick={read} disabled={busy || !words.trim()} className="mt-2.5 h-10 rounded-lg">
          <Sparkles aria-hidden /> {w.read}
        </Button>
      </div>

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
      <div className="space-y-1.5">
        <Label htmlFor="update-note">{w.yourNote}</Label>
        <Textarea id="update-note" value={d.note ?? ""} onChange={(e) => setD({ ...d, note: e.target.value.slice(0, 200) || undefined })} rows={2} className="text-[1rem]" />
      </div>

      {problem && (
        <p role="alert" className="rounded-lg bg-amber-soft px-3 py-2 text-sm text-amber-ink">
          {w.problem[problem]}
        </p>
      )}
      <Button type="button" onClick={save} disabled={busy} className="h-11 rounded-lg px-5">
        <Check aria-hidden /> {w.save}
      </Button>
    </div>
  );
}
