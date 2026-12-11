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

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Months mentioned as dates. A month name only counts next to a number
 * ("30 May", "मई 30"), so "the judge may decide" is not read as May.
 */
function monthsIn(text: string): Set<number> {
  const t = asciiDigits(text.toLowerCase());
  const out = new Set<number>();
  MONTHS.forEach((names, i) => {
    for (const n of names) {
      const name = /^[a-z]+$/.test(n) ? `\\b${esc(n)}\\b` : esc(n);
      if (new RegExp(`\\d{1,2}(st|nd|rd|th)?[\\s,.-]*${name}|${name}[\\s,.-]*\\d{1,2}`).test(t)) {
        out.add(i + 1);
        break;
      }
    }
  });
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
  const never = predictionIn(text);
  if (never) reasons.push(`predicts or picks a lawyer: "${never}"`);
  return { ok: reasons.length === 0, reasons: [...new Set(reasons)] };
}
