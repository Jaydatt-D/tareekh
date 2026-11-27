// Case lookup. eCourts has no open public API (its case status pages sit
// behind a captcha), so live lookups go through an optional adapter at
// ECOURTS_API_URL: any service that returns a case in the CaseRecord shape
// for GET {ECOURTS_API_URL}/cases/{CNR}. A partner feed from the eCourts
// project or NJDG would plug in here. Without it, or when it fails, the five
// stored sample cases are used.

import { config } from "./config";
import { sampleCases, type CaseRecord } from "./sampleCases";

export type Lookup = { record: CaseRecord; outdated: boolean } | null;

export function knownCases(): CaseRecord[] {
  return sampleCases();
}

export function findStored(cnr: string): CaseRecord | undefined {
  return knownCases().find((c) => c.cnr === cnr);
}

async function fetchLive(cnr: string): Promise<CaseRecord | null> {
  const base = config.ecourts.apiUrl;
  if (!base) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(`${base}/cases/${encodeURIComponent(cnr)}`, {
      headers: config.ecourts.apiKey ? { Authorization: `Bearer ${config.ecourts.apiKey}` } : {},
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const body = (await res.json()) as Partial<CaseRecord>;
    if (!body || body.cnr !== cnr || !body.court) return null;
    return {
      local: {},
      aliases: [],
      hearings: [],
      status: "pending",
      caseType: "",
      caseNumber: "",
      district: "",
      state: "",
      petitioner: "",
      respondent: "",
      filingDate: "",
      ...body,
      source: "live",
      fetchedAt: new Date().toISOString(),
    } as CaseRecord;
  } catch (err) {
    console.warn("[ecourts] live lookup failed:", (err as Error).message);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Look a case up by CNR: live first when an adapter is configured, then the
 * stored copy. `outdated` is true when live lookup was configured but failed
 * and we fell back to the stored copy.
 */
export async function lookupCase(cnr: string): Promise<Lookup> {
  const live = await fetchLive(cnr);
  if (live) return { record: live, outdated: false };
  const stored = findStored(cnr);
  if (!stored) return null;
  return { record: stored, outdated: Boolean(config.ecourts.apiUrl) };
}
