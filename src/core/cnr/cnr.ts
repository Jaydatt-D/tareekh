// CNR (Case Number Record): the 16-character id eCourts gives every case.
//   BR PT 01 001234 2023
//   ── ── ── ────── ────
//   │  │  │  │      └ year of filing
//   │  │  │  └ serial number
//   │  │  └ court establishment number
//   │  └ district code
//   └ state code
//
// People rarely type a CNR; they read it off a notice and say it, in their own
// language, with fillers: "B for Bombay, R P T, zero ek, double zero…". The
// decoder below turns that speech into characters, constrained by the CNR's
// shape (four letters, then twelve digits), so "oh" becomes O in the letter
// part and 0 in the digit part.

import { establishmentFor, STATES } from "@/core/gazetteer/courts";

export const CNR_RE = /^[A-Z]{4}\d{12}$/;
const CNR_FIND = /[A-Z]{4}\d{12}/;

/** A case a person added without a CNR (from a paper or their words): private to them. */
export const PAPER_ID = /^PAPER-[A-F0-9]{10}$/;

/** A CNR, or the id of a case a person added without one. */
export function isCaseId(value: string): boolean {
  return PAPER_ID.test(value) || isValidCnr(value);
}

export function isValidCnr(value: string): boolean {
  if (!CNR_RE.test(value)) return false;
  const year = Number(value.slice(12));
  return year >= 1950 && year <= new Date().getFullYear() + 1 && value.slice(0, 2) in STATES;
}

export function normalizeCnr(value: string): string {
  // A case the person added keeps its own shape (its dash is part of it).
  const own = /^\s*PAPER-?([A-F0-9]{10})\s*$/i.exec(value);
  if (own) return `PAPER-${own[1].toUpperCase()}`;
  return value.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export type DecodedCnr = {
  cnr: string;
  stateCode: string;
  state?: string;
  districtCode: string;
  courtCode: string;
  serial: string;
  year: number;
  court?: ReturnType<typeof establishmentFor>;
};

export function decodeCnr(raw: string): DecodedCnr | undefined {
  const cnr = normalizeCnr(raw);
  if (!CNR_RE.test(cnr)) return undefined;
  const stateCode = cnr.slice(0, 2);
  return {
    cnr,
    stateCode,
    state: STATES[stateCode]?.name,
    districtCode: cnr.slice(2, 4),
    courtCode: cnr.slice(4, 6),
    serial: cnr.slice(6, 12),
    year: Number(cnr.slice(12, 16)),
    court: establishmentFor(cnr),
  };
}

/** Space a CNR out for speech: "B R P T, 0 1, 0 0 1 2 3 4, 2 0 2 3". */
export function spokenCnr(cnr: string): string {
  const c = normalizeCnr(cnr);
  const groups = [c.slice(0, 4), c.slice(4, 6), c.slice(6, 12), c.slice(12, 16)].filter(Boolean);
  return groups.map((g) => g.split("").join(" ")).join(", ");
}

/** Display form: "BRPT01-001234-2023". */
export function displayCnr(cnr: string): string {
  const c = normalizeCnr(cnr);
  return c.length === 16 ? `${c.slice(0, 6)}-${c.slice(6, 12)}-${c.slice(12)}` : c;
}

// ---------------------------------------------------------------------------
// Spoken-CNR decoding

const DIGITS: Record<string, string> = {};
const addDigits = (words: string[], digit: string) => words.forEach((w) => (DIGITS[w] = digit));
addDigits(["zero", "oh", "o", "shunya", "sunya", "shunna", "shunno", "jero", "sifar", "शून्य", "ज़ीरो", "जीरो", "शुन्य", "শূন্য", "জিরো", "பூஜ்ஜியம்", "பூஜ்யம்", "சைபர்", "poojyam", "saibar"], "0");
addDigits(["one", "won", "ek", "ekk", "एक", "এক", "ஒன்று", "ஒன்னு", "onnu", "ondru"], "1");
addDigits(["two", "too", "to", "do", "dui", "दो", "दोन", "don", "দুই", "இரண்டு", "ரெண்டு", "rendu", "irandu"], "2");
addDigits(["three", "tree", "teen", "tin", "तीन", "তিন", "மூன்று", "மூணு", "moonu", "munru"], "3");
addDigits(["four", "for", "char", "chaar", "चार", "চার", "நான்கு", "நாலு", "naalu", "nangu"], "4");
addDigits(["five", "paanch", "panch", "pach", "पाँच", "पांच", "पाच", "পাঁচ", "ஐந்து", "அஞ்சு", "anju", "aindhu"], "5");
addDigits(["six", "chhah", "chah", "chhe", "che", "saha", "chhoy", "छह", "छः", "छे", "सहा", "ছয়", "ছয়", "ஆறு", "aaru"], "6");
addDigits(["seven", "saat", "sat", "सात", "সাত", "ஏழு", "ezhu", "elu"], "7");
addDigits(["eight", "aath", "ath", "aat", "आठ", "আট", "எட்டு", "ettu"], "8");
addDigits(["nine", "nau", "nav", "nou", "noy", "नौ", "नऊ", "নয়", "নয়", "ஒன்பது", "ombathu", "onbadhu"], "9");
// Telugu, Gujarati, Kannada, Malayalam and Punjabi.
addDigits(["సున్నా", "sunna", "શૂન્ય", "ಸೊನ್ನೆ", "sonne", "പൂജ്യം", "ਸਿਫ਼ਰ", "ਸਿਫਰ"], "0");
addDigits(["ఒకటి", "okati", "એક", "ಒಂದು", "ondu", "ഒന്ന്", "ਇੱਕ", "ਇਕ", "ikk"], "1");
addDigits(["రెండు", "બે", "ಎರಡು", "eradu", "രണ്ട്", "randu", "ਦੋ"], "2");
addDigits(["మూడు", "moodu", "ત્રણ", "tran", "ಮೂರು", "mooru", "മൂന്ന്", "moonnu", "ਤਿੰਨ", "tinn"], "3");
addDigits(["నాలుగు", "nalugu", "ચાર", "ನಾಲ್ಕು", "naalku", "നാല്", "ਚਾਰ"], "4");
addDigits(["ఐదు", "aidu", "પાંચ", "ಐದು", "അഞ്ച്", "ਪੰਜ", "panj"], "5");
addDigits(["ఆరు", "છ", "chha", "ಆರು", "ആറ്", "ਛੇ"], "6");
addDigits(["ఏడు", "સાત", "ಏಳು", "ഏഴ്", "ਸੱਤ", "satt"], "7");
addDigits(["ఎనిమిది", "enimidi", "આઠ", "ಎಂಟು", "entu", "എട്ട്", "ਅੱਠ", "atth"], "8");
addDigits(["తొమ్మిది", "tommidi", "નવ", "ಒಂಬತ್ತು", "ombattu", "ഒമ്പത്", "ਨੌਂ", "ਨੌ"], "9");

const LETTERS: Record<string, string> = {};
const LETTER_NAMES: Record<string, string[]> = {
  A: ["a", "ay", "ए", "এ", "ஏ"],
  B: ["b", "bee", "bi", "बी", "বি", "பி"],
  C: ["c", "see", "sea", "si", "सी", "সি", "சி"],
  D: ["d", "dee", "di", "डी", "ডি", "டி"],
  E: ["e", "ee", "ई", "ই", "இ"],
  F: ["f", "ef", "eff", "एफ", "এফ", "எஃப்"],
  G: ["g", "gee", "jee", "जी", "জি", "ஜி"],
  H: ["h", "aitch", "haitch", "etch", "edge", "each", "ech", "aych", "हेच", "एच", "এইচ", "ஹெச்"],
  I: ["i", "eye", "आई", "আই", "ஐ"],
  J: ["j", "jay", "जे", "জে", "ஜே"],
  K: ["k", "kay", "के", "কে", "கே"],
  L: ["l", "el", "ell", "एल", "এল", "எல்"],
  M: ["m", "em", "एम", "এম", "எம்"],
  N: ["n", "en", "एन", "এন", "என்"],
  O: ["o", "oh", "ओ", "ও", "ஓ"],
  P: ["p", "pee", "pea", "pi", "पी", "পি", "பி"],
  Q: ["q", "cue", "queue", "क्यू", "কিউ", "க்யூ"],
  R: ["r", "ar", "are", "aar", "आर", "আর", "ஆர்"],
  S: ["s", "es", "ess", "एस", "এস", "எஸ்"],
  T: ["t", "tee", "tea", "ti", "टी", "টি", "டி"],
  U: ["u", "you", "yu", "yoo", "ewe", "यू", "ইউ", "யூ"],
  V: ["v", "vee", "vi", "वी", "ভি", "வி"],
  W: ["w", "doubleyou", "डब्ल्यू", "ডাবলিউ", "டபிள்யூ"],
  X: ["x", "ex", "एक्स", "এক্স", "எக்ஸ்"],
  Y: ["y", "why", "वाई", "ওয়াই", "ஒய்"],
  Z: ["z", "zed", "zee", "ज़ेड", "जेड", "জেড", "இசட்"],
};
for (const [letter, names] of Object.entries(LETTER_NAMES)) for (const n of names) LETTERS[n] = letter;

// Letter names in Indian scripts, longest first: "एमएचपीयू" heard as one word is M H P U.
const SCRIPT_LETTERS = Object.entries(LETTER_NAMES)
  .flatMap(([letter, names]) => names.filter((n) => !/^[a-z]+$/.test(n)).map((n) => [n, letter] as const))
  .sort((a, b) => b[0].length - a[0].length);

/** A word made only of letter names ("एमएचपीयू"): its letters, else undefined. */
function joinedLetters(word: string): string | undefined {
  if (/^[a-z\d]*$/.test(word)) return undefined;
  let rest = word;
  let out = "";
  while (rest) {
    const hit = SCRIPT_LETTERS.find(([n]) => rest.startsWith(n));
    if (!hit) return undefined;
    out += hit[1];
    rest = rest.slice(hit[0].length);
  }
  return out.length >= 2 && out.length <= 4 ? out : undefined;
}

// Numbers said as numbers: "two thousand twenty four", "twenty twenty four", "twelve thirty four".
const UNITS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9 };
const TEENS: Record<string, number> = { ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
const TENS: Record<string, number> = { twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const THOUSAND = new Set(["thousand", "hazaar", "hazar", "हज़ार", "हजार"]);
const unitOf = (w: string | undefined) => (w === undefined ? undefined : (UNITS[w] ?? (w in DIGITS && DIGITS[w] !== "0" ? Number(DIGITS[w]) : undefined)));

/** Under 100 at words[i]: "twenty four", "twenty", "thirteen". [value, words used]. */
function underHundred(words: string[], i: number): [number, number] | undefined {
  const w = words[i];
  if (w in TEENS) return [TEENS[w], 1];
  if (w in TENS) {
    const u = UNITS[words[i + 1]];
    return u ? [TENS[w] + u, 2] : [TENS[w], 1];
  }
  return undefined;
}

/** Number words turned into the digits they say; single digits ("two") are left as they are. */
function numberWords(words: string[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < words.length; ) {
    // "two thousand [twenty four | 24]", "do hazaar 24"
    const u = unitOf(words[i]);
    if (u && THOUSAND.has(words[i + 1])) {
      let j = i + 2;
      let rest = 0;
      if (words[j] === "and") j += 1;
      const tail = underHundred(words, j);
      if (tail) [rest, j] = [tail[0], j + tail[1]];
      else if (/^\d{1,3}$/.test(words[j] ?? "")) [rest, j] = [Number(words[j]), j + 1];
      else if (unitOf(words[j])) [rest, j] = [unitOf(words[j])!, j + 1];
      out.push(String(u * 1000 + rest));
      i = j;
      continue;
    }
    // "twenty twenty four", "twelve thirty four": each part two digits.
    const two = underHundred(words, i);
    if (two) {
      out.push(String(two[0]).padStart(2, "0"));
      i += two[1];
      continue;
    }
    out.push(words[i]);
    i += 1;
  }
  return out;
}

const NATIVE_DIGITS = ["०१२३४५६७८९", "০১২৩৪৫৬৭৮৯", "௦௧௨௩௪௫௬௭௮௯", "੦੧੨੩੪੫੬੭੮੯", "૦૧૨૩૪૫૬૭૮૯", "౦౧౨౩౪౫౬౭౮౯", "೦೧೨೩೪೫೬೭೮೯", "൦൧൨൩൪൫൬൭൮൯"];

export function asciiDigits(text: string): string {
  return text.replace(/[०-९০-৯௦-௯੦-੯૦-૯౦-౯೦-೯൦-൯]/g, (ch) => {
    for (const set of NATIVE_DIGITS) {
      const i = set.indexOf(ch);
      if (i >= 0) return String(i);
    }
    return ch;
  });
}

type Token = { letter?: string; digit?: string; literal?: string; gap?: true };

function tokenize(text: string): Token[] {
  let t = asciiDigits(text.toLowerCase().normalize("NFC")).replace(/़/g, "");
  // "B for Bombay", "D as in Delhi", "P se Patna" → the letter alone.
  t = t.replace(/\b([a-z])\s+(?:for|as in|like|se|फॉर|फ़ॉर|से)\s+[\p{L}]+/gu, "$1");
  // "double zero" / "triple 7" / "डबल ज़ीरो".
  t = t.replace(/(^|\s)(?:double|dabal|dubble|डबल|ডাবল|டபுள்|డబుల్|ડબલ|ಡಬಲ್|ഡബിൾ|ਡਬਲ)\s+(\S+)/g, "$1$2 $2");
  t = t.replace(/(^|\s)(?:triple|tripal|ट्रिपल|ট্রিপল|ட்ரிபிள்)\s+(\S+)/g, "$1$2 $2 $2");
  t = t.replace(/double\s*you/g, "doubleyou");
  const words = numberWords(t.split(/[\s,.\-/:;।|]+/).filter(Boolean));
  const out: Token[] = [];
  for (const w of words) {
    const joined = joinedLetters(w);
    if (joined && !(w in LETTERS) && !(w in DIGITS)) {
      out.push({ literal: joined.toUpperCase() });
      continue;
    }
    if (/^[a-z]*\d[a-z\d]*$/.test(w) && /\d/.test(w)) {
      out.push({ literal: w.toUpperCase() });
      continue;
    }
    if (/^[a-z]{4}$/.test(w) && w.slice(0, 2).toUpperCase() in STATES && !(w in DIGITS) && !(w in LETTERS)) {
      // The four letters of a CNR said as one word ("brpt").
      out.push({ literal: w.toUpperCase() });
      continue;
    }
    const letter = LETTERS[w];
    const digit = DIGITS[w];
    out.push(letter || digit ? { letter, digit } : { gap: true });
  }
  return out;
}

/** Split tokens into runs separated by two or more ordinary words. */
function segments(tokens: Token[]): Token[][] {
  const out: Token[][] = [[]];
  let gaps = 0;
  for (const tok of tokens) {
    if (tok.gap) {
      gaps += 1;
      if (gaps === 2 && out[out.length - 1].length) out.push([]);
      continue;
    }
    gaps = 0;
    out[out.length - 1].push(tok);
  }
  return out.filter((s) => s.length);
}

function decodeSegment(tokens: Token[]): string {
  let out = "";
  for (const tok of tokens) {
    const inLetters = out.length < 4 && !/\d/.test(out);
    if (tok.literal) out += tok.literal;
    else if (inLetters && tok.letter) out += tok.letter;
    else if (tok.digit) out += tok.digit;
  }
  return out;
}

export type CnrParse = { cnr?: string; partial?: string };

/**
 * Decode speech into a CNR, guided by its shape: letters until four letters
 * are collected, digits after that. Ordinary words around the number
 * ("mera case number hai…") are ignored.
 */
/**
 * Clock times like "10:05 PM" or "9.30 am" removed. A message copied from a
 * chat often ends with the time it was sent ("…Patna10:05 PM"), and its digits
 * would otherwise be read as part of a CNR number.
 */
export function withoutClockTimes(text: string): string {
  return text
    .replace(/(?<![\d:])\d{1,2}:\d{2}(?::\d{2})?(?:\s*[ap]\.?\s?m\b\.?)?(?![\d:])/gi, " ")
    .replace(/(?<![\d.])\d{1,2}\.\d{2}\s*[ap]\.?\s?m\b\.?/gi, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export function cnrFromSpeech(text: string): CnrParse {
  // A CNR typed or recognised as one word already.
  text = withoutClockTimes(text);
  const direct = normalizeCnr(asciiDigits(text)).match(CNR_FIND);
  if (direct) return { cnr: direct[0] };

  let best: string | undefined;
  for (const seg of segments(tokenize(text))) {
    const out = decodeSegment(seg);
    const full = out.match(CNR_FIND);
    if (full) return { cnr: full[0] };
    const partial = out.match(/[A-Z]{4}\d{2,11}/);
    if (partial && (!best || partial[0].length > best.length)) best = partial[0];
  }
  return best ? { partial: best } : {};
}

/** Join a remembered partial CNR with what the person said next. */
export function completeCnr(partial: string, text: string): CnrParse {
  const again = cnrFromSpeech(text);
  if (again.cnr) return again;
  let digits = "";
  for (const tok of tokenize(text)) {
    if (tok.literal) digits += tok.literal.replace(/\D/g, "");
    else if (tok.digit) digits += tok.digit;
  }
  const joined = partial + digits;
  const m = joined.match(CNR_FIND);
  if (m) return { cnr: m[0] };
  return joined.length > partial.length ? { partial: joined } : { partial };
}

/** A ten-digit Indian mobile number spoken or typed, as +91XXXXXXXXXX. */
export function phoneFromSpeech(text: string): string | undefined {
  let digits = "";
  for (const tok of tokenize(text)) {
    if (tok.literal) digits += tok.literal.replace(/\D/g, "");
    else if (tok.digit) digits += tok.digit;
  }
  if (!digits) digits = asciiDigits(text).replace(/\D/g, "");
  const m = digits.match(/(?:91)?([6-9]\d{9})$/) ?? digits.match(/([6-9]\d{9})/);
  return m ? `+91${m[1]}` : undefined;
}
