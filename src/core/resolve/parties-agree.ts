// Whether the people a person names (on their paper, or typed) are the people
// on a court record. Used before a CNR's court record is taken as theirs: one
// wrong digit in a CNR is someone else's real case.

import type { CaseRecord } from "@/core/domain/types";

/** Words in party names that don't tell one case from another. */
const COMMON = new Set([
  "and", "others", "other", "anr", "ors", "the", "of", "state", "vs", "versus", "through", "thr",
  "ltd", "limited", "pvt", "private", "company", "bank", "shri", "smt", "sri", "kumari", "mr", "mrs", "miss",
  "dr", "ms", "late", "son", "wife", "daughter", "india", "union", "government", "govt", "branch", "manager",
]);

function words(name: string): string[] {
  return name
    .toLowerCase()
    .normalize("NFC")
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !COMMON.has(w));
}

const latin = (w: string) => /^[a-z0-9]+$/.test(w);

/**
 * true: a name they gave shares a word with a party on the record.
 * false: they can be compared (both have names in the same script) and none agree.
 * undefined: nothing to compare (no names given, or the names are in another
 * script than the record's), so it can't be told either way.
 */
export function partiesAgree(given: { petitioner?: string | null; respondent?: string | null }, record: CaseRecord): boolean | undefined {
  const mine = [given.petitioner, given.respondent].filter((n): n is string => Boolean(n?.trim())).flatMap(words);
  if (!mine.length) return undefined;
  const theirs = new Set(
    [...record.petitioners, ...record.respondents].flatMap((p) => [p.name, ...Object.values(p.local ?? {})]).filter((n): n is string => typeof n === "string").flatMap(words),
  );
  if (mine.some((w) => theirs.has(w))) return true;
  // Only words of a script the record also has can disagree.
  const comparable = mine.filter((w) => (latin(w) ? [...theirs].some(latin) : [...theirs].some((t) => !latin(t))));
  return comparable.length ? false : undefined;
}
