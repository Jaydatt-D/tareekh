// eCourtsIndia as the first live court rung: its case record mapped into
// Tareekh's, the ladder falling through to the next source, a search by party
// name read back for the person to pick, and an order's words fetched only
// when someone asks to have it explained. No network: fetch is stubbed with
// the response shapes the API returns ({ data, meta }).

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { reloadConfig } from "@/platform/config";
import { useMemoryDbForTests } from "@/platform/db";
import { resetRegistryStats } from "@/platform/registry";
import { courtData } from "@/adapters";
import { ecourtsIndia, fromEcourtsIndia, hitFrom, resetEcourtsIndiaKeys } from "@/adapters/courts/ecourtsindia";
import { caseService } from "@/services/case-service";
import { findByName } from "@/services/name-search";
import { runTurn } from "@/services/turn-service";
import type { CaseRecord } from "@/core/domain/types";

const CNR = "DLCT010012342023";

/** A case detail payload in the shape GET /api/partner/case/{cnr} returns inside `data`. */
function detail(over: Record<string, unknown> = {}) {
  return {
    courtCaseData: {
      cnr: CNR,
      caseNumber: "CS/1234/2023",
      caseType: "CS - Civil Suit",
      caseStatus: "PENDING",
      filingDate: "2023-03-14",
      registrationNumber: "1234/2023",
      judges: ["Ms. Anjali Rao, Civil Judge"],
      petitioners: ["1) Rajni Kanta"],
      petitionerAdvocates: ["Vikram Sethi"],
      respondents: ["1) State Bank of India", "2) Branch Manager"],
      respondentAdvocates: ["R. K. Jain"],
      actsAndSections: "Code of Civil Procedure, 1908 / Order 37",
      courtName: "Tis Hazari Courts, Delhi",
      courtNo: 12,
      state: "Delhi",
      district: "Central",
      purpose: "Evidence",
      historyOfCaseHearings: [
        { businessOnDate: "2023-05-02", hearingDate: "2023-07-11", purposeOfListing: "Appearance", judge: "Ms. Anjali Rao" },
        { businessOnDate: "2023-07-11", hearingDate: "2023-09-20", purposeOfListing: "Framing of Issues", judge: "Ms. Anjali Rao" },
      ],
      interimOrders: [{ orderDate: "2023-07-11", description: "Issues framed.", orderUrl: "https://webapi.ecourtsindia.com/files/order-1.pdf" }],
      judgmentOrders: [],
      ...over,
    },
    entityInfo: { cnr: CNR, nextDateOfHearing: "2026-12-18T00:00:00", lastDateOfHearing: "2023-07-11" },
    files: { files: [{ pdfFile: "order-1.pdf", markdownFile: "order-1.md", markdownContent: "ORDER\n\nIssues are framed. List for plaintiff's evidence on 20.09.2023.", aiAnalysis: null }] },
  };
}

const row = (cnr: string, pet: string, resp: string, court: string) => ({ cnr, petitioners: [pet], respondents: [resp], courtName: court, caseStatus: "PENDING", nextHearingDate: "2026-12-20" });

type Served = { url: string; auth: string | null };
const served: Served[] = [];
function serve(handler: (url: string) => { status: number; body?: unknown }) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string | URL, init?: RequestInit) => {
      const u = String(url);
      served.push({ url: u, auth: new Headers(init?.headers).get("authorization") });
      const r = handler(u);
      return new Response(r.body === undefined ? "" : JSON.stringify(r.body), { status: r.status, headers: { "content-type": "application/json" } });
    }),
  );
}

beforeEach(async () => {
  for (const k of Object.keys(process.env)) if (/_API_KEY$|^TWILIO_|^ECOURTS|^FIRECRAWL/.test(k)) delete process.env[k];
  process.env.ECOURTSINDIA_API_KEY = "eci_live_test";
  reloadConfig();
  resetRegistryStats();
  resetEcourtsIndiaKeys();
  served.length = 0;
  await useMemoryDbForTests();
});

afterEach(() => {
  delete process.env.ECOURTSINDIA_API_KEY;
  delete process.env.ECOURTSINDIA_API_KEY_2;
  delete process.env.FIRECRAWL_API_KEY;
  reloadConfig();
  resetRegistryStats();
  vi.unstubAllGlobals();
});

describe("eCourtsIndia record", () => {
  it("maps the case record: parties, hearings, the next date, the court, and each order with its words", () => {
    const r = fromEcourtsIndia(detail())!;
    expect(r.cnr).toBe(CNR);
    expect(r.petitioners).toEqual([{ name: "Rajni Kanta", advocate: "Vikram Sethi" }]);
    expect(r.respondents.map((p) => p.name)).toEqual(["State Bank of India", "Branch Manager"]);
    expect(r.caseType).toEqual({ label: "Civil Suit", family: "civil" });
    expect(r.court).toMatchObject({ name: "Tis Hazari Courts, Delhi", courtNumber: "12", state: "Delhi", judge: "Ms. Anjali Rao, Civil Judge" });
    expect(r.hearings.map((h) => h.date)).toEqual(["2023-05-02", "2023-07-11"]);
    expect(r.nextHearing?.date).toBe("2026-12-18");
    expect(r.status.disposed).toBe(false);
    expect(r.orders).toEqual([{ date: "2023-07-11", kind: "interim", file: "order-1.pdf", text: "ORDER\n\nIssues are framed. List for plaintiff's evidence on 20.09.2023." }]);
    expect(r.source).toMatchObject({ kind: "live", provider: "ecourtsindia" });
  });

  it("reads a decided case as decided, with no next date", () => {
    const r = fromEcourtsIndia(detail({ caseStatus: "DISPOSED", decisionDate: "2024-01-03" }))!;
    expect(r.status).toMatchObject({ disposed: true, decisionDate: "2024-01-03" });
    expect(r.nextHearing).toBeUndefined();
  });

  it("is not a record without a CNR, and a search row needs a CNR and both sides", () => {
    expect(fromEcourtsIndia({ courtCaseData: { petitioners: ["A"] } })).toBeUndefined();
    expect(hitFrom(row(CNR, "Rajni Kanta", "State Bank of India", "Tis Hazari"))).toMatchObject({ cnr: CNR, petitioner: "Rajni Kanta", respondent: "State Bank of India", disposed: false });
    expect(hitFrom(row("NOTACNR", "A", "B", "C"))).toBeUndefined();
    expect(hitFrom({ cnr: CNR, petitioners: ["A"] })).toBeUndefined();
  });

  it("asks with the Bearer key, unwraps { data }, and treats 404 as not found", async () => {
    serve((u) => (u.endsWith(`/case/${CNR}`) ? { status: 200, body: { data: detail(), meta: { requestId: "r1" } } } : { status: 404, body: { error: "not found" } }));
    expect((await ecourtsIndia.fetchByCnr(CNR))?.petitioners[0].name).toBe("Rajni Kanta");
    expect(served[0]).toEqual({ url: `https://webapi.ecourtsindia.com/api/partner/case/${CNR}`, auth: "Bearer eci_live_test" });
    expect(await ecourtsIndia.fetchByCnr("DLCT010099992023")).toBeNull();
  });

  it("searches both sides by name with Litigants=", async () => {
    serve(() => ({ status: 200, body: { data: { results: [row(CNR, "Rajni Kanta", "State Bank of India", "Tis Hazari"), { cnr: "junk" }], totalHits: 2, hasNextPage: false } } }));
    const hits = await ecourtsIndia.searchParties("Rajni Kanta");
    expect(hits.map((h) => h.cnr)).toEqual([CNR]);
    expect(new URL(served[0].url).searchParams.get("Litigants")).toBe("Rajni Kanta");
  });
});

describe("court ladder", () => {
  it("answers from eCourtsIndia first and notes which rung answered and how long it took", async () => {
    serve(() => ({ status: 200, body: { data: detail() } }));
    const res = await caseService.get(CNR);
    expect(res?.provider).toBe("ecourtsindia");
    const last = courtData.recent()[0];
    expect(last).toMatchObject({ cnr: CNR, provider: "ecourtsindia", found: true, tried: ["ecourtsindia"] });
    expect(last.ms).toBeGreaterThanOrEqual(0);
  });

  it("reuses a live record for a repeat lookup without asking again", async () => {
    serve(() => ({ status: 200, body: { data: detail() } }));
    await caseService.get(CNR);
    const again = await caseService.get(CNR);
    expect(again?.provider).toBe("cache");
    expect(served).toHaveLength(1);
  });

  it("falls through to Firecrawl when eCourtsIndia fails", async () => {
    process.env.FIRECRAWL_API_KEY = "fc-test";
    reloadConfig();
    serve((u) =>
      u.includes("ecourtsindia")
        ? { status: 503, body: { error: "down" } }
        : { status: 200, body: { data: { cnr: CNR, petitioners: [{ name: "Rajni Kanta" }], respondents: [{ name: "State Bank of India" }], history: [], next_hearing_date: "18-12-2026" } } },
    );
    const res = await caseService.get(CNR);
    expect(res?.provider).toBe("firecrawl");
    expect(courtData.recent()[0].tried).toEqual(["ecourtsindia", "firecrawl"]);
  });

  it("uses the saved copy when every live source is down", async () => {
    serve(() => ({ status: 200, body: { data: detail() } }));
    await caseService.get(CNR);
    serve(() => ({ status: 500, body: { error: "down" } }));
    const res = await caseService.get(CNR, { fresh: true });
    expect(res).toMatchObject({ provider: "cache", outdated: true });
  });

  it("without the key, the built-in cases still answer and nothing is fetched", async () => {
    delete process.env.ECOURTSINDIA_API_KEY;
    reloadConfig();
    serve(() => ({ status: 500 }));
    const res = await caseService.get("BRPT010012342023");
    expect(res?.provider).toBe("sample");
    expect(served).toHaveLength(0);
  });
});

describe("search by name", () => {
  const three = [
    row("DLCT010012342023", "Rajni Kanta", "State Bank of India", "Tis Hazari Courts, Delhi"),
    row("DLCT010055552022", "Rajni Kanta", "Suresh Kumar", "Tis Hazari Courts, Delhi"),
    row("MHPU020050242021", "Rajni Kant Sharma", "State of Maharashtra", "Pune District Court"),
  ];

  it("ranks the cases that fit both names, and needs a name long enough to search", async () => {
    serve(() => ({ status: 200, body: { data: { results: three } } }));
    const hits = await findByName({ petitioner: "Rajni Kanta", respondent: "State Bank of India" });
    expect(hits.map((h) => h.cnr)).toEqual(["DLCT010012342023"]);
    expect(await findByName({ petitioner: "Ram" })).toEqual([]);
  });

  it("finds nothing, and asks nothing, without the key", async () => {
    delete process.env.ECOURTSINDIA_API_KEY;
    reloadConfig();
    serve(() => ({ status: 200, body: { data: { results: three } } }));
    expect(await findByName({ petitioner: "Rajni Kanta" })).toEqual([]);
    expect(served).toHaveLength(0);
  });

  it("in a turn: names not in Tareekh's cases are searched, and the one case that fits is read back", async () => {
    serve((u) => {
      if (u.includes("/api/partner/search")) return { status: 200, body: { data: { results: three } } };
      if (u.includes("/api/partner/case/DLCT010055552022")) return { status: 200, body: { data: detail({ cnr: "DLCT010055552022", respondents: ["Suresh Kumar"] }) } };
      return { status: 404 };
    });
    const t = await runTurn({ sessionId: `name-one-${Date.now()}`, channel: "web", text: "Rajni Kanta versus Suresh Kumar, Delhi", source: "browser" });
    expect(t.kind).toBe("confirm");
    expect(t.confirm?.cnr).toBe("DLCT010055552022");
  });

  it("in a turn: several cases that fit are read back, and the one picked is read back again", async () => {
    const twice = [row("DLCT010055552022", "Rajni Kanta", "Suresh Kumar", "Tis Hazari Courts, Delhi"), row("DLST010077772024", "Rajni Kanta", "Suresh Kumar", "Saket Courts, Delhi")];
    serve((u) => {
      if (u.includes("/api/partner/search")) return { status: 200, body: { data: { results: twice } } };
      if (u.includes("/api/partner/case/DLST010077772024")) return { status: 200, body: { data: detail({ cnr: "DLST010077772024", respondents: ["Suresh Kumar"] }) } };
      return { status: 404 };
    });
    const s = `name-many-${Date.now()}`;
    const t1 = await runTurn({ sessionId: s, channel: "web", text: "Rajni Kanta versus Suresh Kumar", source: "browser" });
    expect(t1.kind).toBe("choose");
    expect(t1.options?.map((o) => o.cnr).sort()).toEqual(["DLCT010055552022", "DLST010077772024"]);
    const pick = t1.options!.findIndex((o) => o.cnr === "DLST010077772024");
    const t2 = await runTurn({ sessionId: s, channel: "web", text: ["pehla", "doosra"][pick], source: "browser" });
    expect(t2.kind).toBe("confirm");
    expect(t2.confirm?.cnr).toBe("DLST010077772024");
  });
});

describe("order text", () => {
  const firecrawlRecord = (): CaseRecord => ({
    ...fromEcourtsIndia(detail(), { kind: "live", provider: "firecrawl" })!,
    orders: [{ date: "2023-07-11", kind: "interim" }],
  });

  it("is fetched for the latest order only when it's missing, and kept with the record", async () => {
    serve(() => ({ status: 200, body: { data: detail() } }));
    const r = await caseService.withLatestOrderText(firecrawlRecord());
    expect(r.orders.at(-1)?.text).toContain("Issues are framed");
    expect(served).toHaveLength(1);
    const again = await caseService.withLatestOrderText(r);
    expect(again).toBe(r);
    expect(served).toHaveLength(1);
  });

  it("is read by file when the record knows the order's file", async () => {
    serve((u) => (u.includes("/order-md/order-1.pdf") ? { status: 200, body: { data: { markdownContent: "Plaint returned." } } } : { status: 404 }));
    const rec = { ...firecrawlRecord(), orders: [{ date: "2023-07-11", kind: "interim" as const, file: "order-1.pdf" }] };
    expect((await caseService.withLatestOrderText(rec)).orders[0].text).toBe("Plaint returned.");
  });

  it("is never fetched for the built-in cases or without the key", async () => {
    serve(() => ({ status: 200, body: { data: detail() } }));
    const sample = { ...firecrawlRecord(), source: { kind: "sample" as const, provider: "sample", observedAt: new Date().toISOString() } };
    expect(await caseService.withLatestOrderText(sample)).toBe(sample);
    delete process.env.ECOURTSINDIA_API_KEY;
    reloadConfig();
    const rec = firecrawlRecord();
    expect(await caseService.withLatestOrderText(rec)).toBe(rec);
    expect(served).toHaveLength(0);
  });
});

describe("eCourtsIndia with two keys", () => {
  beforeEach(() => {
    process.env.ECOURTSINDIA_API_KEY_2 = "eci_live_second";
    reloadConfig();
  });

  it("a key out of credit (402) hands the same lookup to the next key, and the next lookup starts there", async () => {
    serve((u) => (u.includes("/case/") ? { status: 200, body: { data: detail() } } : { status: 404 }));
    const real = globalThis.fetch;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string | URL, init?: RequestInit) => {
        if (new Headers(init?.headers).get("authorization") === "Bearer eci_live_test") {
          served.push({ url: String(url), auth: "Bearer eci_live_test" });
          return new Response('{"error":"out of credit"}', { status: 402 });
        }
        return real(url, init);
      }),
    );
    expect((await ecourtsIndia.fetchByCnr(CNR))?.cnr).toBe(CNR);
    expect(served.map((s) => s.auth)).toEqual(["Bearer eci_live_test", "Bearer eci_live_second"]);
    served.length = 0;
    await ecourtsIndia.fetchByCnr(CNR);
    expect(served.map((s) => s.auth)).toEqual(["Bearer eci_live_second"]);
  });

  it("a server error (500) does not spend the second key", async () => {
    serve(() => ({ status: 500 }));
    await expect(ecourtsIndia.fetchByCnr(CNR)).rejects.toThrow(/HTTP 500/);
    expect(served.map((s) => s.auth)).toEqual(["Bearer eci_live_test"]);
  });
});
