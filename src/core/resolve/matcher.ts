// The Case Resolver: from whatever a person said (names, a district, a court,
// words like "zameen"), find exactly one case, or say what to ask next.
//
// Fields are scored separately so the follow-up question can target the one
// slot that differs between two close candidates ("Patna or Purnia?").

import type { CaseRecord, Lang } from "@/core/domain/types";
import { keyTokens, phraseScore } from "@/core/resolve/phonetic";

export type Field = "petitioner" | "respondent" | "district" | "court" | "alias";

export type MatchResult = { record: CaseRecord; score: number; fields: Field[] };

const THRESHOLD = 0.8;
const WEIGHT: Record<Field, number> = { petitioner: 1, respondent: 1, district: 0.7, court: 0.4, alias: 0.35 };

function variants(names: (string | undefined)[]): string[] {
  return [...new Set(names.filter((n): n is string => Boolean(n && n.trim() && n !== "State")))];
}

function fieldVariants(c: CaseRecord): Record<Field, string[]> {
  const local = (m?: Partial<Record<Lang, string>>) => (m ? Object.values(m) : []);
  return {
    petitioner: variants(c.petitioners.flatMap((p) => [p.name, ...local(p.local)])),
    respondent: variants(c.respondents.flatMap((p) => [p.name, ...local(p.local)])),
    district: variants([c.court.district, ...local(c.court.districtLocal)]),
    court: variants([...local(c.court.local)]),
    alias: variants(c.aliases ?? []),
  };
}

export function matchCases(query: string, candidates: CaseRecord[]): MatchResult[] {
  const spoken = keyTokens(query);
  if (!spoken.length) return [];
  const results: MatchResult[] = [];
  for (const c of candidates) {
    const f = fieldVariants(c);
    let score = 0;
    const fields: Field[] = [];
    for (const field of Object.keys(f) as Field[]) {
      const best = Math.max(0, ...f[field].map((v) => phraseScore(v, spoken)));
      if (best >= THRESHOLD) {
        fields.push(field);
        score += WEIGHT[field] * best;
      }
    }
    // A matching alias alone ("zameen") is not enough to pick a case.
    if (fields.length && !(fields.length === 1 && fields[0] === "alias")) results.push({ record: c, score, fields });
  }
  return results.sort((a, b) => b.score - a.score);
}

export type Resolution =
  | { kind: "match"; record: CaseRecord; confidence: number }
  | { kind: "ambiguous"; records: CaseRecord[]; differBy: "district" | "names" }
  | { kind: "none" };

export function resolve(results: MatchResult[]): Resolution {
  if (!results.length) return { kind: "none" };
  const [top, second] = results;
  const hasName = top.fields.includes("petitioner") || top.fields.includes("respondent");
  if (!hasName && top.score < 0.7) return { kind: "none" };
  if (second && top.score - second.score < 0.3) {
    const sameDistrict = top.record.court.district === second.record.court.district;
    return { kind: "ambiguous", records: [top.record, second.record], differBy: sameDistrict ? "names" : "district" };
  }
  const confidence = Math.min(1, top.score / 2.2);
  return { kind: "match", record: top.record, confidence };
}
