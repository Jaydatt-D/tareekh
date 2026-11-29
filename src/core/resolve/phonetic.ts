// Cross-script, accent-tolerant name matching.
//
// Speech-to-text writes the same name many ways: राम प्रसाद, Ram Prasad,
// Raam Prashad, রাম প্রসাদ. We transliterate Indic scripts to Latin, then fold
// spellings that sound alike in Indian speech (aspirates, sh/s, v/w, z/j,
// vowel length, doubled letters) into a phonetic key, and compare keys with
// edit distance.

type Script = {
  consonants: Record<string, string>;
  vowels: Record<string, string>;
  matras: Record<string, string>;
  virama: string;
  extra?: Record<string, string>;
  /** Keep the inherent vowel at the end of a word (Telugu, Kannada, Malayalam: "సుబ్బయ్య" is subbayya). */
  keepFinalVowel?: boolean;
};

const DEVANAGARI: Script = {
  vowels: { "अ": "a", "आ": "a", "इ": "i", "ई": "i", "उ": "u", "ऊ": "u", "ऋ": "ri", "ए": "e", "ऐ": "ai", "ओ": "o", "औ": "au" },
  matras: { "ा": "a", "ि": "i", "ी": "i", "ु": "u", "ू": "u", "ृ": "ri", "े": "e", "ै": "ai", "ो": "o", "ौ": "au", "ॅ": "e", "ॉ": "o" },
  consonants: {
    "क": "k", "ख": "kh", "ग": "g", "घ": "gh", "ङ": "n", "च": "ch", "छ": "chh", "ज": "j", "झ": "jh", "ञ": "n",
    "ट": "t", "ठ": "th", "ड": "d", "ढ": "dh", "ण": "n", "त": "t", "थ": "th", "द": "d", "ध": "dh", "न": "n",
    "प": "p", "फ": "ph", "ब": "b", "भ": "bh", "म": "m", "य": "y", "र": "r", "ल": "l", "व": "v", "श": "sh",
    "ष": "sh", "स": "s", "ह": "h", "ळ": "l", "क़": "k", "ख़": "kh", "ग़": "g", "ज़": "z", "ड़": "r", "ढ़": "rh", "फ़": "f",
  },
  virama: "्",
  extra: { "ं": "n", "ँ": "n", "ः": "h", "़": "" },
};

const BENGALI: Script = {
  vowels: { "অ": "o", "আ": "a", "ই": "i", "ঈ": "i", "উ": "u", "ঊ": "u", "ঋ": "ri", "এ": "e", "ঐ": "oi", "ও": "o", "ঔ": "ou" },
  matras: { "া": "a", "ি": "i", "ী": "i", "ু": "u", "ূ": "u", "ৃ": "ri", "ে": "e", "ৈ": "oi", "ো": "o", "ৌ": "ou" },
  consonants: {
    "ক": "k", "খ": "kh", "গ": "g", "ঘ": "gh", "ঙ": "n", "চ": "ch", "ছ": "chh", "জ": "j", "ঝ": "jh", "ঞ": "n",
    "ট": "t", "ঠ": "th", "ড": "d", "ঢ": "dh", "ণ": "n", "ত": "t", "থ": "th", "দ": "d", "ধ": "dh", "ন": "n",
    "প": "p", "ফ": "ph", "ব": "b", "ভ": "bh", "ম": "m", "য": "j", "র": "r", "ল": "l", "শ": "sh", "ষ": "sh",
    "স": "s", "হ": "h", "ড়": "r", "ঢ়": "rh", "য়": "y", "ৎ": "t",
  },
  virama: "্",
  extra: { "ং": "ng", "ঁ": "n", "ঃ": "h", "়": "" },
};

const TAMIL: Script = {
  vowels: { "அ": "a", "ஆ": "a", "இ": "i", "ஈ": "i", "உ": "u", "ஊ": "u", "எ": "e", "ஏ": "e", "ஐ": "ai", "ஒ": "o", "ஓ": "o", "ஔ": "au" },
  matras: { "ா": "a", "ி": "i", "ீ": "i", "ு": "u", "ூ": "u", "ெ": "e", "ே": "e", "ை": "ai", "ொ": "o", "ோ": "o", "ௌ": "au" },
  consonants: {
    "க": "k", "ங": "n", "ச": "s", "ஞ": "n", "ட": "t", "ண": "n", "த": "t", "ந": "n", "ப": "p", "ம": "m",
    "ய": "y", "ர": "r", "ல": "l", "வ": "v", "ழ": "l", "ள": "l", "ற": "r", "ன": "n", "ஜ": "j", "ஷ": "sh",
    "ஸ": "s", "ஹ": "h",
  },
  virama: "்",
};

// Telugu, Gujarati, Kannada, Malayalam and Gurmukhi sit in Unicode blocks laid
// out in parallel with Devanagari (the old ISCII order), so their tables are
// Devanagari's shifted by a fixed offset, plus the few letters each script has
// of its own. Devanagari's precomposed nukta letters (U+0958+) are not shifted:
// those code points mean different letters in other blocks.
const SHARED: Script = {
  ...DEVANAGARI,
  vowels: { ...DEVANAGARI.vowels, "ऎ": "e", "ऒ": "o", "ऌ": "li" },
  matras: { ...DEVANAGARI.matras, "ॆ": "e", "ॊ": "o", "ॄ": "ri" },
  consonants: Object.fromEntries(
    // Single code points only: a decomposed "ज़" would otherwise shift onto plain ja.
    Object.entries({ ...DEVANAGARI.consonants, "ऱ": "r", "ऩ": "n", "ऴ": "l" }).filter(([ch]) => [...ch].length === 1 && ch.codePointAt(0)! < 0x958),
  ),
};

function shifted(offset: number, own: Record<string, string> = {}, keepFinalVowel = false): Script {
  const move = (m: Record<string, string>) => Object.fromEntries(Object.entries(m).map(([ch, v]) => [String.fromCodePoint(ch.codePointAt(0)! + offset), v]));
  return {
    vowels: move(SHARED.vowels),
    matras: move(SHARED.matras),
    consonants: { ...move(SHARED.consonants), ...own },
    virama: String.fromCodePoint(SHARED.virama.codePointAt(0)! + offset),
    extra: move(SHARED.extra ?? {}),
    keepFinalVowel,
  };
}

const GURMUKHI = shifted(0x100, { "ਖ਼": "kh", "ਗ਼": "g", "ਜ਼": "z", "ੜ": "r", "ਫ਼": "f", "ਲ਼": "l" });
GURMUKHI.extra = { ...GURMUKHI.extra, "ੰ": "n", "ੱ": "" };
const GUJARATI = shifted(0x180);
const TELUGU = shifted(0x300, {}, true);
const KANNADA = shifted(0x380, {}, true);
const MALAYALAM = shifted(0x400, {}, true);
// Malayalam chillu letters: a consonant with no vowel, written as one glyph.
MALAYALAM.extra = { ...MALAYALAM.extra, "ൺ": "n", "ൻ": "n", "ർ": "r", "ൽ": "l", "ൾ": "l", "ൿ": "k" };

const SCRIPTS = [DEVANAGARI, BENGALI, TAMIL, GURMUKHI, GUJARATI, TELUGU, KANNADA, MALAYALAM];

function scriptFor(ch: string): Script | undefined {
  return SCRIPTS.find((s) => ch in s.consonants || ch in s.vowels || ch in s.matras || ch === s.virama || (s.extra && ch in s.extra));
}

/** Transliterate the eight Indic scripts we support to rough Latin; other text passes through. */
export function toLatin(input: string): string {
  const text = input.normalize("NFC");
  let out = "";
  const chars = [...text];
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const s = scriptFor(ch);
    if (!s) {
      out += ch;
      continue;
    }
    if (ch in s.consonants) {
      out += s.consonants[ch];
      const nx = chars[i + 1];
      const nextIsMod = nx !== undefined && (nx in s.matras || nx === s.virama || nx === "़" || nx === "়" || s.extra?.[nx] === "");
      const nextIsLetter = nx !== undefined && scriptFor(nx) !== undefined;
      // Inherent vowel, dropped at the end of a word (Hindi schwa deletion)
      // except in the Dravidian scripts, which keep it.
      if (!nextIsMod && (nextIsLetter || s.keepFinalVowel)) out += s === BENGALI ? "o" : "a";
      continue;
    }
    if (ch in s.vowels) out += s.vowels[ch];
    else if (ch in s.matras) out += s.matras[ch];
    else if (s.extra && ch in s.extra) out += s.extra[ch];
    // virama: nothing
  }
  return out;
}

/** Fold a Latin spelling into a phonetic key: "Raam Prashad" and "Ram Prasad" → "ramprasad". */
export function phoneticKey(word: string): string {
  let w = toLatin(word).toLowerCase().replace(/[^a-z]/g, "");
  if (!w) return "";
  w = w
    .replace(/ck/g, "k")
    .replace(/([kgcjtdpb])h/g, "$1")
    .replace(/sh/g, "s")
    .replace(/ph|f/g, "p")
    .replace(/w/g, "v")
    .replace(/z/g, "j")
    .replace(/q/g, "k")
    .replace(/x/g, "ks")
    .replace(/c/g, "k")
    .replace(/ee|ii|ey|ay|ai|ei/g, (m) => (m === "ee" || m === "ii" ? "i" : "e"))
    .replace(/oo|uu|ou/g, "u")
    .replace(/au/g, "o")
    .replace(/aa/g, "a")
    .replace(/(.)\1+/g, "$1");
  // Trailing vowels and h differ freely ("Yadav"/"Yadava", "Shah"/"Sha").
  w = w.replace(/[ah]+$/, "");
  return w;
}

/** Edit-distance similarity, 0..1. */
export function similarity(a: string, b: string): number {
  if (a === b) return 1;
  const m = a.length;
  const n = b.length;
  if (!m || !n) return 0;
  const row = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    let diag = row[0];
    row[0] = i;
    for (let j = 1; j <= n; j++) {
      const tmp = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = tmp;
    }
  }
  return 1 - row[n] / Math.max(m, n);
}

const STOP = new Set(
  [
    "mera", "meri", "mere", "mujhe", "hai", "hain", "ka", "ki", "ke", "ko", "me", "mein", "main", "aur", "case", "kes", "court", "kort",
    "versus", "vs", "v", "banam", "virudh", "viruddh", "against", "my", "the", "is", "a", "an", "in", "of", "at", "and", "number", "no",
    "umm", "um", "uh", "matlab", "woh", "wo", "ji", "sir", "madam", "bhai", "civil", "family", "district", "zila", "jila", "nyayalay",
    "adalat", "wala", "wali", "vala", "hamara", "hamari", "apna", "tha", "thi",
    "मेरा", "मेरी", "मेरे", "का", "की", "के", "को", "में", "है", "हैं", "और", "केस", "कोर्ट", "बनाम", "विरुद्ध", "ज़िला", "जिला", "न्यायालय",
    "अदालत", "वाला", "वाली", "हमारा", "आहे", "माझी", "माझा", "मध्ये", "कोर्टात", "आमার", "আমার", "মামলা", "বনাম", "আদালত", "আছে", "কোর্টে",
    "என்", "வழக்கு", "எதிர்", "நீதிமன்றத்தில்", "நீதிமன்றம்",
  ].map((w) => w.toLowerCase()),
);

/** Content words of an utterance, as phonetic keys. */
export function keyTokens(text: string): string[] {
  return text
    .toLowerCase()
    .normalize("NFC")
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((t) => t && !STOP.has(t))
    .map(phoneticKey)
    .filter((k) => k.length >= 2);
}

/**
 * How well a known phrase (a party name, a district) appears in what was
 * said: average best similarity of the phrase's words, 0..1.
 */
export function phraseScore(phrase: string, spoken: string[]): number {
  const words = keyTokens(phrase);
  if (!words.length || !spoken.length) return 0;
  let total = 0;
  for (const w of words) {
    let best = 0;
    for (const s of spoken) best = Math.max(best, similarity(w, s));
    total += best;
  }
  return total / words.length;
}
