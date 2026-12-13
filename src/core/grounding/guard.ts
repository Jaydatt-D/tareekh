// The Fact Guard. An LLM-written explanation is spoken only if every date and
// number in it can be traced to the Fact Ledger, every cited fact exists, and
// it contains no advice. Otherwise the template answer is used. A wrong
// hearing date costs a litigant a day's wages; this check is not optional.

import { asciiDigits } from "@/core/cnr/cnr";
import type { Ledger } from "@/core/grounding/ledger";
import { adviceIn, predictionIn } from "@/core/grounding/firewall";

const MONTHS: string[][] = [
  ["january", "jan", "जनवरी", "जानेवारी", "জানুয়ারি", "ஜனவரி"],
  ["february", "feb", "फ़रवरी", "फरवरी", "फेब्रुवारी", "ফেব্রুয়ারি", "பிப்ரவரி"],
  ["march", "mar", "मार्च", "মার্চ", "மார்ச்"],
  ["april", "apr", "अप्रैल", "एप्रिल", "এপ্রিল", "ஏப்ரல்"],
  ["may", "मई", "मे", "মে", "மே"],
  ["june", "jun", "जून", "জুন", "ஜூன்"],
  ["july", "jul", "जुलाई", "जुलै", "জুলাই", "ஜூலை"],
  ["august", "aug", "अगस्त", "ऑगस्ट", "আগস্ট", "ஆகஸ்ட்"],
  ["september", "sep", "sept", "सितंबर", "सितम्बर", "सप्टेंबर", "সেপ্টেম্বর", "செப்டம்பர்"],
  ["october", "oct", "अक्टूबर", "ऑक्टोबर", "অক্টোবর", "அக்டோபர்"],
  ["november", "nov", "नवंबर", "नवम्बर", "नोव्हेंबर", "নভেম্বর", "நவம்பர்"],
  ["december", "dec", "दिसंबर", "दिसम्बर", "डिसेंबर", "ডিসেম্বর", "டிசம்பர்"],
];

// Every language's own month and weekday names, as the app's dates are written
// (Intl, the same source the ledger uses), on top of the spellings above.
const LOCALES = ["hi-IN", "en-IN", "mr-IN", "bn-IN", "ta-IN", "te-IN", "gu-IN", "kn-IN", "ml-IN", "pa-IN"];
const intlNames = (opts: Intl.DateTimeFormatOptions, dates: Date[]): string[][] =>
  dates.map((d) => {
    const out = new Set<string>();
    for (const l of LOCALES) {
      try {
        const name = new Intl.DateTimeFormat(l, { ...opts, timeZone: "UTC" }).format(d).toLowerCase().replace(/[.॰ঃ]$/u, "");
        if (name.length >= 2) out.add(name);
      } catch {
        // A runtime without this locale keeps the spellings above.
      }
    }
    return [...out];
  });
intlNames({ month: "long" }, Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(2026, i, 15)))).forEach((names, i) => {
  for (const n of names) if (!MONTHS[i].includes(n)) MONTHS[i].push(n);
});
/** Weekday names, Sunday first, in all ten languages. */
const WEEKDAYS: string[][] = intlNames({ weekday: "long" }, Array.from({ length: 7 }, (_, i) => new Date(Date.UTC(2026, 10, 1 + i))));

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const isLatin = (n: string) => /^[a-z]+$/.test(n);
/** A whole word in any script: "मे" (May in Marathi) is not the "मे" inside "में". */
const wholeWord = (n: string) => new RegExp(`(?<![\\p{L}\\p{M}])${esc(n)}(?![\\p{L}\\p{M}])`, "u");

/**
 * Months mentioned as dates. A month name only counts next to a number
 * ("30 May", "मई 30"), so "the judge may decide" is not read as May.
 */
function monthsIn(text: string): Set<number> {
  const t = asciiDigits(text.toLowerCase());
  const out = new Set<number>();
  MONTHS.forEach((names, i) => {
    for (const n of names) {
      const name = isLatin(n) ? `\\b${esc(n)}\\b` : esc(n);
      // A month in an Indian script counts wherever it is ("बीस जनवरी" has no digits);
      // an English one only next to a number, so "the judge may decide" is not May.
      const hit = isLatin(n) ? new RegExp(`\\d{1,2}(st|nd|rd|th)?[\\s,.-]*${name}|${name}[\\s,.-]*\\d{1,2}`).test(t) : wholeWord(n).test(t);
      if (hit) {
        out.add(i + 1);
        break;
      }
    }
  });
  return out;
}

/** Day-and-month pairs ("13 December", "December 13", "13 दिसंबर"), as "13-12". */
function datesIn(text: string): Set<string> {
  const t = asciiDigits(text.toLowerCase());
  const out = new Set<string>();
  MONTHS.forEach((names, i) => {
    for (const n of names) {
      const name = isLatin(n) ? `\\b${esc(n)}\\b` : esc(n);
      for (const re of [new RegExp(`(\\d{1,2})(?:st|nd|rd|th)?[\\s,.-]*${name}`, "g"), new RegExp(`${name}[\\s,.-]*(\\d{1,2})(?!\\d)`, "g")]) {
        for (const m of t.matchAll(re)) {
          const d = Number(m[1]);
          if (d >= 1 && d <= 31) out.add(`${d}-${i + 1}`);
        }
      }
    }
  });
  return out;
}

/** Weekdays named in a text, 0 = Sunday. */
function weekdaysIn(text: string): Set<number> {
  const t = text.toLowerCase();
  const out = new Set<number>();
  WEEKDAYS.forEach((names, i) => {
    if (names.some((n) => (isLatin(n) ? new RegExp(`\\b${esc(n)}\\b`).test(t) : wholeWord(n).test(t)))) out.add(i);
  });
  return out;
}

/**
 * Names after a title ("Judge Sharma", "Adv. Mehta", "जज शर्मा") and the word
 * before "court" ("Saket court"): each must appear in the sources.
 */
const TITLED = /(?:\b(?:[Jj]udge|[Jj]ustice|[Aa]dv\.?|[Aa]dvocate|M[Rr]s?\.?|M[Ss]\.?|[Ss]hri|[Ss]mt\.?|D[Rr]\.?)\s+([A-Z][A-Za-z.]+))|(?:(?:जज|न्यायाधीश|वकील|श्री|श्रीमती)\s+([\u0900-\u097F]+))/g;
const COURT_OF = /\b([A-Z][a-z]+)\s+[Cc]ourt\b/g;
const GENERIC_COURT = new Set(["civil", "district", "family", "sessions", "criminal", "high", "supreme", "the", "this", "that", "your", "magistrate", "consumer", "labour", "city", "local", "same"]);
function namesIn(text: string): string[] {
  const out: string[] = [];
  for (const m of [...text.matchAll(TITLED), ...text.matchAll(COURT_OF)]) {
    const name = (m[1] ?? m[2] ?? "").replace(/\.$/, "");
    if (name && !GENERIC_COURT.has(name.toLowerCase())) out.push(name);
  }
  return out;
}

function numbersIn(text: string): string[] {
  return (asciiDigits(text).match(/\d+/g) ?? []).map((n) => String(Number(n)));
}

export type GuardResult = { ok: boolean; reasons: string[] };

/** Numbers that may always be said: the legal-aid helpline, "two days before". */
const ALWAYS_OK = new Set(["15100", "2", "1"]);

export function checkAgainstLedger(text: string, ledger: Ledger, citedFactIds: string[] = []): GuardResult {
  const reasons: string[] = [];
  const allowedNumbers = new Set<string>(ALWAYS_OK);
  const allowedMonths = new Set<number>();
  for (const f of ledger.facts) {
    for (const n of numbersIn(f.spoken)) allowedNumbers.add(n);
    if (typeof f.value === "number") allowedNumbers.add(String(f.value));
    if (typeof f.value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(f.value)) {
      const [y, m, d] = f.value.split("-").map(Number);
      allowedNumbers.add(String(y));
      allowedNumbers.add(String(d));
      allowedMonths.add(m);
    }
    for (const m of monthsIn(f.spoken)) allowedMonths.add(m);
  }
  for (const n of numbersIn(text)) {
    if (!allowedNumbers.has(n)) reasons.push(`number ${n} is not in the case record`);
  }
  for (const m of monthsIn(text)) {
    if (!allowedMonths.has(m)) reasons.push(`month ${m} is not in the case record`);
  }
  const known = new Set(ledger.facts.map((f) => f.id));
  for (const id of citedFactIds) if (!known.has(id)) reasons.push(`cited fact ${id} does not exist`);
  const advice = adviceIn(text);
  if (advice) reasons.push(`advice-like wording: "${advice}"`);
  if (text.length > 700) reasons.push("too long to speak");
  return { ok: reasons.length === 0, reasons };
}

/**
 * The check on a model's reply: every number and dated month in it must
 * appear in one of the sources (the case facts, the app's own sentence and,
 * for chat, the person's words), and it predicts nothing.
 */
export function checkReply(text: string, sources: string[]): GuardResult {
  const reasons: string[] = [];
  const allowedNumbers = new Set<string>(ALWAYS_OK);
  const allowedMonths = new Set<number>();
  for (const src of sources) {
    for (const n of numbersIn(src)) allowedNumbers.add(n);
    for (const m of monthsIn(src)) allowedMonths.add(m);
  }
  for (const n of numbersIn(text)) if (!allowedNumbers.has(n)) reasons.push(`number ${n} is not in the case record or the chat`);
  for (const m of monthsIn(text)) if (!allowedMonths.has(m)) reasons.push(`month ${m} is not in the case record or the chat`);
  // A real day and a real month can still make a wrong date: each date must be one of the sources' dates.
  const allowedDates = new Set(sources.flatMap((src) => [...datesIn(src)]));
  for (const d of datesIn(text)) if (!allowedDates.has(d)) reasons.push(`date ${d} is not in the case record or the chat`);
  const allowedDays = new Set(sources.flatMap((src) => [...weekdaysIn(src)]));
  for (const w of weekdaysIn(text)) if (!allowedDays.has(w)) reasons.push(`weekday ${w} is not in the case record or the chat`);
  const said = sources.join(" ").toLowerCase();
  for (const n of namesIn(text)) if (!said.includes(n.toLowerCase())) reasons.push(`name "${n}" is not in the case record or the chat`);
  const never = predictionIn(text);
  if (never) reasons.push(`predicts or picks a lawyer: "${never}"`);
  return { ok: reasons.length === 0, reasons: [...new Set(reasons)] };
}

/**
 * The check on a general answer: small talk, what Tareekh is, practical
 * advice, a legal question that is not about their case record ("what is
 * bail?", "how long does a cheque case take?"). General facts may carry
 * numbers (Section 138, two years, ₹500), so those are allowed. What could
 * pass for a fact of their own case is not: a date or weekday, a long number
 * (a CNR, a phone number), a named judge or lawyer, a prediction.
 */
/**
 * A question about a photographed paper: as general (the law around it may
 * be explained), but every number, however short (₹500, 30 days), must be on
 * the paper or in the chat: an amount or a period is a fact of their paper.
 */
export function checkPaper(text: string, sources: string[]): GuardResult {
  const general = checkGeneral(text, sources);
  const allowed = new Set<string>(["15100", ...numbersIn(sources.join(" "))]);
  const extra = numbersIn(text).filter((n) => !allowed.has(n)).map((n) => `number ${n} is not on the paper or in the chat`);
  const reasons = [...new Set([...general.reasons, ...extra])];
  return { ok: reasons.length === 0, reasons };
}

/**
 * A general answer while a case is open: as general, but a number of two or
 * more digits ("6 hearings", "₹2000", "30 days") must be in the case facts,
 * the chat or their message, since it could pass for a fact of their case.
 * One digit ("2 years") may still be general law.
 */
export function checkGeneralWithCase(text: string, sources: string[]): GuardResult {
  const general = checkGeneral(text, sources);
  const allowed = new Set<string>(["15100", ...numbersIn(sources.join(" "))]);
  const extra = numbersIn(text).filter((n) => n.length >= 2 && !allowed.has(n)).map((n) => `number ${n} is not in the case record or the chat`);
  const reasons = [...new Set([...general.reasons, ...extra])];
  return { ok: reasons.length === 0, reasons };
}

export function checkGeneral(text: string, sources: string[]): GuardResult {
  const reasons: string[] = [];
  const said = sources.join(" ");
  const allowedLong = new Set<string>(["15100", ...numbersIn(said)]);
  for (const n of numbersIn(text)) if (n.length >= 5 && !allowedLong.has(n)) reasons.push(`number ${n} is not in the case record or the chat`);
  const allowedDates = new Set(sources.flatMap((src) => [...datesIn(src)]));
  for (const d of datesIn(text)) if (!allowedDates.has(d)) reasons.push(`date ${d} is not in the case record or the chat`);
  const allowedDays = new Set(sources.flatMap((src) => [...weekdaysIn(src)]));
  for (const w of weekdaysIn(text)) if (!allowedDays.has(w)) reasons.push(`weekday ${w} is not in the case record or the chat`);
  const lower = said.toLowerCase();
  for (const n of namesIn(text)) if (!lower.includes(n.toLowerCase())) reasons.push(`name "${n}" is not in the case record or the chat`);
  const never = predictionIn(text);
  if (never) reasons.push(`predicts or picks a lawyer: "${never}"`);
  return { ok: reasons.length === 0, reasons: [...new Set(reasons)] };
}
