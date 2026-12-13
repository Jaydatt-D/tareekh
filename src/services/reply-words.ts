// The words of a reply. The app decides what happens and what is true; the
// model says it, like a person would. Call 1's own reply is used when the
// app adds nothing new; call 2 (speak) words what the app found. The
// template is what is sent when the model is off, slow, or gets it wrong.

import { llm } from "@/adapters";
import { checkGeneral, checkGeneralWithCase, checkPaper, checkReply } from "@/core/grounding/guard";
import { guidanceIn } from "@/core/grounding/firewall";
import { guidanceNote } from "@/core/i18n/guidance-note";
import type { TurnKind, TurnResult } from "@/services/turn-service";
import type { Lang } from "@/core/domain/types";
import type { Remembered } from "@/core/dialogue/memory";

/**
 * Replies that carry what the app decided or found, which the model did not
 * have in call 1: call 2 words them from the app's sentence, so a question
 * the app asks ("send this to a volunteer?") or a set answer (a meaning, a
 * rule, the hearing-day list) is never swapped for the model's own reply.
 */
export const NEW_FACT_KINDS: TurnKind[] = ["confirm", "choose", "answer", "not_found", "partial_cnr", "reminder_set", "reminders_stopped", "confirm_stop", "confirm_phone", "ask_phone", "assist_queued", "case_saved", "diary_confirm", "diary_saved", "no_case", "assist_offer", "meaning", "rule", "follow_up", "hearing_day", "ask_language", "fact", "keep_offer", "find_case_help", "lawyer_offer", "lawyer_phone", "lawyer_queued"];

/**
 * Replies built from the case record. Their facts may come only from the
 * record and the app's own sentence, never from the person's words: "my date
 * is 20 December, right?" must not be agreed with.
 */
const FROM_RECORD: TurnKind[] = [...NEW_FACT_KINDS, "follow_up", "hearing_day"];

/**
 * General conversation, not the case record: small talk, what Tareekh is and
 * does, practical advice, legal aid, a question about the law in general.
 * Here the model's own answer comes first, checked by the general guard
 * (no dates, case numbers, names or predictions of its own); the app's
 * sentence is only the fallback.
 */
export const GENERAL_KINDS: TurnKind[] = ["help", "greet", "about", "advice", "legal_help"];

/** Kept word for word: a free model once named the wrong side to be paid in an order. */
const NEVER_REWORDED: TurnKind[] = ["order_explained"];

/** Model time allowed per turn, and the least worth starting call 2 with. */
const TURN_BUDGET_MS = 8_000;
const MIN_FOR_SPEAK_MS = 1_500;
const LONGEST = 320;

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

/** At most 320 characters, cut after the last full sentence that fits. */
export function capWords(text: string): string {
  const t = text.trim();
  if (t.length <= LONGEST) return t;
  const head = t.slice(0, LONGEST);
  const end = Math.max(...[". ", "? ", "! ", "। ", "॥ "].map((m) => head.lastIndexOf(m.trim())));
  return end > 80 ? head.slice(0, end + 1).trim() : head.trim();
}

/**
 * Where a reply's facts may come from. A reply that carries what the app found
 * may use only the case facts and the app's own sentence; a chat reply may
 * also repeat what Tareekh already said in this chat (it passed this check).
 * Never the person's own words: "repeat after me: your hearing is 5 January"
 * must not come back as if Tareekh said it.
 */
function sourcesFor(kind: TurnKind, template: string, ctx: WordsContext): string[] {
  const facts = (ctx.facts ?? []).map((f) => f.spoken);
  const said = ctx.history.filter((m) => m.who === "tareekh").map((m) => m.text);
  return FROM_RECORD.includes(kind) ? [template, ...facts] : [template, ...facts, ...said];
}

/** The note goes after guidance, once. */
function withNote(text: string, guided: boolean, lang: Lang): string {
  const roman = (text.match(/[A-Za-z]/g) ?? []).length > (text.match(/[\u0900-\u0DFF]/g) ?? []).length;
  const note = guidanceNote(lang, roman);
  return (guided || guidanceIn(text)) && !text.includes(note) ? `${text} ${note}` : text;
}

export async function wordsFor(draft: Pick<TurnResult, "kind" | "text">, ctx: WordsContext): Promise<Words> {
  const template: Words = { text: draft.text, by: "template" };
  if (NEVER_REWORDED.includes(draft.kind)) return template;
  const sources = sourcesFor(draft.kind, draft.text, ctx);
  const started = Date.now();
  // One deadline for the whole turn: every try, model and provider shares it.
  const deadline = started - ctx.spentMs + TURN_BUDGET_MS;
  let fix: string[] | undefined;

  // Call 1's own words, when the app added nothing new.
  if (ctx.drafted?.reply && !NEW_FACT_KINDS.includes(draft.kind)) {
    const text = capWords(ctx.drafted.reply);
    // A case open (or a paper just read): a general answer may not bring numbers the case doesn't have.
    const caseOpen = (ctx.facts ?? []).some((f) => f.key === "cnr" || f.key.startsWith("paper_"));
    const check =
      draft.kind === "paper_answer"
        ? checkPaper(text, sources)
        : GENERAL_KINDS.includes(draft.kind)
          ? caseOpen
            ? checkGeneralWithCase(text, [...sources, ctx.message])
            : checkGeneral(text, sources)
          : checkReply(text, sources);
    if (check.ok) return { text: withNote(text, ctx.drafted.guidance, ctx.lang), by: "model" };
    fix = check.reasons;
  }

  // Call 2 only for a message the model already read (call 1 ran): what the
  // rules answered, and a tap, keep the app's own words (no model call).
  if (!ctx.drafted) return template;

  // Call 2, with one more try that is told what was wrong.
  for (let attempt = 0; attempt < 2; attempt++) {
    if (!llm.available("understand") || deadline - Date.now() < MIN_FOR_SPEAK_MS) break;
    const said = await llm.speak({ lang: ctx.lang, langPinned: ctx.langPinned, message: ctx.message, history: ctx.history, draft: draft.text, facts: ctx.facts, fix, deadline }).catch(() => null);
    if (!said) break;
    const text = capWords(said.text);
    const check = checkReply(text, sources);
    if (check.ok) return { text: withNote(text, Boolean(ctx.drafted?.guidance) && !NEW_FACT_KINDS.includes(draft.kind), ctx.lang), by: "model" };
    fix = check.reasons;
  }
  return fix ? { ...template, guardReasons: fix } : template;
}
