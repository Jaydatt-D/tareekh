// Dates and numbers the way they are spoken, in each language, in India time.

import type { Lang } from "@/core/domain/types";
import { LANGS } from "@/core/i18n/languages";
import { phrases } from "@/core/i18n/phrases";

const IST = "Asia/Kolkata";

/** Today's date in India as yyyy-mm-dd. */
export function todayIst(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: IST, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

function at(iso: string): Date {
  return new Date(`${iso}T00:00:00+05:30`);
}

/** Whole days from `from` to `to` (both yyyy-mm-dd). */
export function daysBetween(from: string, to: string): number {
  return Math.round((at(to).getTime() - at(from).getTime()) / 86_400_000);
}

export function addDays(iso: string, days: number): string {
  return todayIst(new Date(at(iso).getTime() + days * 86_400_000 + 12 * 3_600_000));
}

/** "30 नवंबर" / "30 November". */
/**
 * "30 नवंबर", or "3 January 2024" for a date outside the current year: "settled
 * on 3 January" would sound like this January.
 */
export function shortDate(iso: string, lang: Lang, now: Date = new Date()): string {
  if (/^\d{4}/.test(iso) && iso.slice(0, 4) !== todayIst(now).slice(0, 4)) return longDate(iso, lang);
  try {
    return new Intl.DateTimeFormat(LANGS[lang].bcp47, { day: "numeric", month: "long", timeZone: IST }).format(at(iso));
  } catch {
    return iso;
  }
}

/** "30 नवंबर 2026". */
export function longDate(iso: string, lang: Lang): string {
  try {
    return new Intl.DateTimeFormat(LANGS[lang].bcp47, { day: "numeric", month: "long", year: "numeric", timeZone: IST }).format(at(iso));
  } catch {
    return iso;
  }
}

/** "सोमवार" / "Monday". */
export function weekday(iso: string, lang: Lang): string {
  try {
    return new Intl.DateTimeFormat(LANGS[lang].bcp47, { weekday: "long", timeZone: IST }).format(at(iso));
  } catch {
    return "";
  }
}

/** "परसों" / "in 5 days" / "3 days ago". */
export function relativeDay(iso: string, lang: Lang, now: Date = new Date()): string {
  const d = daysBetween(todayIst(now), iso);
  const r = phrases(lang).rel;
  if (d === 0) return r.today;
  if (d === 1) return r.tomorrow;
  if (d === 2) return r.dayAfter;
  return d > 0 ? r.inDays(d) : r.daysAgo(-d);
}

/** The full spoken form used for the next hearing: "30 नवंबर, सोमवार (परसों)". */
export function spokenNextDate(iso: string, lang: Lang, now: Date = new Date()): string {
  const day = weekday(iso, lang);
  const rel = relativeDay(iso, lang, now);
  return `${shortDate(iso, lang)}${day ? `, ${day}` : ""} (${rel})`;
}

/** Timestamp shown on answer cards: "28 Nov, 6:40 pm". */
export function checkedAt(isoTs: string, lang: Lang): string {
  try {
    return new Intl.DateTimeFormat(LANGS[lang].bcp47, {
      day: "numeric",
      month: "short",
      hour: "numeric",
      minute: "2-digit",
      timeZone: IST,
    }).format(new Date(isoTs));
  } catch {
    return isoTs;
  }
}
