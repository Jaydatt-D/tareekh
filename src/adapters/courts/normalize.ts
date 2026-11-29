// Turn an eCourts-shaped case-status record (as returned by the eCourts CNR
// view, a partner API, or Firecrawl's eCourts provider) into Tareekh's
// CaseRecord. Dates arrive as the portal prints them ("03-01-2024",
// "02nd January 2024"); purposes arrive in court shorthand and are mapped
// through the Legal Lexicon.

import type { CaseFamily, CaseRecord, CaseSourceKind } from "@/core/domain/types";
import { decodeCnr } from "@/core/cnr/cnr";
import { classifyPurpose } from "@/core/lexicon/stages";

const MONTHS: Record<string, number> = {
  january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7, august: 8, september: 9, october: 10, november: 11, december: 12,
  jan: 1, feb: 2, mar: 3, apr: 4, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
};

const pad = (n: number) => String(n).padStart(2, "0");

/** "03-01-2024" | "03/01/2024" | "2024-01-03" | "02nd January 2024" → "2024-01-03". */
export function parseCourtDate(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const t = raw.trim();
  let m = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = t.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (m) return `${m[3]}-${pad(Number(m[2]))}-${pad(Number(m[1]))}`;
  m = t.match(/^(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]+),?\s+(\d{4})$/);
  if (m && MONTHS[m[2].toLowerCase()]) return `${m[3]}-${pad(MONTHS[m[2].toLowerCase()])}-${pad(Number(m[1]))}`;
  return undefined;
}

export function familyFor(caseType: string): CaseFamily {
  const t = caseType.toLowerCase();
  if (/n\.?\s?i\.?\s?act|\b138\b|cheque|negotiable/.test(t)) return "cheque";
  if (/maintenance|divorce|family|guardian|custody|\b125\b|\b144\b|matrimonial|domestic violence|\bdv\b|\bh\.?m\.?a\b/.test(t)) return "family";
  if (/m\.?a\.?c|motor|accident|claim petition/.test(t)) return "motor";
  if (/crim|cr\.|sessions|\bbail\b|\bipc\b|\bbns\b|police|\bst\b|summary trial|complaint case/.test(t)) return "criminal";
  if (/suit|civil|title|recovery|eviction|ejectment|partition|injunction|\bo\.?s\b|\bc\.?s\b|money|probate|execution/.test(t)) return "civil";
  return "other";
}

type Raw = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" && v.trim() && v.trim() !== "-" ? v.trim() : undefined);
const arr = (v: unknown): Raw[] => (Array.isArray(v) ? (v.filter((x) => x && typeof x === "object") as Raw[]) : []);

function parties(v: unknown) {
  return arr(v).map((p) => {
    const advocates = Array.isArray(p.advocates) ? (p.advocates as unknown[]).filter((a): a is string => typeof a === "string") : [];
    return { name: str(p.name) ?? "", advocate: advocates[0] ?? str(p.advocate) };
  }).filter((p) => p.name);
}

/** "4-Civil Judge (Sr. Div.)" or "Court No. 12" → "4" / "12". */
export function courtNumberFrom(raw: Raw): string | undefined {
  const direct = str(raw.court_number) ?? str(raw.court_no);
  if (direct) return direct.replace(/^court\s*(no\.?|number)\s*/i, "");
  const m = /^\s*(?:court\s*(?:no\.?|number)\s*)?(\d{1,3}[A-Z]?)\s*[-–:]/i.exec(str(raw.court_number_and_judge) ?? "");
  return m?.[1];
}

/** The case's serial number in the day's cause list, when the source gives one. */
export function listItemFrom(raw: Raw): number | undefined {
  for (const key of ["cause_list_item", "item_number", "serial_number", "sr_no"]) {
    const n = Number(raw[key]);
    if (Number.isInteger(n) && n > 0 && n < 1000) return n;
  }
  return undefined;
}

/** Map an eCourts-shaped record. Returns undefined when it is not one. */
export function fromEcourts(raw: Raw, source: { kind: CaseSourceKind; provider: string }): CaseRecord | undefined {
  const cnr = str(raw.cnr)?.toUpperCase();
  if (!cnr) return undefined;
  const decoded = decodeCnr(cnr);
  const typeLabel = (str(raw.case_type) ?? "Case").split(" - ").pop()!.trim();
  const family = familyFor(str(raw.case_type) ?? typeLabel);
  const courtName = str(raw.court_name) ?? decoded?.court?.name ?? "District Court";

  const hearings = arr(raw.history)
    .map((h) => {
      const date = parseCourtDate(h.business_on_date) ?? parseCourtDate(h.hearing_date);
      const purpose = str(h.purpose) ?? "";
      return date ? { date, purposeRaw: purpose, stage: classifyPurpose(purpose, family), judge: str(h.judge) } : undefined;
    })
    .filter((h): h is NonNullable<typeof h> => Boolean(h))
    .sort((a, b) => a.date.localeCompare(b.date));

  const disposed = raw.disposed === true || /disposed/i.test(str(raw.case_status) ?? "");
  const nextDate = parseCourtDate(raw.next_hearing_date);
  const stageRaw = str(raw.case_stage) ?? hearings.at(-1)?.purposeRaw ?? "";

  const orders = [
    ...arr(raw.interim_orders).map((o) => ({ o, kind: "interim" as const })),
    ...arr(raw.final_orders).map((o) => ({ o, kind: "final" as const })),
  ]
    .map(({ o, kind }) => {
      const date = parseCourtDate(o.order_date);
      return date ? { date, number: str(o.order_number), kind, text: str(o.details) } : undefined;
    })
    .filter((o): o is NonNullable<typeof o> => Boolean(o))
    .sort((a, b) => a.date.localeCompare(b.date));

  return {
    cnr,
    caseType: { label: typeLabel, family },
    caseNumber: str(raw.registration_number) ?? str(raw.filing_number),
    filedOn: parseCourtDate(raw.filing_date) ?? parseCourtDate(raw.registration_date),
    court: {
      name: courtName,
      local: decoded?.court?.local,
      district: decoded?.court?.district ?? courtName.split(",").pop()?.trim() ?? "",
      districtLocal: decoded?.court?.districtLocal,
      state: decoded?.state ?? "",
      judge: str(raw.court_number_and_judge),
      courtNumber: courtNumberFrom(raw),
    },
    petitioners: parties(raw.petitioners),
    respondents: parties(raw.respondents),
    acts: arr(raw.acts).map((a) => ({ act: str(a.act) ?? "", section: str(a.sections) ?? str(a.section) })),
    status: disposed
      ? { disposed: true, decisionDate: parseCourtDate(raw.decision_date), nature: str(raw.nature_of_disposal) }
      : { disposed: false },
    nextHearing: !disposed && nextDate ? { date: nextDate, purposeRaw: stageRaw, stage: classifyPurpose(stageRaw, family), item: listItemFrom(raw) } : undefined,
    hearings,
    orders,
    source: { kind: source.kind, provider: source.provider, observedAt: new Date().toISOString() },
  };
}
