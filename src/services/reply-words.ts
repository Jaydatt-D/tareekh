// The words of a reply. The app decides what happens and what is true; the
// model says it, like a person would. Call 1's own reply is used when the
// app adds nothing new; call 2 (speak) words what the app found. The
// template is what is sent when the model is off, slow, or gets it wrong.

import { llm } from "@/adapters";
import type { TurnKind, TurnResult } from "@/services/turn-service";
import type { Lang } from "@/core/domain/types";
import type { Remembered } from "@/core/dialogue/memory";

/** Replies that carry facts the model did not have in call 1: call 2 words them. */
export const NEW_FACT_KINDS: TurnKind[] = ["confirm", "choose", "answer", "not_found", "partial_cnr", "reminder_set", "reminders_stopped", "confirm_stop", "confirm_phone", "ask_phone", "assist_queued", "case_saved", "diary_confirm", "diary_saved", "no_case"];

/** Kept word for word: a free model once named the wrong side to be paid in an order. */
const NEVER_REWORDED: TurnKind[] = ["order_explained"];

/** Model time allowed per turn, and the least worth starting call 2 with. */
const TURN_BUDGET_MS = 8_000;
const MIN_FOR_SPEAK_MS = 1_500;
const LONGEST = 450;

export type WordsContext = {
  lang: Lang;
  langPinned: boolean;
  /** What the person said this turn ("" for a button tap). */
  message: string;
  history: Remembered[];
  /** Call 1's reply, if it ran. */
  drafted: { reply?: string; guidance: boolean } | null;
  /** The open case's facts as spoken, for call 2. */
  facts?: { key: string; spoken: string }[];
  /** Model time already used this turn. */
  spentMs: number;
};

export type Words = { text: string; by: "model" | "template"; guardReasons?: string[] };

/** At most 450 characters, cut after the last full sentence that fits. */
export function capWords(text: string): string {
  const t = text.trim();
  if (t.length <= LONGEST) return t;
  const head = t.slice(0, LONGEST);
  const end = Math.max(...[". ", "? ", "! ", "। ", "॥ "].map((m) => head.lastIndexOf(m.trim())));
  return end > 80 ? head.slice(0, end + 1).trim() : head.trim();
}

export async function wordsFor(draft: Pick<TurnResult, "kind" | "text">, ctx: WordsContext): Promise<Words> {
  const template: Words = { text: draft.text, by: "template" };
  if (NEVER_REWORDED.includes(draft.kind)) return template;
  if (ctx.drafted?.reply && !NEW_FACT_KINDS.includes(draft.kind)) return { text: capWords(ctx.drafted.reply), by: "model" };
  if (!llm.available("understand") || TURN_BUDGET_MS - ctx.spentMs < MIN_FOR_SPEAK_MS) return template;
  const said = await llm.speak({ lang: ctx.lang, langPinned: ctx.langPinned, message: ctx.message, history: ctx.history, draft: draft.text, facts: ctx.facts }).catch(() => null);
  return said ? { text: capWords(said.text), by: "model" } : template;
}
