"use client";

// The case page's "Your lawyer" tab: give your own lawyer a one-time code
// (that is the consent), accept or decline the updates they send, read their
// reminders, and remove them at any time. Nothing a lawyer sends reaches the
// case until the person accepts it here.

import { cn } from "@/lib/utils";
import { useCallback, useEffect, useState } from "react";
import { Check, KeyRound, MessageSquareText, UserRound, Volume2, X } from "lucide-react";
import type { Lang, StageCode } from "@/core/domain/types";
import { DIARY } from "@/core/diary/words";
import { LANGS, phraseLang } from "@/core/i18n/languages";
import { ui } from "@/core/i18n/ui";
import { LAWYER_WORDS } from "@/core/i18n/lawyer-words";
import { stageText } from "@/core/lexicon/stages";
import { shortDate } from "@/core/speech/format";
import { speak } from "@/components/app/voice-io";
import { onLive } from "@/components/live-refresh";

type Draft = { happenedOn: string; stage?: StageCode; nextDate?: string; nextStage?: StageCode; note?: string };
export type LawyerView = {
  lawyers: { id: number; name: string; enrolment: string; since: string }[];
  pending: { id: number; lawyer?: string; draft: Draft; createdAt: string }[];
  messages: { id: number; lawyer?: string; kind: "reminder" | "note"; text: string; sendOn: string }[];
  /** Updates answered in the last 30 days: what became of each. */
  answered?: { id: number; lawyer?: string; draft: Draft; accepted: boolean; decidedAt?: string }[];
};

/** enabled: false for a read-only view (nobody's own case): nothing is asked for. */
export function useLawyerView(cnr: string, lang: Lang, enabled = true) {
  const url = `/api/v1/cases/${cnr}/lawyer?lang=${lang}`;
  const [view, setView] = useState<LawyerView | null>(null);
  // Loaded again when the lawyer sends something (see LiveRefresh).
  const [tick, setTick] = useState(0);
  useEffect(() => (enabled ? onLive(() => setTick((n) => n + 1)) : undefined), [enabled]);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    fetch(url)
      .then((r) => (r.ok ? r.json() : null))
      .then((b: LawyerView | null) => alive && b && setView(b))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [url, enabled, tick]);
  const post = useCallback(
    async (body: object) => {
      const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
      const b = res?.ok ? await res.json() : null;
      if (b && "lawyers" in b) setView(b as LawyerView);
      return b;
    },
    [url],
  );
  return { view, post };
}

export function LawyerPanel({ lang, view, post, onAccepted }: { lang: Lang; view: LawyerView | null; post: (body: object) => Promise<unknown>; onAccepted: () => void }) {
  const w = LAWYER_WORDS[lang];
  const d = DIARY[lang];
  const pl = phraseLang(lang);
  const [code, setCode] = useState<string | null>(null);
  const [busy, setBusy] = useState<number | "share" | null>(null);

  const share = async () => {
    setBusy("share");
    const b = (await post({ action: "share" })) as { code?: string } | null;
    setCode(b?.code ?? null);
    setBusy(null);
  };
  const answer = async (id: number, action: "accept" | "decline" | "remove") => {
    setBusy(id);
    await post({ action, id });
    setBusy(null);
    if (action === "accept") onAccepted();
  };

  return (
    <div className="space-y-6">
      {view && view.pending.length > 0 && (
        <ul className="stagger space-y-3">
          {view.pending.map((r) => (
            <li
              key={r.id}
              className={cn("arrive rounded-xl border-2 border-ink/80 p-4 transition-[opacity,transform,filter] duration-300 ease-out", busy === r.id && "pointer-events-none scale-[0.98] opacity-50 blur-[0.5px]")}
            >
              <p className="font-semibold">
                {r.lawyer} <span className="font-normal text-muted-foreground">{w.wantsToAdd}</span>
              </p>
              <p className="tnum mt-2 text-[0.95rem]">
                {shortDate(r.draft.happenedOn, lang)}
                {r.draft.stage && <> · {stageText(r.draft.stage, pl).name}</>}
              </p>
              {r.draft.nextDate && (
                <p className="text-sm text-muted-foreground">
                  {d.nextDate}: <span className="tnum">{shortDate(r.draft.nextDate, lang)}</span>
                  {r.draft.nextStage && <> · {stageText(r.draft.nextStage, pl).name}</>}
                </p>
              )}
              {r.draft.note && <p className="mt-1 text-sm text-muted-foreground">“{r.draft.note}”</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" disabled={busy === r.id} onClick={() => answer(r.id, "accept")} className="press inline-flex h-10 items-center gap-1.5 rounded-lg bg-ink px-4 text-sm font-semibold text-paper hover:bg-ink/90 disabled:opacity-60">
                  <Check className="size-4" aria-hidden /> {w.accept}
                </button>
                <button type="button" disabled={busy === r.id} onClick={() => answer(r.id, "decline")} className="press inline-flex h-10 items-center gap-1.5 rounded-lg border px-4 text-sm font-medium hover:bg-ink/5 disabled:opacity-60">
                  <X className="size-4" aria-hidden /> {w.decline}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {view && (view.answered?.length ?? 0) > 0 && (
        <ul className="stagger space-y-2">
          {view.answered!.map((r) => (
            <li key={r.id} className={cn("arrive rounded-xl border p-3.5", r.accepted ? "border-forest/40 bg-forest/5" : "opacity-75")}>
              <p className="flex items-center gap-1.5 text-sm font-semibold">
                {r.accepted ? <Check className="tick-in size-4 text-forest" aria-hidden /> : <X className="tick-in size-4" aria-hidden />}
                {r.accepted ? w.added : w.declined}
                <span className="font-normal text-muted-foreground">· {r.lawyer}</span>
              </p>
              <p className="tnum mt-1 text-[0.95rem]">
                {shortDate(r.draft.happenedOn, lang)}
                {r.draft.stage && <> · {stageText(r.draft.stage, pl).name}</>}
                {r.draft.nextDate && (
                  <>
                    {" "}· {d.nextDate}: {shortDate(r.draft.nextDate, lang)}
                  </>
                )}
              </p>
              {r.draft.note && <p className="mt-0.5 text-sm text-muted-foreground">“{r.draft.note}”</p>}
            </li>
          ))}
        </ul>
      )}

      {view && view.messages.length > 0 && (
        <section>
          <h3 className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
            <MessageSquareText className="size-4" aria-hidden /> {w.messages}
          </h3>
          <ul className="stagger mt-2 divide-y">
            {view.messages.map((m) => (
              <li key={m.id} className="arrive flex items-start gap-3 py-2.5 text-[0.95rem]">
                <span className="min-w-0 flex-1">
                  <span className="[overflow-wrap:anywhere]">{m.text}</span>
                  <span className="tnum block text-sm text-muted-foreground">
                    {m.lawyer} · {shortDate(m.sendOn, lang)}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => void speak({ text: m.text, bcp47: LANGS[lang].bcp47, lang })}
                  className="press inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium text-muted-foreground hover:bg-ink/5 hover:text-ink"
                >
                  <Volume2 className="size-4" aria-hidden /> {ui(lang).listen}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        {view && view.lawyers.length > 0 ? (
          <ul className="stagger divide-y">
            {view.lawyers.map((l) => (
              <li key={l.id} className="arrive flex items-center justify-between gap-3 py-2.5">
                <span className="flex min-w-0 items-center gap-2.5">
                  <UserRound className="size-5 shrink-0 text-muted-foreground" aria-hidden />
                  <span className="min-w-0">
                    <span className="block font-semibold">{l.name}</span>
                    <span className="block text-sm text-muted-foreground">{w.follows}</span>
                  </span>
                </span>
                <button type="button" disabled={busy === l.id} onClick={() => answer(l.id, "remove")} className="press h-9 shrink-0 rounded-lg px-2.5 text-sm font-medium text-muted-foreground hover:bg-ink/5 hover:text-ink">
                  {w.remove}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground">{w.none}</p>
        )}
        <p className="mt-4 text-[0.95rem]">{w.intro}</p>
        {code ? (
          <div className="mt-3 rounded-xl bg-muted p-4" aria-live="polite">
            <p className="text-sm text-muted-foreground">{w.codeIs}</p>
            <p className="tnum mt-1 text-3xl font-semibold tracking-[0.2em]">{code}</p>
            <p className="mt-1 text-sm text-muted-foreground">{w.codeNote}</p>
          </div>
        ) : (
          <button type="button" disabled={busy === "share"} onClick={share} className="press mt-3 inline-flex h-11 items-center gap-2 rounded-lg border px-4 font-medium hover:bg-ink/5 disabled:opacity-60">
            <KeyRound className="size-4" aria-hidden /> {w.share}
          </button>
        )}
      </section>
    </div>
  );
}
