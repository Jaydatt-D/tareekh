// A court date that moved: the case page names the old date beside the new
// one and keeps it in the timeline, and a demo case's saved copy follows today.

import { beforeEach, describe, expect, it } from "vitest";
import type { CaseRecord } from "@/core/domain/types";
import { useMemoryDbForTests } from "@/platform/db";
import { cases } from "@/platform/repositories/cases";
import { caseCard } from "@/services/case-card";
import { caseService } from "@/services/case-service";
import { sampleCases } from "@/adapters/courts/sample-data";

const NOW = new Date("2026-12-13T06:30:00Z");

function record(over: Partial<CaseRecord> = {}): CaseRecord {
  return {
    cnr: "BRPT010012342023",
    caseType: { label: "Title Suit", family: "civil" },
    court: { name: "Civil Judge, Patna", district: "Patna", state: "Bihar" },
    petitioners: [{ name: "Ram Kumar" }],
    respondents: [{ name: "Shyam Lal" }],
    status: { disposed: false },
    hearings: [{ date: "2026-10-15", purposeRaw: "W.S.", stage: "written_statement" }],
    nextHearing: { date: "2026-12-15", purposeRaw: "Issues", stage: "issues" },
    orders: [],
    source: { kind: "live", provider: "test", observedAt: "2026-12-13T00:00:00Z" },
    ...over,
  };
}

describe("a next date the court moved", () => {
  beforeEach(() => useMemoryDbForTests());

  it("names the old date and keeps it in the timeline, crossed out", async () => {
    await cases.addEvent("BRPT010012342023", "next_date_changed", { from: "2026-12-13", to: "2026-12-15" });
    const card = await caseCard(record(), "en", { now: NOW });
    expect(card.next?.date).toBe("2026-12-15");
    expect(card.next?.movedFrom?.date).toBe("2026-12-13");
    const moved = card.timeline.find((t) => t.moved);
    expect(moved).toMatchObject({ date: "2026-12-13" });
    expect(moved?.means).toMatch(/moved this hearing/);
    // Newest first: the new date, then the one it replaced.
    expect(card.timeline.map((t) => t.date).slice(0, 2)).toEqual(["2026-12-15", "2026-12-13"]);
  });

  it("in Hindi too", async () => {
    await cases.addEvent("BRPT010012342023", "next_date_changed", { from: "2026-12-13", to: "2026-12-15" });
    const card = await caseCard(record(), "hi", { now: NOW });
    expect(card.timeline.find((t) => t.moved)?.stageName).toBe("तारीख़ बदली");
  });

  it("nothing when the latest move led somewhere else, or the old date was a hearing", async () => {
    await cases.addEvent("BRPT010012342023", "next_date_changed", { from: "2026-12-10", to: "2026-12-20" });
    expect((await caseCard(record(), "en", { now: NOW })).next?.movedFrom).toBeUndefined();
    const heard = record({ hearings: [{ date: "2026-12-13", purposeRaw: "Issues", stage: "issues" }] });
    expect((await caseCard(heard, "en", { now: NOW, movedFrom: "2026-12-13" })).next?.movedFrom).toBeUndefined();
  });

  it("a demo case's saved copy from an earlier day is made again for today", async () => {
    const today = sampleCases().find((c) => c.nextHearing)!;
    const stale: CaseRecord = { ...today, nextHearing: { ...today.nextHearing!, date: "2020-01-01" } };
    await cases.upsert(stale);
    const seen = await caseService.peek(today.cnr);
    expect(seen?.nextHearing?.date).toBe(today.nextHearing!.date);
  });
});
