// Court-data adapters.
//
//   ecourtsindia – eCourtsIndia's partner API (ecourtsindia.ts): case by CNR,
//                  party-name search and order text, when its key is set.
//   ecourts-http – a partner service that answers GET {ECOURTS_API_URL}/cases/{CNR}
//                  with an eCourts-shaped JSON record (the path to an official
//                  data partnership with eCourts / NJDG).
//   firecrawl    – Firecrawl's eCourts provider: the public case-status record
//                  for a CNR (no CAPTCHA involved). https://docs.firecrawl.dev
//   sample       – thirteen fictional cases, always available, clearly labelled.
//
// Tareekh never scrapes CAPTCHA-protected eCourts searches.

import { firecrawlFetch } from "@/adapters/firecrawl-keys";
import { config } from "@/platform/config";
import type { CaseRecord } from "@/core/domain/types";
import type { CourtDataProvider } from "@/ports";
import { fromEcourts } from "@/adapters/courts/normalize";
import { sampleCases } from "@/adapters/courts/sample-data";
import { ecourtsIndia } from "@/adapters/courts/ecourtsindia";

export const ecourtsHttp: CourtDataProvider = {
  id: "ecourts-http",
  async fetchByCnr(cnr): Promise<CaseRecord | null> {
    const base = config.courts.ecourtsApiUrl;
    if (!base) return null;
    const res = await fetch(`${base}/cases/${encodeURIComponent(cnr)}`, {
      headers: config.courts.ecourtsApiKey ? { Authorization: `Bearer ${config.courts.ecourtsApiKey}` } : {},
      signal: AbortSignal.timeout(10_000),
    });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`ecourts-http HTTP ${res.status}`);
    const json = (await res.json()) as Record<string, unknown>;
    const raw = (json.case ?? json.data ?? json) as Record<string, unknown>;
    return fromEcourts(raw, { kind: "live", provider: "ecourts-http" }) ?? null;
  },
};

/** Find the first object that looks like a case record inside any response shape. */
function findRecord(value: unknown, depth = 0): Record<string, unknown> | undefined {
  if (!value || typeof value !== "object" || depth > 5) return undefined;
  if (!Array.isArray(value) && typeof (value as Record<string, unknown>).cnr === "string" && "history" in (value as object)) {
    return value as Record<string, unknown>;
  }
  for (const v of Array.isArray(value) ? value : Object.values(value)) {
    const found = findRecord(v, depth + 1);
    if (found) return found;
  }
  return undefined;
}

function notFound(value: unknown): boolean {
  return /not_found/i.test(JSON.stringify(value ?? "").slice(0, 2000));
}

export const firecrawlEcourts: CourtDataProvider = {
  id: "firecrawl",
  async fetchByCnr(cnr): Promise<CaseRecord | null> {
    if (!config.courts.firecrawlApiKey) return null;
    // One deadline for the lookup, however many keys it takes.
    const signal = AbortSignal.timeout(25_000);
    const res = await firecrawlFetch("https://api.firecrawl.dev/v2/scrape", (key) => ({
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "x-request-id": crypto.randomUUID() },
      body: JSON.stringify({
        alexandria: { provider: "services-ecourts-gov-in", capability: "court-cases/get_case_by_cnr", options: { cnr } },
      }),
      signal,
    }));
    const json = (await res.json().catch(() => null)) as unknown;
    if (!res.ok) {
      if (notFound(json)) return null;
      throw new Error(`firecrawl HTTP ${res.status}`);
    }
    const raw = findRecord(json);
    if (!raw) {
      if (notFound(json)) return null;
      throw new Error("firecrawl: no case record in response");
    }
    return fromEcourts(raw, { kind: "live", provider: "firecrawl" }) ?? null;
  },
};

export const sampleCourt: CourtDataProvider = {
  id: "sample",
  async fetchByCnr(cnr): Promise<CaseRecord | null> {
    return sampleCases().find((c) => c.cnr === cnr) ?? null;
  },
};

/** In the order asked: the richest live source first, the built-in cases last. */
export const COURT_PROVIDERS: CourtDataProvider[] = [ecourtsIndia, ecourtsHttp, firecrawlEcourts, sampleCourt];
