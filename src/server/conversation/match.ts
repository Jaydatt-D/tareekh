// Rule-based understanding that works without any API key: pulling a CNR
// number out of speech, recognising yes / no / advice / reminder requests,
// reading a phone number, and fuzzy-matching names and districts against the
// known cases. With an LLM key these rules still run as the safety net.

import type { CaseRecord } from "@/server/data/sample-cases";

export const CNR_RE = /[A-Z]{4}\d{12}/;

const DIGIT_WORDS: Record<string, string> = {
  zero: "0", oh: "0", shunya: "0", sunya: "0", शून्य: "0", ज़ीरो: "0", जीरो: "0",
  one: "1", ek: "1", एक: "1", won: "1",
  two: "2", do: "2", दो: "2", too: "2",
  three: "3", teen: "3", tin: "3", तीन: "3",
  four: "4", char: "4", chaar: "4", चार: "4", for: "4",
  five: "5", paanch: "5", panch: "5", पांच: "5", पाँच: "5",
  six: "6", chhah: "6", chah: "6", chhe: "6", छह: "6", छः: "6", छे: "6",
  seven: "7", saat: "7", sat: "7", सात: "7",
  eight: "8", aath: "8", ath: "8", आठ: "8",
  nine: "9", nau: "9", नौ: "9", nine9: "9",
};

const DEVANAGARI_DIGITS = "०१२३४५६७८९";
const BENGALI_DIGITS = "০১২৩৪৫৬৭৮৯";
const TAMIL_DIGITS = "௦௧௨௩௪௫௬௭௮௯";

function asciiDigits(text: string): string {
  return text.replace(/[०-९০-৯௦-௯]/g, (ch) => {
    for (const set of [DEVANAGARI_DIGITS, BENGALI_DIGITS, TAMIL_DIGITS]) {
      const i = set.indexOf(ch);
      if (i >= 0) return String(i);
    }
    return ch;
  });
}

/**
 * Turn speech like "B for Bombay R P T zero one ek do..." into a compact
 * upper-case string of letters and digits, so a CNR can be found in it.
 */
export function compactSpokenCode(text: string): string {
  let t = asciiDigits(text.toLowerCase());
  t = t.replace(/\b([a-z])\s+(?:for|se|फॉर)\s+[a-zऀ-ॿ]+/g, "$1");
  t = t.replace(/(^|\s)(?:double|dabal|डबल)\s+(\S+)/g, "$1$2 $2");
  t = t.replace(/(^|\s)(?:triple|ट्रिपल)\s+(\S+)/g, "$1$2 $2 $2");
  const tokens = t.split(/[\s,.\-/:;।]+/).filter(Boolean);
  return tokens
    .map((tok) => DIGIT_WORDS[tok] ?? tok)
    .join("")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}

export type CnrParse = { cnr?: string; partial?: string };

export function findCnr(text: string): CnrParse {
  const compact = compactSpokenCode(text);
  const full = compact.match(CNR_RE);
  if (full) return { cnr: full[0] };
  const partial = compact.match(/[A-Z]{4}\d{2,11}(?!\d)/);
  if (partial) return { partial: partial[0] };
  return {};
}

/** Join a remembered partial CNR with the digits the user said next. */
export function completeCnr(partial: string, text: string): CnrParse {
  const digits = compactSpokenCode(text).replace(/[^0-9]/g, "");
  const joined = partial + digits;
  const m = joined.match(CNR_RE);
  if (m) return { cnr: m[0] };
  // The user may have repeated the whole number.
  return findCnr(text);
}

export function findPhone(text: string): string | undefined {
  const digits = compactSpokenCode(text).replace(/[^0-9]/g, "");
  const m = digits.match(/(?:91)?([6-9]\d{9})$/) || digits.match(/([6-9]\d{9})/);
  return m ? `+91${m[1]}` : undefined;
}

function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFC")
    .replace(/[़]/g, "") // nukta: ज़ = ज
    .replace(/[^\p{L}\p{N}\p{M}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokens(text: string): string[] {
  return normalize(text).split(" ").filter((t) => t.length > 1);
}

function hasWord(text: string, words: string[]): boolean {
  const n = ` ${normalize(text)} `;
  return words.some((w) => n.includes(` ${normalize(w)} `));
}

const YES = ["haan", "han", "haa", "ha", "ji", "ji haan", "sahi", "theek", "thik", "yes", "yeah", "yep", "correct", "right", "ok", "okay", "हाँ", "हां", "हा", "जी", "सही", "ठीक", "हो", "होय", "बरोबर", "हाँ जी", "হ্যাঁ", "হ্যা", "ঠিক", "আচ্ছা", "ஆம்", "ஆமாம்", "சரி", "aam", "aamaa", "sari"];
const NO = ["nahi", "nahin", "nai", "na", "no", "nope", "galat", "wrong", "नहीं", "नही", "ना", "गलत", "ग़लत", "नाही", "না", "ভুল", "இல்லை", "illai", "illa", "தவறு", "thappu"];
const ADVICE = ["kya karun", "kya karu", "kya karoon", "kya karna chahiye", "kya karna hai", "jeetunga", "jeet", "jeetenge", "haar", "harunga", "salah", "advice", "should i", "will i win", "what should", "kaun sa vakil", "क्या करूँ", "क्या करूं", "क्या करू", "क्या करना चाहिए", "जीतूंगा", "जीतूँगा", "जीत", "हार", "सलाह", "काय करू", "काय करावे", "जिंकेन", "सल्ला", "কী করব", "কি করব", "জিতব", "পরামর্শ", "என்ன செய்வது", "என்ன செய்ய", "ஜெயிப்பேன்", "ஆலோசனை"];
const REMIND = ["yaad", "remind", "reminder", "yaad dila", "याद", "रिमाइंडर", "आठवण", "মনে করিয়ে", "রিমাইন্ডার", "நினைவூட்டு", "நினைவூட்டல்"];

const GREETING = ["hi", "hello", "hey", "namaste", "namaskar", "start", "नमस्ते", "नमस्कार", "हेलो", "নমস্কার", "হ্যালো", "வணக்கம்", "vanakkam"];

/** A bare greeting with nothing else in it. */
export function isGreeting(text: string): boolean {
  const words = tokens(text);
  return words.length > 0 && words.length <= 3 && words.every((w) => GREETING.some((g) => similarity(normalize(g), w) >= 0.85 || w === "ji"));
}

export function isYes(text: string): boolean {
  return hasWord(text, YES) && !hasWord(text, NO);
}
export function isNo(text: string): boolean {
  return hasWord(text, NO);
}
export function isAdviceRequest(text: string): boolean {
  return hasWord(text, ADVICE);
}
export function isRemindRequest(text: string): boolean {
  return hasWord(text, REMIND);
}

/** Similarity between two words, 0..1, based on edit distance. */
export function similarity(a: string, b: string): number {
  if (a === b) return 1;
  const m = a.length;
  const n = b.length;
  if (!m || !n) return 0;
  const prev = new Array(n + 1).fill(0).map((_, j) => j);
  for (let i = 1; i <= m; i++) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= n; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = tmp;
    }
  }
  return 1 - prev[n] / Math.max(m, n);
}

function phraseScore(phrase: string, words: string[]): number {
  const pt = tokens(phrase);
  if (!pt.length || !words.length) return 0;
  let total = 0;
  for (const p of pt) {
    let best = 0;
    for (const w of words) best = Math.max(best, similarity(p, w));
    total += best;
  }
  return total / pt.length;
}

export type MatchResult = { record: CaseRecord; score: number; fields: string[] };

/**
 * Score every case against what the user said. Names and districts are
 * compared in every script we know for the case, so "राम प्रसाद" and
 * "Ram Prasad" both match.
 */
export function matchCases(query: string, cases: CaseRecord[]): MatchResult[] {
  const words = tokens(query);
  if (!words.length) return [];
  const results: MatchResult[] = [];
  for (const c of cases) {
    const locals = Object.values(c.local);
    const fields: Record<string, string[]> = {
      petitioner: [c.petitioner, ...locals.map((l) => l!.petitioner)],
      respondent: [c.respondent, ...locals.map((l) => l!.respondent)],
      district: [c.district, ...locals.map((l) => l!.district)],
    };
    // Aliases can stand in for any field (nicknames, old city names, case words).
    const aliasBest = Math.max(0, ...c.aliases.map((a) => phraseScore(a, words)));
    let score = 0;
    const matched: string[] = [];
    for (const [name, variants] of Object.entries(fields)) {
      const s = Math.max(...variants.filter((v) => v && v !== "State").map((v) => phraseScore(v, words)), 0);
      if (s >= 0.78) {
        matched.push(name);
        score += name === "district" ? 0.8 * s : s;
      }
    }
    if (aliasBest >= 0.85 && matched.length === 0) {
      matched.push("alias");
      score += 0.5 * aliasBest;
    }
    if (matched.length) results.push({ record: c, score, fields: matched });
  }
  return results.sort((a, b) => b.score - a.score);
}

export type Resolution =
  | { kind: "match"; record: CaseRecord }
  | { kind: "ambiguous"; records: CaseRecord[] }
  | { kind: "none" };

export function resolveMatch(results: MatchResult[]): Resolution {
  if (!results.length) return { kind: "none" };
  const [top, second] = results;
  const strong = top.fields.some((f) => f === "petitioner" || f === "respondent");
  if (!strong && top.score < 0.75) return { kind: "none" };
  if (second && top.score - second.score < 0.3) {
    return { kind: "ambiguous", records: [top.record, second.record] };
  }
  return { kind: "match", record: top.record };
}
