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
import { LAWYER_VOICE } from "@/core/i18n/lawyer-voice-words";

export type Decision =
  | { type: "do" | "confirm"; action: PageAction; chosen: Chosen; confirmed?: boolean }
  | { type: "cancel" }
  | { type: "language"; lang: Lang }
  | { type: "ask"; action: PageAction; missing: ActionNeed; options?: ActionTarget[]; chosen?: Chosen }
  | { type: "none" };

/** Lower case, letters and digits only, apostrophes dropped ("tomorrow's" → "tomorrows"), padded with spaces. */
export function norm(text: string): string {
  const t = text
    .toLowerCase()
    .normalize("NFC")
    // Joiners inside Telugu, Kannada or Malayalam words ("అప్‌డేట్"): heard with or without them.
    .replace(/[\u200c\u200d]/g, "")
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

/** "To" joined onto a name, in the ten languages. */
const NAME_ENDINGS = ["கிட்ட", "இடம்", "விடம்", "க்கு", "ಅವರಿಗೆ", "ಿಗೆ", "ಗೆ", "നോട്", "ക്ക്", "ਨੂੰ", "কে", "েরকে", "ला", "ना", "ને", "కి", "కు", "గారికి"];

/** After these, the rest is the message word for word. */
const THAT = new Set(["that", "ki", "कि", "যে", "என்று", "అని", "કે", "ಎಂದು", "എന്ന്", "ਕਿ", "की"]);

/** Words that start a command, not its message. */
const LEAD = new Set(
  [
    "message", "send", "a", "an", "tell", "to", "msg", "please", "that", "the", "my", "client", "remind", "reminder", "on", "me", "him", "her", "them",
    "ask", "request", "inform", "let", "know", "clients", "all", "of", "everyone", "everybody", "these", "those", "another", "again", "this", "same", "case", "cases", "both", "each",
    "unse", "unhe", "inhe", "inse", "sabko", "sab", "sabhi", "saare", "phir", "fir", "dobara", "ek", "aur",
    "yaad", "dilao", "dilaao", "clients", "clienton", "reminder", "bhej", "bhejna",
    "याद", "दिलाओ", "दिला", "दो", "रिमाइंडर", "क्लाइंट", "क्लाइंटों",
    "उनसे", "उन्हें", "इन्हें", "इनसे", "सबको", "सभी", "सारे", "फिर", "दोबारा", "एक", "और", "से", "की", "कि", "ये", "यह", "इस", "केस",
    "bolo", "batao", "ko", "bhejo", "sandesh", "ki", "ke", "se", "and", "kahna", "kaho", "is", "next", "date", "for", "about",
    "को", "मैसेज", "संदेश", "भेजो", "बोलो", "बताओ", "कहो",
  ].map((w) => w.toLowerCase()),
);

/**
 * The message in a command: after a colon, or what is left once the command
 * words, the name and the day are taken off the front.
 */
export function messageText(text: string, target?: ActionTarget | ActionTarget[]): string | undefined {
  const named = Array.isArray(target) ? target : target ? [target] : [];
  // "Message Ram: the hearing moved": after the colon, as said, when before it
  // is only the command and the name. "Ask them to bring these: X, Y": all of it.
  const colon = text.search(/[:：]/);
  if (colon >= 0) {
    // Before the colon, only the command and a name (or two): after it is the message.
    const before = stripLead(text.slice(0, colon), named);
    if (before.split(/\s+/).filter(Boolean).length <= 3) return text.slice(colon + 1).trim() || undefined;
  }
  const rest = stripLead(text, named);
  if (!rest) return undefined;
  // "Ask them to submit the documents": sent to the client as "Please submit the documents".
  const asked = /\b(?:ask|tell|request|remind|inform)\b(?:\s+\S+){0,5}?\s+to\s+(.+)$/is.exec(text)?.[1]?.trim();
  if (asked && asked.length >= rest.length - 1 && !/^please\b/i.test(asked)) return `Please ${asked}`;
  return rest;
}

/**
 * Most Indian languages put the verb last ("மீனாவிடம் ஆவணங்களைக் கொண்டு வரச்
 * சொல்லுங்கள்"): the command's own phrase at the end is not part of the message.
 */
export function withoutVerbAtEnd(text: string, action: PageAction): string {
  const trimmed = text.trim().replace(/[\s.।!?]+$/u, "");
  const ending = phrasesOf(action)
    .map((p) => p.trim())
    .filter((p) => p && !ASCII.test(p) && trimmed.endsWith(p))
    .sort((a, b) => b.length - a.length)[0];
  return ending ? trimmed.slice(0, -ending.length).trim() : text;
}

/** What is left once the command words, the names and the day are taken off the front. */
function stripLead(text: string, named: ActionTarget[]): string {
  const names = named.flatMap((t) => [t.name, ...(t.aliases ?? [])]).flatMap((n) => keyTokens(n));
  const dayWords = new Set([...WEEKDAYS.flat(), ...TODAY, ...TOMORROW, ...DAY_AFTER].map((w) => w.toLowerCase()));
  const words = text.trim().split(/\s+/);
  let i = 0;
  for (; i < words.length; i++) {
    const w = words[i].toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, "");
    if (!w) continue;
    // "Tell Meena that the hearing moved", "Meena ko bolo ki ...": all after it is the message, as said.
    if (THAT.has(w)) {
      i++;
      break;
    }
    if (LEAD.has(w) || dayWords.has(w)) continue;
    // A name, also with "to" joined on ("মীনাকে", "மீனாவிடம்", "मीनाला").
    const keys = [w, ...NAME_ENDINGS.filter((e) => w.length > e.length + 1 && w.endsWith(e)).map((e) => w.slice(0, -e.length))].map(phoneticKey).filter(Boolean);
    if (keys.some((key) => names.some((n) => similarity(n, key) >= 0.85))) continue;
    break;
  }
  return words.slice(i).join(" ").replace(/^[\s,:;.\-–—]+/u, "").trim();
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

/** Words for a client's case or hearing, so "tomorrow's cases" is a group and "remind kal" a date. */
const GROUP_NOUN = "cases|clients|hearings|matters|case|hearing|sunwai|peshi|kes|केस|मामले|क्लाइंट|सुनवाई|पेशी|सुनावणी|केसेस|শুনানি|মামলা|விசாரணை|வழக்கு|విచారణ|కేసు|સુનાવણી|કેસ|ವಿಚಾರಣೆ|ಪ್ರಕರಣ|വിചാരണ|കേസ്|ਸੁਣਵਾਈ|ਕੇਸ";
/**
 * "All my clients", "everyone", in the ten languages. A loose "all" ("saare",
 * "सभी") counts only next to a word for clients or cases, so "tell Meena to
 * bring all the documents" stays about Meena.
 */
const ALL = new RegExp(
  `(\\ball (?:of )?(?:my |the )?(?:${GROUP_NOUN})\\b|\\ball of them\\b|\\bevery(?:one|body)\\b|\\beach client\\b|\\bsabko\\b|\\bsab ko\\b|सबको|सब को|সবাইকে|அனைவருக்கும்|எல்லோருக்கும்|అందరికీ|બધાને|ಎಲ್ಲರಿಗೂ|എല്ലാവർക്കും|ਸਭ ਨੂੰ|ਸਾਰਿਆਂ ਨੂੰ|सगळ्यांना|सर्वांना` +
    `|(?:\\bsab(?:hi)?\\b|\\bsaare\\b|\\bsare\\b|सभी|सारे|सब|सर्व|সব|எல்லா|அனைத்து|అన్ని|બધા|ಎಲ್ಲಾ|എല്ലാ|ਸਾਰੇ)\\s*(?:mere |मेरे |my )?(?:${GROUP_NOUN}))`,
  "i",
);

/** Groups said by name: "tomorrow's cases", "kal ki sunwai", "this week's hearings". */
const GROUPS: [string, RegExp][] = [
  ["tomorrow", new RegExp(`(\\btomorrow'?s?\\b|\\bkal\\b|कल|उद्या|আগামীকাল|காலை நாளை|நாளை|రేపు|આવતીકાલ|ಕಾಲ ನಾಳೆ|ನಾಳೆ|നാളെ|ਕੱਲ੍ਹ)[^.?!]{0,20}(${GROUP_NOUN})`, "i")],
  ["week", new RegExp(`(\\bthis week'?s?\\b|\\bis hafte\\b|इस हफ़्ते|इस हफ्ते|या आठवड्यात|এই সপ্তাহে|இந்த வார|ఈ వారం|આ અઠવાડિયે|ಈ ವಾರ|ഈ ആഴ്ച|ਇਸ ਹਫ਼ਤੇ)[^.?!]{0,20}(${GROUP_NOUN})`, "i")],
];

/** The targets a command names: every one said, a group ("tomorrow's cases"), or all of them. */
export function targetsNamed(targets: ActionTarget[], text: string): ActionTarget[] {
  if (ALL.test(text)) return targets;
  const out = new Map<string, ActionTarget>();
  for (const [tag, re] of GROUPS) if (re.test(text)) for (const t of targets) if (t.tags?.includes(tag)) out.set(t.id, t);
  const named = rankTargets(targets, text)
    .filter((r) => r.score >= NAMED)
    .map((r) => r.target)
    // In the order they were said: "Ram and Meena" is read back as Ram and Meena.
    .sort((a, b) => saidAt(a, text) - saidAt(b, text));
  for (const t of named) out.set(t.id, t);
  return [...out.values()];
}

/** Where in what was said a target's name first comes (the end when it can't be found as written). */
function saidAt(t: ActionTarget, text: string): number {
  const said = text.toLowerCase();
  const at = [t.name, ...(t.aliases ?? [])]
    .flatMap((n) => n.toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u))
    .filter((w) => w.length >= 3)
    .map((w) => said.indexOf(w))
    .filter((i) => i >= 0);
  return at.length ? Math.min(...at) : said.length;
}

/**
 * The next thing said, for a command that was missing something ("which
 * clients?" → "Ram and Meena"): that command, with what was gathered, filled
 * from it. Undefined when it adds nothing (then it is a new command).
 */
export function proceed(asking: Chosen, text: string, actions: PageAction[], today: string): Decision | undefined {
  const action = actions.find((a) => a.id === asking.id);
  if (!action) return undefined;
  const before = fill(action, "", today, asking);
  if (before.type !== "ask") return undefined;
  // Asked for the words: all of what they said now is the message.
  const given: Partial<Chosen> = before.missing === "text" ? { ...asking, text: text.trim().slice(0, 1000) } : asking;
  const after = fill(action, text, today, given);
  if (after.type === "ask" && after.missing === before.missing) return undefined;
  return after;
}

export type MatchInput = {
  text: string;
  actions: PageAction[];
  pending?: Chosen;
  today: string;
  /** Who the last command was about ("send them another reminder"): their target ids. */
  context?: string[];
};

/** What this page should do with what was said. */
export function matchCommand({ text, actions, pending, today, context }: MatchInput): Decision {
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

  // The action whose phrase was said most fully. In a sentence, a change
  // said in it ("message all my clients that …") comes before a page named in
  // it ("my clients").
  let best: { action: PageAction; score: number } | undefined;
  let bestChange: { action: PageAction; score: number } | undefined;
  for (const action of actions) {
    if (action.short && wordCount(t) > 3) continue;
    const score = Math.max(0, ...phrasesOf(action).map((p) => phraseHit(t, p)));
    if (score > (best?.score ?? 0)) best = { action, score };
    if (action.changes && score > (bestChange?.score ?? 0)) bestChange = { action, score };
  }
  if (bestChange && best && !best.action.changes && wordCount(t) > 4) best = bestChange;

  // Nothing said but a name on screen: open it.
  if (!best) {
    for (const action of actions) {
      if (action.kind !== "open" || !action.targets?.length) continue;
      const top = rankTargets(action.targets, text)[0];
      if (top && top.score >= 0.85 && top.score > (best?.score ?? 0)) best = { action, score: top.score };
    }
  }
  if (!best) return { type: "none" };
  return fill(best.action, text, today, {}, context);
}

/** Fill in what the action needs from what was said; ask for what is missing. */
export function fill(action: PageAction, text: string, today: string, given: Partial<Chosen> = {}, context?: string[]): Decision {
  const needs = action.needs ?? [];
  const chosen: Chosen = { id: action.id };
  let target: ActionTarget | undefined;
  let several: ActionTarget[] = [];
  const byId = (id: string) => action.targets?.find((x) => x.id === id);

  if (action.targets?.length) {
    const givenIds = given.targets?.length ? given.targets : given.target ? [given.target] : [];
    const givenTargets = givenIds.map(byId).filter((t): t is ActionTarget => Boolean(t));
    if (givenTargets.length) several = action.multi ? givenTargets : givenTargets.slice(0, 1);
    else if (action.multi) several = targetsNamed(action.targets, text);
    else {
      const ranked = rankTargets(action.targets, text).filter((r) => r.score >= NAMED);
      if (ranked.length > 1 && ranked[1].score === ranked[0].score && needs.includes("target")) {
        return { type: "ask", chosen: { ...chosen }, action, missing: "target", options: ranked.filter((r) => r.score === ranked[0].score).map((r) => r.target) };
      }
      if (ranked[0]) several = [ranked[0].target];
    }
    // None named: the client whose page is open, else whoever the last command was about ("them").
    if (!several.length) {
      const here = action.defaultTarget ? byId(action.defaultTarget) : undefined;
      const before = (context ?? []).map(byId).filter((t): t is ActionTarget => Boolean(t));
      several = here ? [here] : action.multi ? before : before.slice(0, 1);
    }
    target = several[0];
  }
  if (target) {
    chosen.target = target.id;
    if (several.length > 1) chosen.targets = several.map((t) => t.id);
  } else if (needs.includes("target")) return { type: "ask", chosen: { ...chosen }, action, missing: "target", options: action.targets?.slice(0, 6) };

  const update = needs.includes("update");
  if (needs.includes("date") || given.date || update || action.dateDefault) {
    const date = given.date ?? dateIn(text, today) ?? (action.dateDefault === "today" ? today : undefined);
    if (date) chosen.date = date;
    else if (needs.includes("date")) return { type: "ask", chosen: { ...chosen }, action, missing: "date" };
  }
  if (needs.includes("stage") || given.stage || update) {
    const stage = given.stage ?? stageIn(text);
    if (stage) chosen.stage = stage;
    else if (needs.includes("stage")) return { type: "ask", chosen: { ...chosen }, action, missing: "stage" };
  }
  // "Update them": a next date, a stage or both; neither said, asked for.
  if (update && !chosen.date && !chosen.stage) return { type: "ask", chosen: { ...chosen }, action, missing: "update" };
  if (needs.includes("text") || action.id === "remind_client") {
    const said = given.text ?? (DICTATION.has(action.id) ? dictated(text, action) : messageText(withoutVerbAtEnd(text, action), several.length ? several : target));
    if (said) chosen.text = said.slice(0, 1000);
    else if (needs.includes("text")) return { type: "ask", chosen: { ...chosen }, action, missing: "text" };
  }
  return { type: action.changes ? "confirm" : "do", action, chosen };
}

/** What a waiting change will do, said back before the yes: "Send for approval: Meena Devi, next date 20 January 2027." */
export function readBack(action: PageAction, chosen: Chosen, lang: Lang): string {
  const ids = chosen.targets?.length ? chosen.targets : chosen.target ? [chosen.target] : [];
  const names = ids.map((id) => action.targets?.find((x) => x.id === id)?.name).filter(Boolean) as string[];
  const target = names.length > 1 ? listNames(names, lang) : names[0];
  const parts = [
    target,
    chosen.date ? longDate(chosen.date, lang) : undefined,
    chosen.stage ? stageText(chosen.stage, phraseLang(lang)).name : undefined,
    chosen.text ? `“${chosen.text}”` : undefined,
  ].filter(Boolean);
  const label = (LAWYER_VOICE[lang].labels as Record<string, string>)[action.id] ?? action.label;
  return parts.length ? `${label}: ${parts.join(", ")}.` : `${label}.`;
}

/** "Ram, Meena and Sita" (with the count when long), in the language's own list form. */
function listNames(names: string[], lang: Lang): string {
  const shown = names.length > 6 ? [...names.slice(0, 5), `+${names.length - 5}`] : names;
  try {
    return new Intl.ListFormat(LANGS_BCP47[lang] ?? "en-IN", { style: "long", type: "conjunction" }).format(shown);
  } catch {
    return shown.join(", ");
  }
}
const LANGS_BCP47: Partial<Record<Lang, string>> = { en: "en-IN", hi: "hi-IN", bn: "bn-IN", ta: "ta-IN", mr: "mr-IN", te: "te-IN", gu: "gu-IN", kn: "kn-IN", ml: "ml-IN", pa: "pa-IN" };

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
