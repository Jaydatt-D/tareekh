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
 * A name word as it sounds, so spellings of one name meet: "Prashad" and
 * "Prasad", "Choudhary" and "Chaudhary", "Kumaar" and "Kumar". Latin keeps
 * its first letter and its consonants (h, w and y only colour a sound);
 * Indian scripts drop their vowel signs, nukta and virama, so a misread
 * matra or a half letter is not another name.
 */
function sound(w: string): string {
  if (!latin(w)) return w.normalize("NFD").replace(/\p{M}/gu, "");
  const s = w.replace(/ph/g, "f").replace(/w/g, "v").replace(/z/g, "j").replace(/q/g, "k").replace(/x/g, "ks").replace(/ck/g, "k");
  return (s[0] + s.slice(1).replace(/[aeiouhy]/g, "")).replace(/(.)\1+/g, "$1");
}

/**
 * The words of a name to compare, as sounds: each word, and each two
 * neighbouring words written as one ("Ram Prasad" is also "Ramprasad"). Too
 * short a sound ("Mohan" is "mn") says too little: only words of four
 * letters or more with three sounds or more are compared by sound; the rest
 * must match as written.
 */
function keys(name: string): string[] {
  const ws = words(name);
  const raw = name.toLowerCase().normalize("NFC").replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean);
  const joined = raw.slice(1).map((w, i) => raw[i] + w).filter((w) => w.length >= 6);
  const sounds = [...ws.filter((w) => w.length >= 4), ...joined].map(sound).filter((k) => k.length >= 3);
  return [...ws, ...joined, ...sounds.map((k) => `~${k}`)];
}

/**
 * true: every name they gave (petitioner and respondent) shares a word with a
 * party on the record, as written or as it sounds ("Prashad" for "Prasad",
 * "Ramprasad" for "Ram Prasad").
 * false: a name they gave can be compared (same script as the record) and
 * shares no word with anyone on it. One shared word on one side is not
 * enough when the other side is a stranger: "Ramesh Kumar Sharma vs Vijay
 * Singh Verma" is not "IDFC First Bank vs Gaurav Kumar" because both have a
 * Kumar.
 * undefined: nothing to compare (no names given, or the names are in another
 * script than the record's), so it can't be told either way.
 */
export function partiesAgree(given: { petitioner?: string | null; respondent?: string | null }, record: CaseRecord): boolean | undefined {
  const givenNames = [given.petitioner, given.respondent].filter((n): n is string => Boolean(n?.trim()));
  if (!givenNames.flatMap(words).length) return undefined;
  const names = [...record.petitioners, ...record.respondents].flatMap((p) => [p.name, ...Object.values(p.local ?? {})]).filter((n): n is string => typeof n === "string");
  const theirs = new Set(names.flatMap(words));
  // The same word, or the same name spelt another way or joined up differently.
  const theirKeys = new Set(names.flatMap(keys));
  // Each side on its own: agrees, disagrees, or can't be told (another script, or only common words).
  const sides = givenNames.map((name): boolean | undefined => {
    if (keys(name).some((k) => theirKeys.has(k))) return true;
    // Only words of a script the record also has can disagree.
    const comparable = words(name).filter((w) => (latin(w) ? [...theirs].some(latin) : [...theirs].some((t) => !latin(t))));
    return comparable.length ? false : undefined;
  });
  if (sides.includes(false)) return false;
  return sides.includes(true) ? true : undefined;
}
