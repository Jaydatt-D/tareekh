// Which spoken clips are worth keeping. A fixed phrase (the greeting,
// "please say that again"…) is said word for word again and again, so its
// clip is kept and reused instead of paying for it each time. Anything else
// is a one-off reply with someone's case details: it is kept for
// CLEANUP_AFTER_MINUTES (default 15), long enough for the app to play it and
// Twilio or Telegram to fetch it, then deleted.

import type { Lang } from "@/core/domain/types";
import { phrases } from "@/core/i18n/phrases";
import { config } from "@/platform/config";

const cache = new Map<Lang, Set<string>>();

/** Every phrase that is plain text (not a template filled with case details). */
export function fixedPhrases(lang: Lang): Set<string> {
  let set = cache.get(lang);
  if (!set) {
    set = new Set(
      Object.values(phrases(lang))
        .filter((v): v is string => typeof v === "string")
        .map((v) => v.trim())
        .filter(Boolean),
    );
    cache.set(lang, set);
  }
  return set;
}

export function isFixedPhrase(text: string, lang: Lang): boolean {
  return fixedPhrases(lang).has(text.trim());
}

/** When a clip of this text should be deleted: never for a fixed phrase. */
export function clipExpiry(text: string, lang: Lang, now = new Date()): string | null {
  return isFixedPhrase(text, lang) ? null : new Date(now.getTime() + config.cleanup.afterMinutes * 60_000).toISOString();
}
