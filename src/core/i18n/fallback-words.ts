// The small note under a reply when a backup answered (a later rung in the
// provider ladder): proof that a fallback happened, without getting in the
// way. Service names stay as they are; the two that aren't names are said in
// the person's language.

import type { Lang } from "@/core/domain/types";

export type FallbackWords = { used: string; savedCopy: string; rules: string; meaning: string; notAnswered: (names: string) => string };

export const FALLBACK_WORDS: Record<Lang, FallbackWords> = {
  hi: { used: "बैकअप से जवाब", savedCopy: "सहेजी हुई कॉपी", rules: "तारीख़ के अपने नियम", meaning: "अर्थ से मिलान", notAnswered: (n) => `${n} ने जवाब नहीं दिया` },
  en: { used: "Answered by a backup", savedCopy: "saved copy", rules: "Tareekh's own rules", meaning: "meaning match", notAnswered: (n) => `${n} didn't answer` },
  bn: { used: "ব্যাকআপ থেকে উত্তর", savedCopy: "সংরক্ষিত কপি", rules: "তারিখের নিজস্ব নিয়ম", meaning: "অর্থ মিলিয়ে", notAnswered: (n) => `${n} উত্তর দেয়নি` },
  ta: { used: "மாற்று வழியில் பதில்", savedCopy: "சேமித்த நகல்", rules: "தாரீக்கின் சொந்த விதிகள்", meaning: "பொருள் பொருத்தம்", notAnswered: (n) => `${n} பதில் தரவில்லை` },
  mr: { used: "बॅकअपकडून उत्तर", savedCopy: "जतन केलेली प्रत", rules: "तारीखचे स्वतःचे नियम", meaning: "अर्थानुसार जुळवणी", notAnswered: (n) => `${n} ने उत्तर दिले नाही` },
  te: { used: "బ్యాకప్ నుండి సమాధానం", savedCopy: "భద్రపరచిన ప్రతి", rules: "తారీఖ్ సొంత నియమాలు", meaning: "అర్థం సరిపోల్చడం", notAnswered: (n) => `${n} సమాధానం ఇవ్వలేదు` },
  gu: { used: "બેકઅપમાંથી જવાબ", savedCopy: "સાચવેલી નકલ", rules: "તારીખના પોતાના નિયમો", meaning: "અર્થ મુજબ મેળ", notAnswered: (n) => `${n} એ જવાબ ન આપ્યો` },
  kn: { used: "ಬ್ಯಾಕಪ್‌ನಿಂದ ಉತ್ತರ", savedCopy: "ಉಳಿಸಿದ ಪ್ರತಿ", rules: "ತಾರೀಖ್‌ನ ಸ್ವಂತ ನಿಯಮಗಳು", meaning: "ಅರ್ಥ ಹೊಂದಾಣಿಕೆ", notAnswered: (n) => `${n} ಉತ್ತರಿಸಲಿಲ್ಲ` },
  ml: { used: "ബാക്കപ്പിൽ നിന്ന് മറുപടി", savedCopy: "സൂക്ഷിച്ച പകർപ്പ്", rules: "താരീഖിന്റെ സ്വന്തം നിയമങ്ങൾ", meaning: "അർഥം ഒത്തുനോക്കൽ", notAnswered: (n) => `${n} മറുപടി നൽകിയില്ല` },
  pa: { used: "ਬੈਕਅੱਪ ਤੋਂ ਜਵਾਬ", savedCopy: "ਸੰਭਾਲੀ ਕਾਪੀ", rules: "ਤਾਰੀਖ਼ ਦੇ ਆਪਣੇ ਨਿਯਮ", meaning: "ਅਰਥ ਮਿਲਾਨ", notAnswered: (n) => `${n} ਨੇ ਜਵਾਬ ਨਹੀਂ ਦਿੱਤਾ` },
};

/** Service names as people know them. */
const NAMES: Record<string, string> = {
  cloudflare: "Workers AI",
  groq: "Groq",
  gemini: "Gemini",
  openrouter: "OpenRouter",
  anthropic: "Claude",
  wispr: "Wispr Flow",
  sarvam: "Sarvam",
  bhashini: "Bhashini",
  elevenlabs: "ElevenLabs",
  "ecourts-http": "eCourts",
  firecrawl: "eCourts (Firecrawl)",
};

/** The capabilities worth a note: what was heard, understood and looked up. */
const SHOWN = new Set(["stt", "llm", "courts"]);

export type FallbackNote = { text: string; detail: string };

/**
 * One short line for the backups used on a turn, or null when none were.
 * "Answered by a backup: Groq", with "Workers AI didn't answer" as detail.
 */
export function fallbackNote(fallbacks: { capability: string; provider: string | null; passed: string[] }[] | undefined, lang: Lang): FallbackNote | null {
  const w = FALLBACK_WORDS[lang];
  const name = (id: string | null, cap: string) => (id === null ? (cap === "llm" ? w.rules : null) : id === "cache" ? w.savedCopy : id === "meaning" ? w.meaning : (NAMES[id] ?? id));
  const used: string[] = [];
  const passed: string[] = [];
  for (const f of fallbacks ?? []) {
    if (!SHOWN.has(f.capability)) continue;
    const n = name(f.provider, f.capability);
    if (!n) continue;
    if (!used.includes(n)) used.push(n);
    for (const p of f.passed) {
      const pn = NAMES[p] ?? p;
      if (!passed.includes(pn) && !used.includes(pn)) passed.push(pn);
    }
  }
  if (!used.length) return null;
  return { text: `${w.used}: ${used.join(", ")}`, detail: passed.length ? w.notAnswered(passed.join(", ")) : "" };
}
