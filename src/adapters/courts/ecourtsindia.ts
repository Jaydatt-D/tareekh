// eCourtsIndia partner API (https://webapi.ecourtsindia.com, Bearer eci_live_…).
//
//   GET /api/partner/case/{cnr}                  the full case record; order text
//                                                is embedded in files.files[].markdownContent
//   GET /api/partner/search?Litigants=…          party-name search (both sides)
//   GET /api/partner/case/{cnr}/order-md/{file}  one order's text, OCR-cleaned
//
// Every answer comes in an envelope: { data, meta }. The shapes below follow
// the public OpenAPI spec (paths, auth) and two open-source clients written
// against the live API (field names); the spec itself publishes no response
// schema, so every field is read defensively and a missing one is left out,
// never guessed.

import { config } from "@/platform/config";
import { keyRing } from "@/adapters/key-ring";
import type { CaseRecord, CaseSourceKind, NameHit, Order } from "@/core/domain/types";
import type { CourtDataProvider } from "@/ports";
import { decodeCnr } from "@/core/cnr/cnr";
import { classifyPurpose } from "@/core/lexicon/stages";
import { familyFor, parseCourtDate } from "@/adapters/courts/normalize";

type Raw = Record<string, unknown>;

/** Order text kept with a record: enough for an explanation, not a whole judgment. */
export const ORDER_TEXT_LIMIT = 4000;

const str = (v: unknown) => (typeof v === "string" && v.trim() && v.trim() !== "-" ? v.trim() : typeof v === "number" ? String(v) : undefined);
const arr = (v: unknown): Raw[] => (Array.isArray(v) ? (v.filter((x) => x && typeof x === "object") as Raw[]) : []);
const names = (v: unknown): string[] =>
  (Array.isArray(v) ? v : typeof v === "string" ? [v] : [])
    .map((n) => (typeof n === "string" ? n : str((n as Raw | null)?.name) ?? ""))
    // "1) Ram Prasad" / "2. Shyam Lal" → the name alone.
    .map((n) => n.replace(/^\s*\d+\s*[).:-]\s*/, "").trim())
    .filter(Boolean);

/** "https://…/order-3.pdf" | "order-3.pdf" | "order-3.md" → "order-3". */
export function fileStem(v: unknown): string | undefined {
  const s = str(v);
  if (!s) return undefined;
  return s.split(/[\\/]/).pop()!.replace(/\.(pdf|md|markdown|txt)$/i, "") || undefined;
}

/** The bare file name the order endpoints want ("order-3.pdf"). */
export function orderFile(v: unknown): string | undefined {
  const s = str(v);
  return s ? s.split(/[\\/]/).pop() || undefined : undefined;
}

export function clipOrderText(text: string | undefined): string | undefined {
  if (!text) return undefined;
  const t = text.replace(/\r/g, "").replace(/\n{3,}/g, "\n\n").trim();
  if (!t) return undefined;
  return t.length > ORDER_TEXT_LIMIT ? `${t.slice(0, ORDER_TEXT_LIMIT).replace(/\s+\S*$/, "")} …` : t;
}

/** The case detail payload ({ courtCaseData, entityInfo, files }) → Tareekh's CaseRecord. */
export function fromEcourtsIndia(payload: unknown, source: { kind: CaseSourceKind; provider: string } = { kind: "live", provider: "ecourtsindia" }): CaseRecord | undefined {
  const d = (payload && typeof payload === "object" ? payload : {}) as Raw;
  const c = (d.courtCaseData && typeof d.courtCaseData === "object" ? d.courtCaseData : d) as Raw;
  const entity = (d.entityInfo && typeof d.entityInfo === "object" ? d.entityInfo : {}) as Raw;
  const cnr = (str(c.cnr) ?? str(entity.cnr))?.toUpperCase();
  if (!cnr) return undefined;
  const decoded = decodeCnr(cnr);

  const typeRaw = str(c.caseType) ?? str(c.caseTypeRaw) ?? "Case";
  const family = familyFor([typeRaw, str(c.caseTypeSub), str(c.actsAndSections)].filter(Boolean).join(" "));

  const hearings = arr(c.historyOfCaseHearings)
    .map((h) => {
      const date = parseCourtDate(h.businessOnDate) ?? parseCourtDate(h.hearingDate);
      const purpose = str(h.purposeOfListing) ?? str(h.purpose) ?? "";
      return date ? { date, purposeRaw: purpose, stage: classifyPurpose(purpose, family), judge: str(h.judge) } : undefined;
    })
    .filter((h): h is NonNullable<typeof h> => Boolean(h))
    .sort((a, b) => a.date.localeCompare(b.date));

  // Order text, by file: files.files[] carries the words of each order.
  const texts = new Map<string, string>();
  const filesBlock = d.files && typeof d.files === "object" ? (d.files as Raw) : {};
  for (const f of arr(filesBlock.files ?? d.files)) {
    const text = str(f.markdownContent);
    if (!text) continue;
    for (const k of [f.pdfFile, f.markdownFile, f.fileName, f.filename]) {
      const stem = fileStem(k);
      if (stem) texts.set(stem, text);
    }
  }
  const orders: Order[] = [
    ...arr(c.interimOrders).map((o) => ({ o, kind: "interim" as const })),
    ...arr(c.judgmentOrders).map((o) => ({ o, kind: "final" as const })),
  ]
    .map(({ o, kind }) => {
      const date = parseCourtDate(o.orderDate);
      if (!date) return undefined;
      const stem = fileStem(o.orderUrl);
      const file = orderFile(o.orderUrl);
      const order: Order = { date, kind, ...(file ? { file } : {}) };
      const text = clipOrderText((stem ? texts.get(stem) : undefined) ?? str(o.description));
      if (text) order.text = text;
      return order;
    })
    .filter((o): o is Order => Boolean(o))
    .sort((a, b) => a.date.localeCompare(b.date));

  const status = (str(c.caseStatus) ?? "").toUpperCase();
  const decisionDate = parseCourtDate(c.decisionDate);
  const disposed = /DISPOS|DECIDED|CLOSED/.test(status) || (Boolean(decisionDate) && !/PENDING/.test(status));
  const nextDate = parseCourtDate(entity.nextDateOfHearing) ?? parseCourtDate(c.nextHearingDate);
  const stageRaw = str(c.purpose) ?? hearings.at(-1)?.purposeRaw ?? "";
  const petitioners = names(c.petitioners);
  const respondents = names(c.respondents);
  const pAdv = names(c.petitionerAdvocates);
  const rAdv = names(c.respondentAdvocates);
  const judges = names(c.judges);
  const courtName = str(c.courtName) ?? decoded?.court?.name ?? "District Court";
  const courtNo = str(c.courtNo);

  return {
    cnr,
    caseType: { label: typeRaw.split(" - ").pop()!.trim(), family },
    caseNumber: str(c.registrationNumber) ?? str(c.caseNumber) ?? str(c.filingNumber),
    filedOn: parseCourtDate(c.filingDate) ?? parseCourtDate(c.registrationDate),
    court: {
      name: courtName,
      local: decoded?.court?.local,
      district: decoded?.court?.district ?? str(c.district) ?? courtName.split(",").pop()?.trim() ?? "",
      districtLocal: decoded?.court?.districtLocal,
      state: decoded?.state ?? str(c.state) ?? "",
      judge: judges.length ? judges.join(", ") : undefined,
      courtNumber: courtNo && courtNo !== "0" ? courtNo : undefined,
    },
    petitioners: petitioners.map((name, i) => ({ name, advocate: pAdv[i] ?? (i === 0 ? pAdv[0] : undefined) })),
    respondents: respondents.map((name, i) => ({ name, advocate: rAdv[i] ?? (i === 0 ? rAdv[0] : undefined) })),
    acts: str(c.actsAndSections) ? [{ act: str(c.actsAndSections)! }] : [],
    status: disposed ? { disposed: true, decisionDate, nature: str(c.caseStatusRaw) ?? str(c.natureOfDisposal) } : { disposed: false },
    nextHearing: !disposed && nextDate ? { date: nextDate, purposeRaw: stageRaw, stage: classifyPurpose(stageRaw, family) } : undefined,
    hearings,
    orders,
    source: { kind: source.kind, provider: source.provider, observedAt: new Date().toISOString() },
  };
}

/** One row of a party-name search, as much as a read-back needs. */
export type SearchHit = NameHit;

export function hitFrom(row: unknown): SearchHit | undefined {
  const r = (row && typeof row === "object" ? row : {}) as Raw;
  const cnr = str(r.cnr)?.toUpperCase();
  if (!cnr || !/^[A-Z]{4}\d{12}$/.test(cnr)) return undefined;
  const decoded = decodeCnr(cnr);
  const petitioner = names(r.petitioners)[0] ?? str(r.petitioner);
  const respondent = names(r.respondents)[0] ?? str(r.respondent);
  if (!petitioner || !respondent) return undefined;
  return {
    cnr,
    petitioner,
    respondent,
    court: str(r.courtName) ?? decoded?.court?.name ?? str(r.courtCode) ?? "",
    district: decoded?.court?.district ?? str(r.district),
    state: decoded?.state ?? str(r.state),
    nextDate: parseCourtDate(r.nextHearingDate),
    disposed: /DISPOS|DECIDED|CLOSED/i.test(str(r.caseStatus) ?? "") || Boolean(parseCourtDate(r.decisionDate)),
  };
}

export class EcourtsIndiaError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "EcourtsIndiaError";
  }
}

// Several keys, used one after another (see key-ring.ts): a key that is out of
// credit (402), refused (401/403) or over its rate limit (429) is skipped, and
// the same lookup goes to the next key.
const ecourtsIndiaRing = keyRing("ecourtsindia", () => config.courts.ecourtsIndiaKeys, (k) => k);

/** Tests: forget which keys were benched. */
export const resetEcourtsIndiaKeys = () => ecourtsIndiaRing.reset();

async function call(path: string, timeoutMs: number): Promise<unknown | null> {
  if (!config.courts.ecourtsIndiaKey) return null;
  // One deadline for the whole lookup, however many keys it tries.
  const signal = AbortSignal.timeout(timeoutMs);
  const res = await ecourtsIndiaRing.fetch((key) => ({
    url: `${config.courts.ecourtsIndiaUrl}${path}`,
    init: { headers: { Authorization: `Bearer ${key}`, Accept: "application/json" }, signal },
  }));
  if (res.status === 404) return null;
  if (!res.ok) throw new EcourtsIndiaError(`ecourtsindia HTTP ${res.status}`, res.status);
  const body = (await res.json().catch(() => null)) as Raw | null;
  if (!body) throw new EcourtsIndiaError("ecourtsindia: not JSON", res.status);
  if (body.error) throw new EcourtsIndiaError(`ecourtsindia: ${JSON.stringify(body.error).slice(0, 200)}`, res.status);
  return body.data ?? body;
}

export const ecourtsIndia: CourtDataProvider & {
  configured(): boolean;
  searchParties(names: string, opts?: { pageSize?: number }): Promise<SearchHit[]>;
  orderText(cnr: string, file: string): Promise<string | undefined>;
} = {
  id: "ecourtsindia",
  configured: () => Boolean(config.courts.ecourtsIndiaKey),
  async fetchByCnr(cnr) {
    const data = await call(`/api/partner/case/${encodeURIComponent(cnr)}`, 12_000);
    if (!data) return null;
    const record = fromEcourtsIndia(data);
    if (!record) throw new Error("ecourtsindia: no case record in response");
    return record;
  },
  /** Cases where these names are a party, either side. ₹0.60 a search. */
  async searchParties(names, opts = {}) {
    const q = new URLSearchParams({ Litigants: names, Page: "1", PageSize: String(opts.pageSize ?? 20) });
    const data = (await call(`/api/partner/search?${q}`, 10_000)) as Raw | null;
    if (!data) return [];
    const rows = Array.isArray(data.results) ? data.results : Array.isArray(data) ? data : [];
    const seen = new Set<string>();
    return rows.map(hitFrom).filter((h): h is SearchHit => Boolean(h) && !seen.has(h!.cnr) && Boolean(seen.add(h!.cnr)));
  },
  /** One order's words. ₹5.25 an order: asked for only when someone wants the order explained. */
  async orderText(cnr, file) {
    const data = (await call(`/api/partner/case/${encodeURIComponent(cnr)}/order-md/${encodeURIComponent(file)}`, 12_000)) as Raw | string | null;
    if (!data) return undefined;
    if (typeof data === "string") return clipOrderText(data);
    return clipOrderText(str(data.markdownContent) ?? str(data.markdown) ?? str(data.extractedText) ?? str(data.content) ?? str(data.text));
  },
};
