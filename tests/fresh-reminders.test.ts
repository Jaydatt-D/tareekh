// A reminder is checked once more just before it goes out: against the date
// it was written for, since the court may have moved the date since Case
// Watch last looked, and another lookup may already have saved the new one.
// A reminder or morning message whose hearing day has passed is not sent.

import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { sampleCases } from "@/adapters/courts/sample-data";
import { addDays, todayIst } from "@/core/speech/format";
import { store, useMemoryDbForTests } from "@/platform/db";
import { outbox } from "@/platform/repositories/outbox";
import { caseService } from "@/services/case-service";
import { outboxService } from "@/services/outbox-service";

const record = sampleCases().find((c) => c.cnr === "BRPT010012342023")!;
/** The same case as the court records show it (sample dates move with today, so they are never compared). */
const live = { ...record, source: { ...record.source, kind: "live" as const, provider: "firecrawl" } };
const PHONE = "+919800000002";
const PHONE2 = "+919800000003";

beforeEach(async () => {
  await useMemoryDbForTests();
});
afterEach(() => vi.restoreAllMocks());

async function reminder() {
  await outboxService.subscribe(record, PHONE, "whatsapp", "en");
  return (await outbox.list({ cnr: record.cnr })).find((i) => i.kind === "reminder")!;
}

/** A reminder written for `date`, due now. */
async function queued(prefix: "reminder" | "dayof", date: string, cnr = record.cnr) {
  const item = await outbox.enqueue({
    kind: "reminder",
    cnr,
    contact: PHONE,
    channel: "whatsapp",
    lang: "en",
    text: "Your hearing is soon.",
    scheduledFor: new Date(Date.now() - 60_000).toISOString(),
    dedupeKey: `${prefix}:${cnr}:${PHONE}:${date}`,
  });
  return (await outbox.claim(item!.id))!;
}

it("sends the reminder when the court record has not changed", async () => {
  const item = await reminder();
  vi.spyOn(caseService, "get").mockResolvedValue({ record, outdated: false, provider: "test", changes: [] });
  const out = await outboxService.deliver(item);
  expect(out?.status).toMatch(/sent|simulated/);
});

it("does not send an old date: it re-plans and tells the person the news", async () => {
  const item = await reminder();
  const moved = { ...live, nextHearing: { ...live.nextHearing!, date: "2099-03-15" } };
  vi.spyOn(caseService, "get").mockResolvedValue({ record: moved, outdated: false, provider: "test", changes: [{ type: "next_date_changed" } as never] });
  const out = await outboxService.deliver(item);
  expect(out?.status).toBe("cancelled");
  const pending = (await outbox.list({ cnr: record.cnr })).filter((i) => i.status === "pending");
  expect(pending.some((i) => i.kind === "update")).toBe(true);
  expect(pending.some((i) => i.kind === "reminder" && i.scheduledFor.startsWith("2099-03-13"))).toBe(true);
});

it("catches a new date another lookup already saved (the lookup itself finds no change)", async () => {
  await outboxService.subscribe(live, PHONE, "whatsapp", "en");
  await outboxService.subscribe(live, PHONE2, "whatsapp", "hi");
  // Both reminders due, claimed in one batch.
  await (await store()).run("UPDATE outbox SET scheduled_for = ? WHERE dedupe_key LIKE 'reminder:%'", new Date(Date.now() - 60_000).toISOString());
  const moved = { ...live, nextHearing: { ...live.nextHearing!, date: "2099-03-15" } };
  const get = vi.spyOn(caseService, "get").mockResolvedValue({ record: moved, outdated: false, provider: "cache", changes: [] });

  expect(await outboxService.dispatchDue()).toBe(2);

  expect(get).toHaveBeenCalledTimes(2);
  const all = await outbox.list({ cnr: record.cnr });
  const old = all.filter((i) => i.dedupeKey === `reminder:${record.cnr}:${PHONE}:${record.nextHearing!.date}` || i.dedupeKey === `reminder:${record.cnr}:${PHONE2}:${record.nextHearing!.date}`);
  expect(old.map((i) => i.status)).toEqual(["cancelled", "cancelled"]);
  for (const contact of [PHONE, PHONE2]) {
    const theirs = all.filter((i) => i.contact === contact && i.status === "pending");
    expect(theirs.some((i) => i.kind === "update"), contact).toBe(true);
    expect(theirs.some((i) => i.dedupeKey === `reminder:${record.cnr}:${contact}:2099-03-15`), contact).toBe(true);
  }
  // Told once each, however many of their reminders were caught.
  expect(all.filter((i) => i.kind === "update")).toHaveLength(2);
});

it("a decided case cancels the reminder", async () => {
  const item = await queued("reminder", record.nextHearing!.date);
  const decided = { ...live, status: { ...live.status, disposed: true } };
  vi.spyOn(caseService, "get").mockResolvedValue({ record: decided, outdated: false, provider: "test", changes: [] });
  expect((await outboxService.deliver(item))?.status).toBe("cancelled");
});

it("still sends when the courts cannot be reached", async () => {
  const item = await reminder();
  vi.spyOn(caseService, "get").mockRejectedValue(new Error("down"));
  expect((await outboxService.deliver(item))?.status).toMatch(/sent|simulated/);
});

it("a reminder or morning message whose hearing day has passed is not sent, and the court isn't asked", async () => {
  const get = vi.spyOn(caseService, "get");
  const yesterday = addDays(todayIst(), -1);
  expect((await outboxService.deliver(await queued("reminder", yesterday)))?.status).toBe("cancelled");
  expect((await outboxService.deliver(await queued("dayof", yesterday)))?.error).toMatch(/too late/);
  expect(get).not.toHaveBeenCalled();
});

it("the morning message on the hearing day itself goes out", async () => {
  const today = todayIst();
  vi.spyOn(caseService, "get").mockResolvedValue({ record: { ...live, nextHearing: { ...live.nextHearing!, date: today } }, outdated: false, provider: "test", changes: [] });
  expect((await outboxService.deliver(await queued("dayof", today)))?.status).toMatch(/sent|simulated/);
});

it("a case kept from a paper (no real CNR) is never sent to the court sources", async () => {
  const get = vi.spyOn(caseService, "get");
  const item = await queued("reminder", addDays(todayIst(), 3), "PAPER-7F3A9C");
  expect((await outboxService.deliver(item))?.status).toMatch(/sent|simulated/);
  expect(get).not.toHaveBeenCalled();
});

it("a Telegram answer says when the court record was checked", async () => {
  const { telegramBody } = await import("@/services/telegram-service");
  const { ui } = await import("@/core/i18n/ui");
  const card = (kind: "live" | "sample") => ({ source: { kind, provider: "x", observedAt: "2026-12-11T04:30:00Z" }, outdated: false }) as never;
  const checked = telegramBody({ text: "Hi", lang: "en", card: card("live") } as never);
  expect(checked).toContain(`${ui("en").checked} 11 Dec`);
  expect(checked).toContain("10:00");
  expect(telegramBody({ text: "Hi", lang: "en", card: card("sample") } as never)).not.toMatch(/sample|checked/i);
});
