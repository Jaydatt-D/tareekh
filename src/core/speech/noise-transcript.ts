// What speech-to-text makes of a room with no one talking to it: nothing, a
// stray "uh", or a phrase it invents from noise ("thank you", "please
// subscribe", "[music]"). When the mic opened by itself, such a transcript is
// not the person speaking, and the turn is dropped silently: no "say that
// again", no language switch, nothing counted against them.
//
// Only whole transcripts count: "thank you, when is my date?" is a question.
// Short real answers ("haan", "ok", "no", a digit) are never noise.

/** Sounds that carry no words. */
const FILLERS = new Set([
  "um", "umm", "uh", "uhh", "uhm", "hmm", "hm", "mm", "mmm", "ah", "aah", "eh", "er", "erm", "huh", "oh",
  "हम्म", "हम", "अं", "उं", "उह", "आ", "अ", "ए",
  "হুম", "আ", "উম",
  "ம்ம்", "ஆ",
  "హ్మ్", "ఆ",
  "ಹ್ಮ್", "ಆ",
  "ഹ്മ്", "ആ",
  "હમ્મ", "આ",
  "ਹੰਮ", "ਆ",
]);

/** Phrases speech-to-text is known to invent from silence and crowd noise. */
const MADE_UP: RegExp[] = [
  /^(thank you|thanks)( (so much|very much|for watching|for listening))?$/,
  /^you$/,
  /^bye( bye)?$/,
  /^(please )?(like (and|&) )?subscribe( to (my|the|our) channel)?$/,
  /^(thanks for watching|see you (next time|in the next video))$/,
  /subtitles? (by|from)|amara\.org|www\.|\.com$/,
  /^\[?\(?(music|applause|laughter|noise|silence|inaudible|blank_audio|background noise)\)?\]?$/,
  /^♪+$/,
  // Hindi and Marathi
  /^(धन्यवाद|शुक्रिया|थैंक यू)$/,
  /सब्सक्राइब|चैनल को|लाइक (और|करें)/,
  /^\[?(संगीत|म्यूज़िक|तालियाँ)\]?$/,
  // Bengali, Tamil, Telugu, Kannada, Malayalam, Gujarati, Punjabi
  /^(ধন্যবাদ|নমস্কার)$/,
  /^(நன்றி|நன்றிகள்)$/,
  /^(ధన్యవాదాలు|ధన్యవాదం)$/,
  /^(ಧನ್ಯವಾದಗಳು|ಧನ್ಯವಾದ)$/,
  /^(നന്ദി)$/,
  /^(આભાર|ધન્યવાદ)$/,
  /^(ਧੰਨਵਾਦ|ਸ਼ੁਕਰੀਆ)$/,
  /সাবস্ক্রাইব|சப்ஸ்கிரைப்|సబ్‌స్క్రైబ్|ಸಬ್‌ಸ್ಕ್ರೈಬ್|സബ്സ്ക്രൈബ്|સબ્સ્ક્રાઇબ|ਸਬਸਕ੍ਰਾਈਬ/,
];

/** Below this, a recognizer's own score says it was guessing. */
export const LOW_CONFIDENCE = 0.35;

/** The words of a transcript, without punctuation, lower-cased. */
function plain(text: string): string {
  return text
    .normalize("NFC")
    .toLowerCase()
    .replace(/[\u200b-\u200d\ufeff]/g, "")
    .replace(/[.,!?;:"'“”‘’…।॥()\-–—]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export type NoiseReason = "empty" | "filler" | "made_up" | "low_confidence";

/**
 * Why a transcript is not a person speaking, or null when it is. `confidence`
 * is the recognizer's own score (0–1) when it gives one.
 */
export function noiseTranscript(text: string, confidence?: number): NoiseReason | null {
  const p = plain(text);
  if (p.replace(/[^\p{L}\p{N}\p{M}]/gu, "").length < 2 && !/\p{N}/u.test(p)) return "empty";
  const words = p.split(" ");
  if (words.every((w) => FILLERS.has(w))) return "filler";
  const bracketed = text.trim();
  if (MADE_UP.some((re) => re.test(p) || re.test(bracketed.toLowerCase()))) return "made_up";
  if (confidence !== undefined && confidence < LOW_CONFIDENCE) return "low_confidence";
  return null;
}
