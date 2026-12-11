// Spoken commands that work the same on every channel: "Tamil mein bolo",
// "speak in English", "मराठीत बोला", "शुरू से" (start over). Said aloud on a
// call or in a voice note, or typed. Deliberately strict: "my case is in the
// Tamil Nadu court" must not switch the language.

import type { Lang } from "@/core/domain/types";

/** How people name each language: English, Hindi and the language's own script. */
const NAMES: Record<Lang, string[]> = {
  hi: ["hindi", "हिंदी", "हिन्दी"],
  en: ["english", "angrezi", "angreji", "inglish", "अंग्रेज़ी", "अंग्रेजी", "इंग्लिश"],
  bn: ["bangla", "bengali", "बंगाली", "बांग्ला", "বাংলা"],
  ta: ["tamil", "तमिल", "தமிழ்", "தமிழில்", "தமிழ"],
  mr: ["marathi", "मराठी", "मराठीत"],
  te: ["telugu", "तेलुगु", "तेलगु", "తెలుగు", "తెలుగులో"],
  gu: ["gujarati", "गुजराती", "ગુજરાતી", "ગુજરાતીમાં"],
  kn: ["kannada", "कन्नड़", "कन्नड", "ಕನ್ನಡ", "ಕನ್ನಡದಲ್ಲಿ"],
  ml: ["malayalam", "मलयालम", "മലയാളം", "മലയാളത്തിൽ"],
  pa: ["punjabi", "panjabi", "पंजाबी", "ਪੰਜਾਬੀ", "ਪੰਜਾਬੀ ਵਿੱਚ"],
};

/** Words that make it a request about the language, not a mention of it. */
const ASK =
  /\b(speak|talk|reply|answer|explain|switch|change|use|say|tell|language|please|bolo|boliye|bol|bolna|baat|karo|kariye|samjhao|samjhaiye|bhasha|mein|me|main)\b|बोल|बात|भाषा|समझा|में|बदल|ভাষা|বল|மொழி|பேசு|பேசுங்க|சொல்லு|भाषेत|बोला|భాష|మాట్లాడ|చెప్ప|ભાષા|બોલ|ಭಾಷೆ|ಮಾತನಾಡ|ಹೇಳ|ഭാഷ|സംസാരി|പറയ|ਭਾਸ਼ਾ|ਬੋਲ|ਗੱਲ/iu;

/** "I don't understand English" is not a request for English. */
const NOT = /\b(nahi|nahin|nai|not|don'?t|dont|no)\b|नहीं|नही|নাই|না\s|இல்லை|కాదు|రాదు|નથી|ಇಲ್ಲ|ഇല്ല|ਨਹੀਂ/iu;

/** Words that are about a place or a court, not the language ("Tamil Nadu", "Bangla Sahib"). */
const PLACE = /\bnadu\b|नाडु|நாடு|\bsahib\b|\bcourt\b|कोर्ट|न्यायालय|\bdistrict\b|ज़िला|जिला/iu;

const words = (text: string) => text.trim().split(/\s+/).filter(Boolean);

/** Does the text name this language ("Tamil", "தமிழ்", "angrezi")? */
export function namesLanguage(text: string, lang: Lang): boolean {
  const t = text.toLowerCase();
  return NAMES[lang].some((name) => t.includes(name));
}

/** The language someone asked to switch to, if this is such a request. */
export function languageCommand(text: string): Lang | null {
  const t = text.toLowerCase().replace(/[.,!?।]+/g, " ").trim();
  const n = words(t).length;
  if (n === 0 || n > 8 || PLACE.test(t) || NOT.test(t)) return null;
  const found = (Object.keys(NAMES) as Lang[]).filter((lang) => NAMES[lang].some((name) => t.includes(name)));
  if (found.length !== 1) return null;
  // "Tamil" or "English please" on its own, or a clear request around it.
  return n <= 2 || ASK.test(t) ? found[0] : null;
}

const START_OVER = /^(start\s+(again|over)|new\s+case|another\s+case|naya\s+case|dusra\s+case|shuru\s+se|नया\s+केस|दूसरा\s+केस|शुरू\s+से|फिर\s+से\s+शुरू|नवीन\s+केस|নতুন\s+মামলা|புதிய\s+வழக்கு|కొత్త\s+కేసు|નવો\s+કેસ|ಹೊಸ\s+ಪ್ರಕರಣ|പുതിയ\s+കേസ്|ਨਵਾਂ\s+ਕੇਸ)(?=\s|$)/iu;

/** A word for a reminder, in the ten languages. */
const REMINDER = /^(remind\S*|reminders?|yaad|yad|याद|रिमाइंडर|आठवण|রিমাইন্ডার|நினைவூட்ட\S*|గుర్తు|రిమైండర్|યાદ|ರಿಮೈಂಡರ್|ನೆನಪಿಸ\S*|ഓർമ്മിപ്പി\S*|റിമൈൻഡർ|ਯਾਦ|ਰਿਮਾਈਂਡਰ)$/iu;
/** A word asking to stop. Not "na": "bhej do na" means please send. */
const STOP = /^(stop|band|bandh|mat|cancel|off|unsubscribe|nako|बंद|मत|नको|থামাও|বন্ধ|நிறுத்து\S*|வேண்டாம்|ఆపు|వద్దు|બંધ|ನಿಲ್ಲಿಸಿ|ಬೇಡ|നിർത്ത\S*|വേണ്ട|ਬੰਦ|ਮਤ)$/iu;

/**
 * "Reminder band karo" / "याद मत दिलाना": no more reminders. The stop word
 * must be within two words of the reminder word, so "yaad rakhna, date mat
 * bhoolna" is not a stop.
 */
export function stopRemindersCommand(text: string): boolean {
  const flat = text.toLowerCase().replace(/[.,!?।]+/g, " ").trim();
  const t = words(flat);
  if (t.length > 10) return false;
  // "yaad dilana mat bhoolna" (don't forget to remind): the opposite of a stop.
  if (FORGET.test(flat)) return false;
  const at = (re: RegExp) => t.flatMap((w, i) => (re.test(w) ? [i] : []));
  const stops = at(STOP);
  // "Reminder band mat karo", "please don't stop the reminders": a stop
  // word with a "don't" is a request to keep them. ("Yaad mat dilana" has
  // only the "don't", and is a stop.)
  if (stops.some((i) => !DONT.test(t[i])) && (t.some((w) => DONT.test(w)) || /\b(don'?t|do\s+not|never)\b/.test(flat))) return false;
  return at(REMINDER).some((r) => stops.some((s) => Math.abs(s - r) <= 2));
}

/** "Don't", as a word on its own. */
const DONT = /^(mat|मत|ਮਤ|नका|नको)$/iu;
/** Forgetting, in the ten languages: "mat bhoolna" asks to be reminded. */
const FORGET = /(bh(oo|u)l|भूल|भुल|विसर|ভুল|மறக்க|మర్చిపో|ભૂલ|ಮರೆಯ|മറക്ക|ਭੁੱਲ|forget)/iu;

/** "Start again" / "नया केस": forget the case in hand and begin a new one. */
export function startOverCommand(text: string): boolean {
  const t = text.toLowerCase().replace(/[.,!?।]+/g, " ").trim();
  return words(t).length <= 5 && START_OVER.test(t);
}
