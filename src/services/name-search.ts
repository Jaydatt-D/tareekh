// Find a case by the names on it, in the court records, when the cases
// Tareekh already knows don't have it: "Rajni Kanta, Delhi". Only through
// eCourtsIndia's party search (its key must be set); without it, nothing
// changes. The best three are read back and the person picks one; picking
// looks the case up by its CNR and reads it back once more before it becomes
// theirs.

import { courtData } from "@/adapters";
import type { CaseRecord, Lang, NameHit, Slots } from "@/core/domain/types";
import { partiesFrom } from "@/core/nlu/parties";
import { matchCases } from "@/core/resolve/matcher";
import { toLatin } from "@/core/resolve/phonetic";

/** A search hit as a bare CaseRecord, so the spoken-name matcher can rank and pick it. */
export function recordFromHit(h: NameHit): CaseRecord {
  return {
    cnr: h.cnr,
    caseType: { label: "Case", family: "other" },
    court: { name: h.court, district: h.district ?? "", state: h.state ?? "" },
    petitioners: [{ name: h.petitioner }],
    respondents: [{ name: h.respondent }],
    status: { disposed: h.disposed },
    nextHearing: h.nextDate && !h.disposed ? { date: h.nextDate, purposeRaw: "", stage: "misc" } : undefined,
    hearings: [],
    orders: [],
    source: { kind: "cache", provider: "ecourtsindia-search", observedAt: new Date().toISOString() },
  };
}

/** At most this many cases are read back. */
export const NAME_HITS = 3;

/** Said before the list: the cases come from the court records, not from Tareekh. */
export const FOUND_IN_RECORDS: Record<Lang, string> = {
  hi: "कोर्ट के रिकॉर्ड में ये केस मिले:",
  en: "In the court records I found:",
  bn: "কোর্টের রেকর্ডে এই মামলাগুলো পেয়েছি:",
  ta: "நீதிமன்றப் பதிவுகளில் இந்த வழக்குகள் கிடைத்தன:",
  mr: "कोर्टाच्या नोंदीत हे खटले सापडले:",
  te: "కోర్టు రికార్డుల్లో ఈ కేసులు దొరికాయి:",
  gu: "કોર્ટના રેકોર્ડમાં આ કેસ મળ્યા:",
  kn: "ನ್ಯಾಯಾಲಯದ ದಾಖಲೆಗಳಲ್ಲಿ ಈ ಪ್ರಕರಣಗಳು ಸಿಕ್ಕವು:",
  ml: "കോടതി രേഖകളിൽ ഈ കേസുകൾ കണ്ടെത്തി:",
  pa: "ਅਦਾਲਤ ਦੇ ਰਿਕਾਰਡ ਵਿੱਚ ਇਹ ਕੇਸ ਮਿਲੇ:",
};

const clean = (s?: string) => toLatin(s ?? "").replace(/[^\p{L}\p{N} .'-]/gu, " ").replace(/\s+/g, " ").trim();

/**
 * The cases in the court records that best fit the names (and place) said.
 * [] when the search isn't set up, no name was said, or nothing fits: the
 * caller then says "not found", as before.
 */
export async function findByName(slots: Slots, said = ""): Promise<NameHit[]> {
  if (!courtData.nameSearchConfigured()) return [];
  // The names as understood; failing that, as said ("A versus B, Delhi").
  const parsed = slots.petitioner || slots.respondent ? null : partiesFrom(said);
  const petitioner = clean(slots.petitioner ?? parsed?.petitioner);
  const respondent = clean(slots.respondent ?? parsed?.respondent);
  const first = petitioner || respondent;
  // A name of a single short word ("Ram") would match thousands of cases.
  if (!first || first.replace(/\s/g, "").length < 4) return [];
  const hits = await courtData.searchByName(first);
  if (!hits.length) return [];
  // Rank with the same spoken-name matcher used everywhere: both names and the
  // place count; a hit must match at least one name.
  // The place counts when it was understood, or when it was said anywhere in the sentence.
  const place = clean([slots.district, slots.court, parsed?.court].filter(Boolean).join(" ")) || clean(said.split(/[,;।]/).slice(1).join(" "));
  const query = [petitioner, respondent && petitioner ? "versus" : "", respondent, place].filter(Boolean).join(" ");
  const byCnr = new Map(hits.map((h) => [h.cnr, h]));
  const ranked = matchCases(query, hits.map(recordFromHit))
    .filter((m) => m.fields.includes("petitioner") || m.fields.includes("respondent"))
    // Both sides said: both must match.
    .filter((m) => !(petitioner && respondent) || (m.fields.includes("petitioner") && m.fields.includes("respondent")))
    // A place said: prefer the cases there, but don't drop the rest when none is.
    .sort((a, b) => b.score - a.score);
  const there = place ? ranked.filter((m) => m.fields.includes("district") || m.fields.includes("court")) : [];
  return (there.length ? there : ranked).slice(0, NAME_HITS).map((m) => byCnr.get(m.record.cnr)!);
}
