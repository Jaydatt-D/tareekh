// A reminder is checked against the court record once more just before it
// goes out: the court may have moved the date since Case Watch last looked.

import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { sampleCases } from "@/adapters/courts/sample-data";
import { useMemoryDbForTests } from "@/platform/db";
import { outbox } from "@/platform/repositories/outbox";
import { caseService } from "@/services/case-service";
import { outboxService } from "@/services/outbox-service";

const record = sampleCases().find((c) => c.cnr === "BRPT010012342023")!;
const PHONE = "+919800000002";

beforeEach(async () => {
  await useMemoryDbForTests();
});
afterEach(() => vi.restoreAllMocks());

async function reminder() {
  await outboxService.subscribe(record, PHONE, "whatsapp", "en");
  return (await outbox.list({ cnr: record.cnr })).find((i) => i.kind === "reminder")!;
}

it("sends the reminder when the court record has not changed", async () => {
  const item = await reminder();
  vi.spyOn(caseService, "get").mockResolvedValue({ record, outdated: false, provider: "test", changes: [] });
  const out = await outboxService.deliver(item);
  expect(out?.status).toMatch(/sent|simulated/);
});

it("does not send an old date: it re-plans and tells the person the news", async () => {
  const item = await reminder();
  const moved = { ...record, nextHearing: { ...record.nextHearing!, date: "2099-03-15" } };
  vi.spyOn(caseService, "get").mockResolvedValue({ record: moved, outdated: false, provider: "test", changes: [{ type: "next_date_changed" } as never] });
  const out = await outboxService.deliver(item);
  expect(out?.status).toBe("cancelled");
  const pending = (await outbox.list({ cnr: record.cnr })).filter((i) => i.status === "pending");
  expect(pending.some((i) => i.kind === "update")).toBe(true);
  expect(pending.some((i) => i.kind === "reminder" && i.scheduledFor.startsWith("2099-03-13"))).toBe(true);
});

it("still sends when the courts cannot be reached", async () => {
  const item = await reminder();
  vi.spyOn(caseService, "get").mockRejectedValue(new Error("down"));
  expect((await outboxService.deliver(item))?.status).toMatch(/sent|simulated/);
});

it("a Telegram answer says when the court record was checked", async () => {
  const { telegramBody } = await import("@/services/telegram-service");
  const { ui } = await import("@/core/i18n/ui");
  const card = (kind: "live" | "sample") => ({ source: { kind, provider: "x", observedAt: "2026-12-11T04:30:00Z" }, outdated: false }) as never;
  const live = telegramBody({ text: "Hi", lang: "en", card: card("live") } as never);
  expect(live).toContain(`${ui("en").checked} 11 Dec`);
  expect(live).toContain("10:00");
  expect(telegramBody({ text: "Hi", lang: "en", card: card("sample") } as never)).toContain(ui("en").sampleData);
});
