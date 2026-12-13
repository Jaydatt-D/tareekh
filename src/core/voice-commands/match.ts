// Page commands by rules: what was said, against what this page can do.
// Only an action the page listed can come out. Anything that changes data
// comes out as "confirm": it is read back and waits for a spoken or tapped
// yes. Opening, going back and reading run straight away.

import type { Lang, StageCode } from "@/core/domain/types";
import { datesIn, resolveDate } from "@/core/diary/parse";
import { phraseLang } from "@/core/i18n/languages";
import { TERM_WORDS, stageText } from "@/core/lexicon/stages";
import { languageCommand } from "@/core/nlu/commands";
import { isNo, isYes } from "@/core/nlu/rules";
import { keyTokens, phoneticKey, phraseScore, similarity } from "@/core/resolve/phonetic";
import { addDays, longDate } from "@/core/speech/format";
import type { ActionNeed, ActionTarget, Chosen, CommandChip, PageAction } from "./types";
import { chipPhrase, COMMAND_WORDS, PHRASES } from "./words";

export type Decision =
  | { type: "do" | "confirm"; action: PageAction; chosen: Chosen; confirmed?: boolean }
  | { type: "cancel" }
  | { type: "language"; lang: Lang }
  | { type: "ask"; action: PageAction; missing: ActionNeed; options?: ActionTarget[] }
  | { type: "none" };

/** Lower case, letters and digits only, apostrophes dropped ("tomorrow's" → "tomorrows"), padded with spaces. */
export function norm(text: string): string {
  const t = text
    .toLowerCase()
    .normalize("NFC")
    .replace(/['’]/g, "")
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  return t ? ` ${t} ` : "";
}

const ASCII = /^[\x20-\x7e]+$/;

/** How strongly a phrase was said: its length when heard (whole words for Latin), 0 when not. */
export function phraseHit(normText: string, phrase: string): number {
  const p = norm(phrase);
  if (!p) return 0;
  // Latin phrases match whole words ("back" not in "feedback"); Indic ones
  // match inside words too, since endings vary ("ಆದೇಶವನ್ನು").
  const hit = ASCII.test(p) ? normText.includes(p) : normText.includes(p.trim());
  return hit ? p.trim().length : 0;
}

function phrasesOf(a: PageAction): string[] {
  const table = PHRASES[a.id];
  const shared = table ? Object.values(table).flat() : [];
  return [...shared, ...(a.phrases ?? []), a.say ?? "", a.label];
}

const wordCount = (normText: string) => normText.trim().split(" ").filter(Boolean).length;

/** How well each target was named, best first. */
export function rankTargets(targets: ActionTarget[], text: string): { target: ActionTarget; score: number }[] {
  const spoken = keyTokens(text);
  const out = targets.map((target) => {
    const names = [target.name, ...(target.aliases ?? [])];
    let score = 0;
    for (const n of names) score = Math.max(score, phraseScore(n, spoken));
    // A first name or a surname alone ("Meena", "the Sharma case"). Each more
    // word of it said counts a little more ("Meena, arguments" over "Meena").
    const hits = new Set<string>();
    for (const n of names) {
      for (const w of keyTokens(n)) {
        // Short keys ("min" for Meena) must match exactly; longer ones may differ a little.
        if (w.length < 3) continue;
        const need = w.length === 3 ? 1 : 0.85;
        if (spoken.some((s) => similarity(w, s) >= need)) hits.add(w);
      }
    }
    if (hits.size) score = Math.max(score, Math.min(0.95, 0.8 + 0.02 * (hits.size - 1)));
    return { target, score };
  });
  return out.filter((r) => r.score > 0).sort((a, b) => b.score - a.score);
}

const NAMED = 0.8;

const WEEKDAYS: string[][] = [
  ["sunday", "ravivar", "raviwar", "itwar", "रविवार", "इतवार"],
  ["monday", "somvar", "somwar", "सोमवार"],
  ["tuesday", "mangalvar", "mangalwar", "मंगलवार"],
  ["wednesday", "budhvar", "budhwar", "बुधवार"],
  ["thursday", "guruvar", "guruwar", "brihaspativar", "गुरुवार", "बृहस्पतिवार"],
  ["friday", "shukravar", "shukrawar", "शुक्रवार"],
  ["saturday", "shanivar", "shaniwar", "शनिवार"],
];
const TODAY = ["today", "aaj", "आज"];
const TOMORROW = ["tomorrow", "tomorrows", "kal", "कल"];
const DAY_AFTER = ["day after tomorrow", "parso", "parson", "परसों"];

/** A date said for something ahead: "20 January", "Friday", "kal". */
export function dateIn(text: string, today: string): string | undefined {
  const found = datesIn(text)[0];
  if (found) {
    const iso = resolveDate(found, true, today);
    if (iso) return iso;
  }
  const t = norm(text);
  if (!t) return undefined;
  if (DAY_AFTER.some((w) => phraseHit(t, w))) return addDays(today, 2);
  if (TOMORROW.some((w) => phraseHit(t, w))) return addDays(today, 1);
  const now = new Date(`${today}T12:00:00Z`).getUTCDay();
  for (let d = 0; d < 7; d++) {
    if (WEEKDAYS[d].some((w) => phraseHit(t, w))) return addDays(today, (d - now + 7) % 7 || 7);
  }
  if (TODAY.some((w) => phraseHit(t, w))) return today;
  return undefined;
}

/** A court stage named in what was said ("arguments", "bahas", "गवाही"). */
export function stageIn(text: string): StageCode | undefined {
  return TERM_WORDS.find((t) => t.words.test(text))?.stage;
}

/** Words that start a command, not its message. */
const LEAD = new Set(
  [
    "message", "send", "a", "an", "tell", "to", "msg", "please", "that", "the", "my", "client", "remind", "reminder", "on", "me", "him", "her", "them",
    "bolo", "batao", "ko", "bhejo", "sandesh", "ki", "ke", "se", "and", "kahna", "kaho", "is", "next", "date", "for", "about",
    "को", "मैसेज", "संदेश", "भेजो", "बोलो", "बताओ", "कहो",
  ].map((w) => w.toLowerCase()),
);

/**
 * The message in a command: after a colon, or what is left once the command
 * words, the name and the day are taken off the front.
 */
export function messageText(text: string, target?: ActionTarget): string | undefined {
  const colon = text.search(/[:：]/);
  if (colon >= 0) return text.slice(colon + 1).trim() || undefined;
  const names = target ? [target.name, ...(target.aliases ?? [])].flatMap((n) => keyTokens(n)) : [];
  const dayWords = new Set([...WEEKDAYS.flat(), ...TODAY, ...TOMORROW, ...DAY_AFTER].map((w) => w.toLowerCase()));
  const words = text.trim().split(/\s+/);
  let i = 0;
  for (; i < words.length; i++) {
    const w = words[i].toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, "");
    if (!w) continue;
    if (LEAD.has(w) || dayWords.has(w)) continue;
    const key = phoneticKey(w);
    if (key && names.some((n) => similarity(n, key) >= 0.85)) continue;
    break;
  }
  const rest = words.slice(i).join(" ").trim();
  return rest || undefined;
}

/** Actions whose text is what they dictate after the command ("in my words, ..."): kept whole, up to 1000 characters. */
const DICTATION = new Set(["write_story"]);

/**
 * What was dictated after the command phrase: "in my words, my brother sold
 * our land" gives "my brother sold our land". The phrase said earliest and
 * longest is taken off; nothing after it gives undefined.
 */
export function dictated(text: string, action: PageAction): string | undefined {
  const lower = text.toLowerCase();
  let cut: { at: number; end: number } | undefined;
  for (const p of phrasesOf(action)) {
    const q = p.trim().toLowerCase();
    if (!q) continue;
    const at = lower.indexOf(q);
    if (at < 0 || at > 40) continue;
    if (!cut || at < cut.at || (at === cut.at && at + q.length > cut.end)) cut = { at, end: at + q.length };
  }
  const rest = (cut ? text.slice(cut.end) : "").replace(/^[\s,:;.\-–—।]+/u, "").trim();
  return rest || undefined;
}

/** Starts with a dictation command ("in my words, ..."): what follows is one account, not several requests. */
export function startsDictation(text: string): boolean {
  const lower = text.trim().toLowerCase();
  return [...DICTATION].some((id) => Object.values(PHRASES[id] ?? {}).flat().some((p) => { const at = lower.indexOf(p.toLowerCase()); return at >= 0 && at <= 40; }));
}

export type MatchInput = { text: string; actions: PageAction[]; pending?: Chosen; today: string };

/** What this page should do with what was said. */
export function matchCommand({ text, actions, pending, today }: MatchInput): Decision {
  const t = norm(text);
  if (!t) return { type: "none" };

  // A yes or no for the change that is waiting.
  if (pending) {
    const waiting = actions.find((a) => a.id === pending.id);
    if (waiting && isYes(text) && !isNo(text)) return { type: "do", action: waiting, chosen: pending, confirmed: true };
    if (waiting && isNo(text) && wordCount(t) <= 4) return { type: "cancel" };
  }

  if (actions.some((a) => a.id === "set_lang")) {
    const lang = languageCommand(text);
    if (lang) return { type: "language", lang };
  }

  // The action whose phrase was said most fully.
  let best: { action: PageAction; score: number } | undefined;
  for (const action of actions) {
    if (action.short && wordCount(t) > 3) continue;
    const score = Math.max(0, ...phrasesOf(action).map((p) => phraseHit(t, p)));
    if (score > (best?.score ?? 0)) best = { action, score };
  }

  // Nothing said but a name on screen: open it.
  if (!best) {
    for (const action of actions) {
      if (action.kind !== "open" || !action.targets?.length) continue;
      const top = rankTargets(action.targets, text)[0];
      if (top && top.score >= 0.85 && top.score > (best?.score ?? 0)) best = { action, score: top.score };
    }
  }
  if (!best) return { type: "none" };
  return fill(best.action, text, today);
}

/** Fill in what the action needs from what was said; ask for what is missing. */
export function fill(action: PageAction, text: string, today: string, given: Partial<Chosen> = {}): Decision {
  const needs = action.needs ?? [];
  const chosen: Chosen = { id: action.id };
  let target: ActionTarget | undefined;

  if (action.targets?.length) {
    const named = given.target ? action.targets.find((x) => x.id === given.target) : undefined;
    if (named) target = named;
    else {
      const ranked = rankTargets(action.targets, text).filter((r) => r.score >= NAMED);
      if (ranked.length > 1 && ranked[1].score === ranked[0].score && needs.includes("target")) {
        return { type: "ask", action, missing: "target", options: ranked.filter((r) => r.score === ranked[0].score).map((r) => r.target) };
      }
      target = ranked[0]?.target ?? action.targets.find((x) => x.id === action.defaultTarget);
    }
  }
  if (target) chosen.target = target.id;
  else if (needs.includes("target")) return { type: "ask", action, missing: "target", options: action.targets?.slice(0, 6) };

  if (needs.includes("date") || given.date) {
    const date = given.date ?? dateIn(text, today);
    if (date) chosen.date = date;
    else if (needs.includes("date")) return { type: "ask", action, missing: "date" };
  }
  if (needs.includes("stage") || given.stage) {
    const stage = given.stage ?? stageIn(text);
    if (stage) chosen.stage = stage;
    else if (needs.includes("stage")) return { type: "ask", action, missing: "stage" };
  }
  if (needs.includes("text") || action.id === "remind_client") {
    const said = given.text ?? (DICTATION.has(action.id) ? dictated(text, action) : messageText(text, target));
    if (said) chosen.text = said.slice(0, DICTATION.has(action.id) ? 1000 : 300);
    else if (needs.includes("text")) return { type: "ask", action, missing: "text" };
  }
  return { type: action.changes ? "confirm" : "do", action, chosen };
}

/** What a waiting change will do, said back before the yes: "Send for approval: Meena Devi, next date 20 January 2027." */
export function readBack(action: PageAction, chosen: Chosen, lang: Lang): string {
  const target = action.targets?.find((x) => x.id === chosen.target)?.name;
  const parts = [
    target,
    chosen.date ? longDate(chosen.date, lang) : undefined,
    chosen.stage ? stageText(chosen.stage, phraseLang(lang)).name : undefined,
    chosen.text ? `“${chosen.text}”` : undefined,
  ].filter(Boolean);
  return parts.length ? `${action.label}: ${parts.join(", ")}.` : `${action.label}.`;
}

/** The chip for an action: its phrase in this language. */
export function chipFor(action: PageAction, lang: Lang): CommandChip {
  return { label: action.say ?? action.label, say: action.say ?? chipPhrase(action.id, lang) ?? action.label };
}

const HIDDEN_FROM_LIST = new Set(["stop", "set_lang", "what_can_i_say"]);

/** "What can I say here?", from the page's own list. */
export function whatCanISay(actions: PageAction[], lang: Lang): { say: string; chips: CommandChip[] } {
  // Pages list their own actions first: they are what is new here.
  const shown = actions
    .filter((a) => !HIDDEN_FROM_LIST.has(a.id))
    .map((a) => chipFor(a, lang))
    .slice(0, 8);
  return { say: `${COMMAND_WORDS[lang].youCanSay} ${shown.map((c) => c.label).join(", ")}.`, chips: shown };
}
