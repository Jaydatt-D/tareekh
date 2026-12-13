// Reading a case update from loose words, without a language model:
//   "aaj gawahi ho gayi, agli tareekh 15 January mili"
//   → happened today: evidence; next date 15 January (next year if need be).
// The result is always read back to the person before it is saved, so this
// errs towards leaving a part out rather than guessing it.

import { asciiDigits } from "@/core/cnr/cnr";
import type { StageCode } from "@/core/domain/types";
import { classifyPurpose, TERM_WORDS } from "@/core/lexicon/stages";
import { daysBetween, todayIst } from "@/core/speech/format";
import type { DiaryDraft, Outcome } from "@/core/diary/overlay";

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

/** A decision still ahead ("judgment reserved", "next date for judgment"): not a decided case. */
const DECISION_AHEAD = /\breserved\b|\bfor\s+(the\s+)?(judg(e)?ment|order|verdict|decision|faisla)\b|\b(judg(e)?ment|faisla|order|verdict)\s+(will|on|date|ki\s+tareekh|ke\s+liye)\b|\bwill\s+(be\s+)?(pass|give|pronounce|deliver|announce)|फ़?ैसले\s+के\s+लिए|फ़?ैसला\s+(सुरक्षित|आएगा)/iu;

/** The case itself, not a side matter. */
const CASE_ITSELF = /\b(case|judg(e)?ment|faisla|verdict|mukadma|mukadama|suit|matter)\b|केस|फ़?ैसला|मुक़?दमा/iu;

/** A side application decided, not the case: "bail rejected", "IA dismissed". */
const SIDE_MATTER = /\b(bail|application|i\.?\s?a\.?|adjournment|stay|petition\s+for|zamanat|jamanat)\b|ज़?मानत|अर्जी|आवेदन/iu;

const WON = /\b(we|i|hum|ham|humne|hamne)\s+(have\s+)?(won|jeet|jeete|jite|jit)(?!['’]t)\w*|\bwon\s+(the|our|my)\s+case\b|\bin\s+(our|my)\s+favou?r\b|\b(jeet|jit)\s+gay[ae]\b|\b(hamare|humare|mere)\s+(paksh|haq|hak|favour|favor)\s+(mein|me|main)\b|जीत\s+ग[एयई]|(हमारे|मेरे)\s+(पक्ष|हक़|हक)\s+में|जिंकलो|জিতে(ছি|\s+গেছি)|வெற்றி\s+பெற்றோம்|గెలిచా(ం|ము)|જીતી\s+ગયા|ಗೆದ್ದೆ(ವು|ವೆ)|ജയിച്ചു|ਜਿੱਤ\s+ਗਏ/iu;
const LOST = /\b(we|i|hum|ham)\s+(have\s+)?(lost|haar|har)\w*\s*(the\s+case|case|gay[ae])?\b|\blost\s+(the|our|my)\s+case\b|\b(haar|har)\s+gay[ae]\b|\b(went|ruled|decided|judg(e)?ment|order|faisla|verdict)\b[^.]{0,30}\bagainst\s+(us|me)\b|हार\s+ग[एयई]|(हमारे|मेरे)\s+ख़?िलाफ़?\s+(फ़?ैसला|निर्णय)|हरलो|হেরে\s+গেছি|தோற்றோம்|ఓడిపోయా(ం|ము)|હારી\s+ગયા|ಸೋತೆ(ವು|ವೆ)|തോറ്റു|ਹਾਰ\s+ਗਏ/iu;
const SETTLED = /\b(settled|settlement|compromise[d]?|samjhauta|samjhota|raazinama|razinama|rajinama)\b|समझौता|राजीनामा|आपसी\s+सहमति|আপস|சமரசம்|రాజీ|સમાધાન|ರಾಜಿ|ഒത്തുതീർപ്പ്|ਸਮਝੌਤਾ/iu;
const WITHDRAWN = /\b(withdr[ae]w\w*|withdrawn|wapas\s+le\s+liya|wapas\s+liya|wapas\s+le\s+li)\b|वापस\s+ले\s+लि(या|ी)|मागे\s+घेतला|প্রত্যাহার|வாபஸ்|ఉపసంహరించు|પાછો\s+ખેંચ|ಹಿಂಪಡೆ|പിൻവലി|ਵਾਪਸ\s+ਲੈ\s+ਲਿਆ/iu;
const DISMISSED = /\b(dismissed|kharij|khaarij|thrown\s+out)\b|ख़?ारिज|फेटाळ|খারিজ|தள்ளுபடி|కొట్టివే|રદ\s+કર|ವಜಾ|തള്ളി|ਖਾਰਜ/iu;
const DECIDED =
  /\b(judg(e)?ment|faisla|faisala|verdict|decision|final\s+order)\s+(was\s+|has\s+been\s+|is\s+|got\s+)?(passed|given|pronounced|delivered|announced|came|out|aa\s+gaya|ho\s+gaya|hua|sunaya|suna\s+diya|de\s+diya)\b|\b(passed|gave|pronounced|delivered|announced|given)\s+(the\s+|a\s+|his\s+|her\s+|its\s+|final\s+)*(judg(e)?ment|verdict|decision|final\s+order)\b|\b(case|matter|mukadma|mukadama|mukadmaa)\s+(is\s+|was\s+|has\s+been\s+|got\s+)?(disposed|decided|over|closed|finished|ended|khatam|khatm|samapt|nipat)\w*|\bdisposed\s+of\b|\bdisposed\b|फ़?ैसला\s+(हो\s+गया|आ\s+गया|सुना\s+दिया|सुनाया|हुआ)|निर्णय\s+(हो\s+गया|आ\s+गया|दिया)|(केस|मुकदमा|मुक़दमा)\s+(ख़?त्म|समाप्त|निपट)\S*\s+(हो\s+गया|हो\s+चुका|हुआ)|निकाल\s+(लागला|दिला)|রায়\s+(হয়েছে|দিয়েছে)|மামলা\s+முடிந்தது|தீர்ப்பு\s+(வந்தது|வழங்கப்பட்டது)|తీర్పు\s+(వచ్చింది|ఇచ్చారు)|ચુકાદો\s+(આવ્યો|આપ્યો)|ತೀರ್ಪು\s+(ಬಂದಿದೆ|ನೀಡಿದ)|വിധി\s+(വന്നു|പറഞ്ഞു)|ਫ਼?ੈਸਲਾ\s+(ਹੋ\s+ਗਿਆ|ਆ\s+ਗਿਆ)/iu;

/** "There is no next date", "tareekh nahi mili": none was given. */
const NO_NEXT =
  /\bno\s+(next\s+|new\s+)?(date|tareekh|tarikh|hearing\s+date)\b|\b(next\s+|new\s+)?(date|tareekh|tarikh)\s+(is\s+|was\s+|has\s+)?(not|nahi|nahin|nhi)\s+(been\s+)?(given|mili|fixed|di|diya|lagi|aayi|yet|decided)\b|\bnot\s+(been\s+)?given\s+(a|any)\s+(next\s+|new\s+)?date\b|\bkoi\s+(agli\s+|nayi\s+)?(tareekh|tarikh|date)\s+(nahi|nahin|nhi)\b|(अगली\s+|नई\s+)?(तारीख़?|डेट)\s+नहीं\s+(मिली|दी|लगी|है|आई)|कोई\s+(अगली\s+|नई\s+)?(तारीख़?|डेट)\s+नहीं/iu;

/** Still ahead: "how long until the case ends", "case khatam hone mein kitna time". */
const ENDING_AHEAD = /होने\s+में|होने\s+तक|कितना\s+(टाइम|समय|वक़?्त)|कब\s+तक|\bhone\s+(m(e|ein|ai)n?|tak)\b|\bkitna\s+(time|samay|waqt)\b|\bkab\s+tak\b|\bhow\s+long\b|\bwhen\s+will\b/iu;

/** How the case ended, if the words say it did (and not that a decision is still ahead). */
/**
 * Told as an instruction, in a case's own chat: "mark the case as closed",
 * "close this case", "mark it as won", "केस बंद कर दो". What it should be
 * marked as, if it says.
 */
const MARK_AS = /\b(mark|set|put|change|update|show)\s+(it|this|the|my|our)?\s*(case|matter|mukadma)?\s*(status\s+)?(as|to)\s+(\w+)/iu;
const CLOSE_IT = /\b(close|end|finish)\s+(this|the|my|our)\s+(case|matter)\b|\b(case|mukadma|mukadama|matter)\s+(ko\s+)?(band|close|closed|khatam|khatm|samapt)\s+(kar|kr)\w*|(केस|मुक़?दमा|मामला)\s+(को\s+)?(बंद|ख़?त्म|समाप्त|क्लोज़?)\s+कर|(केस|मुक़?दमा)\s+बंद\s+(हो\s+गया|हुआ)|केस\s+बंद\s+करा|केस\s+बंद\s+झाली|केस\s+बंद\s+करा|মামলা\s+বন্ধ|வழக்கை\s+முடி|కేసు\s+ముగించ|કેસ\s+બંધ|ಕೇಸ್\s+ಮುಚ್ಚ|കേസ്\s+അവസാനിപ്പി|ਕੇਸ\s+ਬੰਦ/iu;
const MARKED: [RegExp, Outcome][] = [
  [/^(won|win|jeet|jeeta|jita)$/i, "won"],
  [/^(lost|lose|haar|hara|haara)$/i, "lost"],
  [/^(settled|settlement|compromise[d]?)$/i, "settled"],
  [/^(withdrawn|withdraw)$/i, "withdrawn"],
  [/^(dismissed|kharij)$/i, "dismissed"],
  [/^(closed|close|decided|disposed|done|finished|over|complete[d]?|ended|khatam|band)$/i, "decided"],
];

function markedAs(text: string): Outcome | undefined {
  const m = MARK_AS.exec(text);
  if (m) {
    const hit = MARKED.find(([re]) => re.test(m[6]));
    if (hit) return hit[1];
  }
  return CLOSE_IT.test(text) ? "decided" : undefined;
}

export function outcomeIn(text: string): Outcome | undefined {
  if (QUESTION.test(text) || DECISION_AHEAD.test(text) || ENDING_AHEAD.test(text)) return undefined;
  const marked = markedAs(text);
  if (marked) return marked;
  // "Bail granted in our favour", "IA dismissed": a side matter, unless the case itself is named.
  if (SIDE_MATTER.test(text) && !CASE_ITSELF.test(text)) return undefined;
  if (WON.test(text)) return "won";
  if (LOST.test(text)) return "lost";
  if (WITHDRAWN.test(text)) return "withdrawn";
  if (DISMISSED.test(text)) return "dismissed";
  if (SETTLED.test(text) && /\b(ho\s+gaya|hua|done|reached|settled|compromised)\b|हो\s+गया|हुआ/iu.test(text)) return "settled";
  if (DECIDED.test(text)) return "decided";
  return undefined;
}

/** "No next date" said. */
export function saysNoNext(text: string): boolean {
  return !QUESTION.test(text) && NO_NEXT.test(text);
}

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
  return !QUESTION.test(text) && (datesIn(text).length > 0 || Boolean(stageIn(text)) || TOLD.test(text) || Boolean(outcomeIn(text)) || saysNoNext(text));
}

/** Does this sound like telling Tareekh what happened, not asking? */
export function soundsLikeUpdate(text: string): boolean {
  if (QUESTION.test(text)) return false;
  if (outcomeIn(text) || saysNoNext(text)) return true;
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
  const outcome = outcomeIn(words);
  if (stage) draft.stage = stage;
  if (outcome) {
    // Decided: there is no next date to give.
    draft.outcome = outcome;
    draft.stage ??= "judgment";
    return draft;
  }
  if (nextDate) draft.nextDate = nextDate;
  else if (saysNoNext(words)) draft.noNext = true;
  if (nextStage) draft.nextStage = nextStage;
  return draft.stage || draft.nextDate || draft.noNext ? draft : { happenedOn, note: draft.note };
}
