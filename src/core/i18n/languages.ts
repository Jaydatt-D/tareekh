// Language metadata, detection from a transcript's script and words, and the
// fallback used when a language has no hand-written phrases yet.

import { LANG_CODES, PHRASE_LANGS, type Lang, type PhraseLang } from "@/core/domain/types";

export const LANGS: Record<Lang, { native: string; english: string; bcp47: string; script: string }> = {
  hi: { native: "हिन्दी", english: "Hindi", bcp47: "hi-IN", script: "Devanagari" },
  en: { native: "English", english: "English", bcp47: "en-IN", script: "Latin" },
  bn: { native: "বাংলা", english: "Bengali", bcp47: "bn-IN", script: "Bengali" },
  ta: { native: "தமிழ்", english: "Tamil", bcp47: "ta-IN", script: "Tamil" },
  mr: { native: "मराठी", english: "Marathi", bcp47: "mr-IN", script: "Devanagari" },
  te: { native: "తెలుగు", english: "Telugu", bcp47: "te-IN", script: "Telugu" },
  gu: { native: "ગુજરાતી", english: "Gujarati", bcp47: "gu-IN", script: "Gujarati" },
  kn: { native: "ಕನ್ನಡ", english: "Kannada", bcp47: "kn-IN", script: "Kannada" },
  ml: { native: "മലയാളം", english: "Malayalam", bcp47: "ml-IN", script: "Malayalam" },
  pa: { native: "ਪੰਜਾਬੀ", english: "Punjabi", bcp47: "pa-IN", script: "Gurmukhi" },
};

export function isLang(value: unknown): value is Lang {
  return typeof value === "string" && (LANG_CODES as readonly string[]).includes(value);
}

/**
 * Languages without hand-written phrases fall back to the closest one a
 * speaker is likely to understand when no LLM is available to translate.
 */
const FALLBACK: Record<Lang, PhraseLang> = {
  hi: "hi",
  en: "en",
  bn: "bn",
  ta: "ta",
  mr: "mr",
  te: "te",
  kn: "kn",
  ml: "ml",
  gu: "gu",
  pa: "pa",
};

export function phraseLang(lang: Lang): PhraseLang {
  return FALLBACK[lang] ?? "hi";
}

export function isPhraseLang(lang: Lang): lang is PhraseLang {
  return (PHRASE_LANGS as readonly string[]).includes(lang);
}

const SCRIPT_RANGES: [Lang, RegExp][] = [
  ["hi", /[ऀ-ॿ]/g],
  ["bn", /[ঀ-৿]/g],
  ["pa", /[਀-੿]/g],
  ["gu", /[઀-૿]/g],
  ["ta", /[஀-௿]/g],
  ["te", /[ఀ-౿]/g],
  ["kn", /[ಀ-೿]/g],
  ["ml", /[ഀ-ൿ]/g],
];

const MARATHI_HINTS = /(आहे|आहेत|माझी|माझा|माझे|नाही|मला|तुमच|कोर्टात|पुढची|केली|झाली|काय|सांगा|विरुद्ध)/;
const HINGLISH_HINTS =
  /\b(mera|meri|mere|hai|hain|ka|ki|ke|mein|main|nahi|nahin|kya|haan|kab|tareekh|tarikh|batao|bataiye|aur|ko|namaste|namaskar|ji|wala|wali|kaise|kuch|bhai|kar|karo|karna|chahiye|agli|pichli|matlab|zameen|jameen|mukadma|vakil|bolo|mujhe|mujhko|bhi|yaad|dilao|dilana|samjhao|aadesh|beta|bete|beti|mila|mili|gaya|gayi|hua|hui|aaj|peshi|gawahi|bahas|tal|aana|jana)\b/i;

/**
 * Guess the language of a transcript from its script. Latin-script text is
 * Hinglish (Hindi) when it carries common Hindi words, otherwise English.
 * Devanagari is Hindi unless it reads as Marathi.
 */
export function detectLang(text: string, current?: Lang): Lang | undefined {
  const t = text.trim();
  if (!t) return undefined;
  let best: Lang | undefined;
  let bestCount = 0;
  for (const [lang, re] of SCRIPT_RANGES) {
    const n = t.match(re)?.length ?? 0;
    if (n > bestCount) {
      best = lang;
      bestCount = n;
    }
  }
  if (best) {
    if (best === "hi") return current === "mr" || MARATHI_HINTS.test(t) ? "mr" : "hi";
    return best;
  }
  if (HINGLISH_HINTS.test(t)) return "hi";
  return /[a-z]/i.test(t) ? "en" : undefined;
}

/** True when a transcript is written in Latin letters (Hinglish or English). */
export function isLatin(text: string): boolean {
  return !/[ऀ-෿]/.test(text);
}
