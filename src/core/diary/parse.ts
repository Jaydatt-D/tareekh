// Reading a case update from loose words, without a language model:
//   "aaj gawahi ho gayi, agli tareekh 15 January mili"
//   → happened today: evidence; next date 15 January (next year if need be).
// The result is always read back to the person before it is saved, so this
// errs towards leaving a part out rather than guessing it.

import { asciiDigits } from "@/core/cnr/cnr";
import type { StageCode } from "@/core/domain/types";
import { classifyPurpose, TERM_WORDS } from "@/core/lexicon/stages";
import { daysBetween, todayIst } from "@/core/speech/format";
import type { DiaryDraft } from "@/core/diary/overlay";

/** Month names people say or type, in the ten languages and in Hinglish. */
export const MONTH_NAMES: string[][] = [
  ["january", "jan", "janvari", "janwari", "जनवरी", "जानेवारी", "জানুয়ারি", "ஜனவரி", "జనవరి", "જાન્યુઆરી", "ಜನವರಿ", "ജനുവരി", "ਜਨਵਰੀ"],
  ["february", "feb", "farvari", "farwari", "फ़रवरी", "फरवरी", "फेब्रुवारी", "ফেব্রুয়ারি", "பிப்ரவரி", "ఫిబ్రవరి", "ફેબ્રુઆરી", "ಫೆಬ್ರವರಿ", "ഫെബ്രുവരി", "ਫ਼ਰਵਰੀ", "ਫਰਵਰੀ"],
  ["march", "mar", "मार्च", "মার্চ", "மார்ச்", "మార్చి", "માર્ચ", "ಮಾರ್ಚ್", "മാർച്ച്", "ਮਾਰਚ"],
  ["april", "apr", "अप्रैल", "एप्रिल", "এপ্রিল", "ஏப்ரல்", "ఏప్రిల్", "એપ્રિલ", "ಏಪ್ರಿಲ್", "ഏപ്രിൽ", "ਅਪ੍ਰੈਲ"],
  ["may", "mai", "मई", "मे", "মে", "மே", "మే", "મે", "ಮೇ", "മേയ്", "ਮਈ"],
  ["june", "jun", "joon", "जून", "জুন", "ஜூன்", "జూన్", "જૂન", "ಜೂನ್", "ജൂൺ", "ਜੂਨ"],
  ["july", "jul", "julai", "जुलाई", "जुलै", "জুলাই", "ஜூலை", "జూలై", "જુલાઈ", "ಜುಲೈ", "ജൂലൈ", "ਜੁਲਾਈ"],
  ["august", "aug", "agast", "अगस्त", "ऑगस्ट", "আগস্ট", "ஆகஸ்ட்", "ఆగస్టు", "ઓગસ્ટ", "ಆಗಸ್ಟ್", "ഓഗസ്റ്റ്", "ਅਗਸਤ"],
  ["september", "sep", "sept", "sitambar", "सितंबर", "सितम्बर", "सप्टेंबर", "সেপ্টেম্বর", "செப்டம்பர்", "సెప్టెంబర్", "સપ્ટેમ્બર", "ಸೆಪ್ಟೆಂಬರ್", "സെപ്റ്റംബർ", "ਸਤੰਬਰ"],
  ["october", "oct", "aktubar", "अक्टूबर", "ऑक्टोबर", "অক্টোবর", "அக்டோபர்", "అక్టోబర్", "ઓક્ટોબર", "ಅಕ್ಟೋಬರ್", "ഒക്ടോബർ", "ਅਕਤੂਬਰ"],
  ["november", "nov", "navambar", "नवंबर", "नवम्बर", "नोव्हेंबर", "নভেম্বর", "நவம்பர்", "నవంబర్", "નવેમ્બર", "ನವೆಂಬರ್", "നവംബർ", "ਨਵੰਬਰ"],
  ["december", "dec", "disambar", "दिसंबर", "दिसम्बर", "डिसेंबर", "ডিসেম্বর", "டிசம்பர்", "డిసెంబర్", "ડિસેમ્બર", "ಡಿಸೆಂಬರ್", "ഡിസംബർ", "ਦਸੰਬਰ"],
];

/** "Next date" in the ten languages. What follows it is the next date. */
const NEXT_CUE =
  /\b(next\s+date|next\s+hearing|agli\s+(tareekh|tarikh|tarik|peshi|date)|agla\s+date|next\s+tareekh)\b|\b(agli|next)(?=\s+\d)|अगली\s+(तारीख़|तारीख|पेशी|डेट)|पुढची\s+तारीख|পরের\s+তারিখ|পরবর্তী\s+তারিখ|அடுத்த\s+(தேதி|வாய்தா)|తదుపరి\s+(తేదీ|వాయిదా)|తర్వాతి\s+(తేదీ|వాయిదా)|આગળની\s+તારીખ|આવતી\s+તારીખ|ಮುಂದಿನ\s+(ದಿನಾಂಕ|ವಿಚಾರಣೆ)|അടുത്ത\s+(തീയതി|തിയതി|അവധി)|ਅਗਲੀ\s+(ਤਾਰੀਖ|ਤਾਰੀਖ਼|ਪੇਸ਼ੀ)/iu;

/** Asking, not telling: "agli tareekh kab hai?" is a question for the court record. */
const QUESTION =
  /\?|\b(kya|kab|kaise|kyun|kyon|kitne|what|when|how|why|which|will)\b|क्या|कब|कैसे|क्यों|कितने|काय|कधी|কি\s|কবে|কখন|என்ன|எப்போது|ఏమి|ఎప్పుడు|શું|ક્યારે|ಏನು|ಯಾವಾಗ|എന്ത്|എപ്പോൾ|ਕੀ\s|ਕਦੋਂ/iu;

/** Telling what happened: past tense, or "today", in the commonest forms. */
const TOLD =
  /\b(ho\s+gay[ai]|ho\s+gai|ho\s+chuk[ai]|hu[iy]|hua|huyi|mil[ai]|mil\s+gay[ai]|di\s+gay[ai]|tal\s+gay[ai]|badal\s+gay[ai]|badli|changed|today|happened|was|were|done|completed|finished|got|given|aaj)\b|हो\s+गय[ाी]|हो\s+गई|हुई|हुआ|मिली|मिल\s+गई|दी\s+गई|टल\s+गई|बदल\s+गई|आज|झाली|झाला|मिळाली|আজ|হয়েছে|হল|இன்று|நடந்தது|ముగిసింది|ఈరోజు|జరిగింది|આજે|થઈ\s+ગઈ|ಇಂದು|ಆಯಿತು|ഇന്ന്|കഴിഞ്ഞു|ਅੱਜ|ਹੋ\s+ਗਈ/iu;

/** Got a date: "tareekh mili", "date given". What follows is a date ahead. */
const GOT = /\b(mil[ai]|mil\s+gay[ai]|di\s+gay[ai]|given|got|received)\b|मिली|मिल\s+गई|दी\s+गई|मिळाली|দিয়েছে|পেয়েছি|கிடைத்தது|கொடுத்தார்|ఇచ్చారు|వచ్చింది|મળી|આપી|ಸಿಕ್ಕಿತು|ಕೊಟ್ಟರು|കിട്ടി|ਮਿਲੀ/iu;

/** A hearing that took place: "bahas hui", "evidence was recorded". */
const HAPPENED = /\b(hu[iy]|hua|huyi|ho\s+gay[ai]|ho\s+gai|ho\s+chuk[ai]|happened|was|were|done|completed|finished|took\s+place)\b|हुई|हुआ|हो\s+गय[ाी]|हो\s+गई|झाली|झाला|হয়েছে|হল|নিয়েছে|நடந்தது|முடிந்தது|జరిగింది|ముగిసింది|થઈ|ಆಯಿತು|ನಡೆಯಿತು|നടന്നു|കഴിഞ്ഞു|ਹੋ\s+ਗਈ|ਹੋਈ/iu;

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const pad = (n: number) => String(n).padStart(2, "0");

type Found = { at: number; day: number; month?: number; year?: number };

/** Dates written or said, in the order they appear. */
export function datesIn(text: string): Found[] {
  const t = asciiDigits(text.toLowerCase());
  const out: Found[] = [];
  // 15/01/2027, 15-1-27, 15.01.2027, 15/01
  for (const m of t.matchAll(/\b(\d{1,2})[./-](\d{1,2})(?:[./-](\d{2,4}))?\b/g)) {
    const day = Number(m[1]);
    const month = Number(m[2]);
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12) out.push({ at: m.index!, day, month, year: m[3] ? (m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])) : undefined });
  }
  // 15 January (2027), January 15
  MONTH_NAMES.forEach((names, i) => {
    for (const n of names) {
      const name = /^[a-z]+$/.test(n) ? `\\b${esc(n)}\\b` : esc(n);
      for (const m of t.matchAll(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?[\\s,.-]*(?:${name})(?:[\\s,.-]*(\\d{4}))?|(?:${name})[\\s,.-]*(\\d{1,2})\\b(?:[\\s,.-]*(\\d{4}))?`, "giu"))) {
        const day = Number(m[1] ?? m[3]);
        const year = m[2] ?? m[4];
        if (day >= 1 && day <= 31 && !out.some((f) => Math.abs(f.at - m.index!) < 3)) out.push({ at: m.index!, day, month: i + 1, year: year ? Number(year) : undefined });
      }
    }
  });
  // "15 tareekh ko": a day of the month alone.
  for (const m of t.matchAll(/\b(\d{1,2})\s*(?:tareekh|tarikh|tarik|तारीख़|तारीख|তারিখ|தேதி|తేదీ|તારીખ|ತಾರೀಖು|തീയതി|ਤਾਰੀਖ)/giu)) {
    const day = Number(m[1]);
    if (day >= 1 && day <= 31 && !out.some((f) => Math.abs(f.at - m.index!) < 3)) out.push({ at: m.index!, day });
  }
  return out.sort((a, b) => a.at - b.at);
}

function valid(y: number, m: number, d: number): string | undefined {
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d ? `${y}-${pad(m)}-${pad(d)}` : undefined;
}

/** A found date as yyyy-mm-dd: ahead of today for a next date, up to today for a past day. */
export function resolveDate(f: Found, ahead: boolean, today: string): string | undefined {
  const [ty, tm] = today.split("-").map(Number);
  if (f.year && f.month) return valid(f.year, f.month, f.day);
  const candidates: string[] = [];
  for (let k = -12; k <= 12; k++) {
    const mm = f.month ?? ((((tm - 1 + k) % 12) + 12) % 12) + 1;
    const yy = f.month ? ty + k : ty + Math.floor((tm - 1 + k) / 12);
    if (f.month && k !== 0 && Math.abs(k) > 1) continue;
    const iso = valid(yy, mm, f.day);
    if (iso) candidates.push(iso);
  }
  const sorted = [...new Set(candidates)].sort();
  return ahead ? sorted.find((d) => d > today) : sorted.reverse().find((d) => d <= today);
}

/** The court stage named in the words: "gawahi", "bahas", "P.E.". */
function stageIn(text: string): StageCode | undefined {
  const term = TERM_WORDS.find((t) => t.words.test(text))?.stage;
  if (term) return term;
  const shorthand = classifyPurpose(text);
  return shorthand === "misc" ? undefined : shorthand;
}

/** Is this a question? */
export function asksSomething(text: string): boolean {
  return QUESTION.test(text);
}

/**
 * Asking to update their case, without the details yet: "update my case",
 * "case update karna hai", "मेरी तारीख बदलनी है". "Update" as a verb only:
 * "any update on my case?" asks what is new, and is answered from the record.
 */
const WANTS_UPDATE =
  /\b(update|change|edit|correct)\s+(my|the|this|our)?\s*(case|date|next\s+date|hearing|next\s+hearing|tareekh|tarikh|diary)\b|\b(want|wanna|need|like|have)\s+to\s+(update|change)\b|\bhow\s+(do|can|should)\s+i\s+(update|change)\b|\b(update|change|badal|badl)\w*\s+kar(na|ni|ne|o|en|ein|un|u|ke|da|di|ni)?\b|\b(tareekh|tarikh|date)\s+(badal|badl)\w*|अपडेट\s+कर|(तारीख़?|डेट)\s+(बदल|अपडेट)|আপডেট\s+কর|அப்டேட்\s+செய்|అప్\u200c?డేట్\s+చే|અપડેટ\s+કર|ಅಪ್\u200c?ಡೇಟ್\s+ಮಾಡ|അപ്\u200c?ഡേറ്റ്\s+ചെയ്|ਅਪਡੇਟ\s+ਕਰ/iu;

export function wantsToUpdate(text: string): boolean {
  return WANTS_UPDATE.test(text);
}

/** After "tell me what happened": a date, a stage or a past event answers it ("20 January", "gawahi hui"). */
export function answersUpdate(text: string): boolean {
  return !QUESTION.test(text) && (datesIn(text).length > 0 || Boolean(stageIn(text)) || TOLD.test(text));
}

/** Does this sound like telling Tareekh what happened, not asking? */
export function soundsLikeUpdate(text: string): boolean {
  if (QUESTION.test(text)) return false;
  const nextDate = NEXT_CUE.test(text) && datesIn(text).length > 0;
  return nextDate || (TOLD.test(text) && Boolean(stageIn(text) || datesIn(text).length));
}

/** Read an update from loose words. Null when there is nothing to note. */
export function draftFromWords(text: string, now: Date = new Date()): DiaryDraft | null {
  const words = text.trim().slice(0, 500);
  if (!words) return null;
  const today = todayIst(now);
  const cue = NEXT_CUE.exec(words);
  const cueAt = cue ? cue.index : -1;
  const before = cueAt >= 0 ? words.slice(0, cueAt) : words;
  const after = cueAt >= 0 ? words.slice(cueAt) : "";
  const dates = datesIn(words);

  let nextDate: string | undefined;
  let happenedOn = today;
  if (cueAt >= 0) {
    const n = datesIn(after)[0];
    if (n) nextDate = resolveDate(n, true, today);
    const p = datesIn(before).at(-1);
    if (p) happenedOn = resolveDate(p, false, today) ?? today;
  } else if (dates.length) {
    // No "next date" said. The first date is the day it happened when the
    // words say something took place and that day is recent; otherwise it
    // is a date ahead. A second date is then the next date.
    const first = dates[0];
    const ahead = resolveDate(first, true, today);
    const past = resolveDate(first, false, today);
    const exact = first.month && first.year ? resolveDate(first, true, today) : undefined;
    const recent = past && daysBetween(past, today) <= 90;
    if (exact) {
      if (exact > today) nextDate = exact;
      else happenedOn = exact;
    } else if (!GOT.test(words) && HAPPENED.test(words) && recent) happenedOn = past!;
    else if (ahead) nextDate = ahead;
    if (!nextDate && dates[1]) nextDate = resolveDate(dates[1], true, today);
  }

  const stage = stageIn(before);
  const nextStage = after ? stageIn(after.slice(cue![0].length)) : undefined;
  const draft: DiaryDraft = { happenedOn, note: words.slice(0, 200) };
  if (stage) draft.stage = stage;
  if (nextDate) draft.nextDate = nextDate;
  if (nextStage) draft.nextStage = nextStage;
  return draft.stage || draft.nextDate ? draft : { happenedOn, note: draft.note };
}
