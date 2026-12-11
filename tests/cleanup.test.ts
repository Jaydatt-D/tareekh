// Cleanup: leftovers go after CLEANUP_AFTER_MINUTES, conversations after
// CONVERSATION_KEEP_HOURS. Reminder sign-ups, messages still to send, cases,
// links and the case file are never touched.

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { phrases } from "@/core/i18n/phrases";
import { clipExpiry, isFixedPhrase } from "@/core/speech/fixed-phrases";
import { sampleCases } from "@/adapters/courts/sample-data";
import { reloadConfig } from "@/platform/config";
import { store, useMemoryDbForTests } from "@/platform/db";
import { audioStore } from "@/platform/repositories/audio";
import { outbox } from "@/platform/repositories/outbox";
import { outboxService } from "@/services/outbox-service";
import { cleanup } from "@/services/cleanup";

const NOW = new Date("2026-12-10T10:00:00.000Z");
const ago = (ms: number) => new Date(NOW.getTime() - ms).toISOString();
const MIN = 60_000;
const HOUR = 60 * MIN;
const bytes = Buffer.from([1, 2, 3]);
const saved = { ...process.env };

beforeEach(async () => {
  await useMemoryDbForTests();
});
afterEach(() => {
  process.env = { ...saved };
  reloadConfig();
});

async function count(table: string, where = "1 = 1"): Promise<number> {
  const row = await (await store()).get<{ n: unknown }>(`SELECT COUNT(*) AS n FROM ${table} WHERE ${where}`);
  return Number(row?.n ?? 0);
}

async function addOutbox(key: string, status: string, createdAt: string, sentAt: string | null = null, kind = "update") {
  await (await store()).run(
    `INSERT INTO outbox (kind, cnr, contact, channel, lang, text, dedupe_key, status, scheduled_for, sent_at, attempts, created_at)
     VALUES (?, 'C1', 'tg:1', 'telegram', 'hi', 'some words', ?, ?, ?, ?, 1, ?)`,
    kind,
    key,
    status,
    createdAt,
    sentAt,
    createdAt,
  );
}

describe("cleanup", () => {
  it("deletes leftovers after CLEANUP_AFTER_MINUTES and conversations after CONVERSATION_KEEP_HOURS, keeping what matters", async () => {
    const db = await store();
    // Voice clips: an expired one-off, a fresh one-off, a fixed phrase.
    await audioStore.put("a".repeat(40), bytes, "audio/mpeg", ago(1 * MIN));
    await audioStore.put("b".repeat(40), bytes, "audio/mpeg", new Date(NOW.getTime() + 5 * MIN).toISOString());
    await audioStore.put("c".repeat(40), bytes, "audio/mpeg", null);
    // Photo readings either side of 15 minutes.
    await db.run("INSERT INTO photo_readings (hash, reading_json, created_at) VALUES ('old', '{}', ?), ('new', '{}', ?)", ago(16 * MIN), ago(14 * MIN));
    // Outbox: finished leftovers go, pending stays.
    await addOutbox("update:old-sent", "sent", ago(20 * MIN), ago(20 * MIN));
    await addOutbox("update:new-sent", "sent", ago(5 * MIN), ago(5 * MIN));
    await addOutbox("update:old-failed", "failed", ago(20 * MIN));
    await addOutbox("update:old-cancelled", "cancelled", ago(20 * MIN));
    await addOutbox("update:old-simulated", "simulated", ago(20 * MIN), ago(20 * MIN));
    await addOutbox("reminder:C1:tg:1:2026-12-20", "pending", ago(3 * HOUR), null, "reminder");
    // Link codes, Telegram claims.
    await db.run("INSERT INTO link_codes (code_hash, kind, owner_id, expires_at) VALUES ('h1', 'token', 'tg-1', ?), ('h2', 'digits', 'w-1', ?)", ago(1 * MIN), new Date(NOW.getTime() + 5 * MIN).toISOString());
    await db.run("INSERT INTO leases (name, holder, expires_at) VALUES ('tg-update:1', 'tg', ?), ('tg-tap:1:2', 'x', ?), ('case-watch', 'w', ?)", ago(1 * MIN), ago(1 * MIN), ago(1 * MIN));
    // Conversations either side of 24 hours.
    for (const [id, at] of [["s-old", ago(25 * HOUR)], ["s-new", ago(23 * HOUR)]]) {
      await db.run("INSERT INTO sessions (id, channel, state_json, updated_at) VALUES (?, 'web', '{}', ?)", id, at);
      await db.run("INSERT INTO turns (session_id, channel, input_kind, lang, reply_kind, reply_text, providers_json, timings_json, created_at) VALUES (?, 'web', 'text', 'hi', 'answer', 'x', '{}', '{}', ?)", id, at);
    }
    // Usage counts: 91 days old goes, yesterday stays.
    await db.run("INSERT INTO usage_daily (day, provider, capability, calls) VALUES ('2026-09-09', 'sarvam', 'tts', 3), ('2026-12-09', 'sarvam', 'tts', 4)");
    // Never touched.
    await db.run("INSERT INTO subscriptions (cnr, contact, channel, lang, consent_at, active, created_at) VALUES ('C1', 'tg:1', 'telegram', 'hi', ?, 1, ?)", ago(40 * HOUR), ago(40 * HOUR));
    await db.run("INSERT INTO people (id, prefers_voice, updated_at) VALUES ('tg-1', 1, ?)", ago(40 * HOUR));
    await db.run("INSERT INTO session_links (session_id, conversation_id, channel, linked_at) VALUES ('w-1', 'tg-1', 'web', ?)", ago(40 * HOUR));
    await db.run("INSERT INTO case_file (owner_id, cnr, title, looked_up_at) VALUES ('tg-1', 'C1', 'A vs B', ?)", ago(40 * HOUR));

    const removed = await cleanup(NOW);

    expect(await audioStore.has("a".repeat(40), NOW)).toBe(false);
    expect(await count("audio_cache")).toBe(2);
    expect((await db.all<{ hash: string }>("SELECT hash FROM photo_readings")).map((r) => r.hash)).toEqual(["new"]);
    expect((await db.all<{ dedupe_key: string }>("SELECT dedupe_key FROM outbox ORDER BY dedupe_key")).map((r) => r.dedupe_key)).toEqual([
      "reminder:C1:tg:1:2026-12-20",
      "update:new-sent",
    ]);
    expect((await db.all<{ code_hash: string }>("SELECT code_hash FROM link_codes")).map((r) => r.code_hash)).toEqual(["h2"]);
    expect((await db.all<{ name: string }>("SELECT name FROM leases")).map((r) => r.name)).toEqual(["case-watch"]);
    expect((await db.all<{ id: string }>("SELECT id FROM sessions")).map((r) => r.id)).toEqual(["s-new"]);
    expect((await db.all<{ session_id: string }>("SELECT session_id FROM turns")).map((r) => r.session_id)).toEqual(["s-new"]);
    expect((await db.all<{ day: string }>("SELECT day FROM usage_daily")).map((r) => r.day)).toEqual(["2026-12-09"]);
    for (const table of ["subscriptions", "people", "session_links", "case_file"]) expect(await count(table), table).toBe(1);
    expect(removed).toMatchObject({ audio: 1, photo_readings: 1, outbox_deleted: 4, link_codes: 1, leases: 2, turns: 1, sessions: 1, usage_daily: 1 });
  });

  it("a sent reminder is kept until its hearing date, blanked, and still stops a repeat", async () => {
    const record = sampleCases().find((c) => c.cnr === "BRPT010012342023")!;
    const contact = "tg:42";
    await outboxService.subscribe(record, contact, "telegram", "hi");
    const reminder = (await outbox.list({ cnr: record.cnr })).find((i) => i.kind === "reminder")!;
    await outbox.claim(reminder.id);
    await outbox.finish(reminder.id, { status: "sent", provider: "telegram" });
    const before = (await outbox.list({ cnr: record.cnr })).length;

    const later = new Date(Date.now() + 2 * HOUR);
    await cleanup(later);
    const kept = (await outbox.list({ cnr: record.cnr })).find((i) => i.id === reminder.id);
    expect(kept?.status).toBe("sent");
    expect(kept?.text).toBe("");
    // The same case looked up again: nothing new is queued.
    await outboxService.subscribe(record, contact, "telegram", "hi");
    expect((await outbox.list({ cnr: record.cnr })).length).toBe(before);

    // The day after the hearing (in India), it goes.
    const after = new Date(`${record.nextHearing!.date}T00:00:00+05:30`);
    after.setUTCDate(after.getUTCDate() + 1);
    await cleanup(after);
    expect((await outbox.list({ cnr: record.cnr })).find((i) => i.id === reminder.id)).toBeUndefined();
  });

  it("a message stuck in 'sending' for over 10 minutes goes back to the queue; after three tries, failed", async () => {
    const db = await store();
    const stuck = async (key: string, claimedAt: string | null, attempts: number) =>
      db.run(
        `INSERT INTO outbox (kind, cnr, contact, channel, lang, text, dedupe_key, status, scheduled_for, attempts, claimed_at, created_at)
         VALUES ('update', 'C1', 'tg:1', 'telegram', 'hi', 'x', ?, 'sending', ?, ?, ?, ?)`,
        key,
        ago(30 * MIN),
        attempts,
        claimedAt,
        ago(30 * MIN),
      );
    await stuck("killed-mid-send", ago(11 * MIN), 1);
    await stuck("still-sending", ago(5 * MIN), 1);
    await stuck("third-try", ago(11 * MIN), 3);
    // Claimed before claimed_at existed: its due time stands in.
    await stuck("from-before", null, 1);

    expect((await cleanup(NOW)).outbox_requeued).toBe(3);
    const rows = await db.all<{ dedupe_key: string; status: string; claimed_at: string | null }>("SELECT dedupe_key, status, claimed_at FROM outbox ORDER BY id");
    expect(rows.map((r) => [r.dedupe_key, r.status])).toEqual([
      ["killed-mid-send", "pending"],
      ["still-sending", "sending"],
      ["third-try", "failed"],
      ["from-before", "pending"],
    ]);
    expect(rows[0].claimed_at).toBeNull();
  });

  it("the voice clip lifetime follows CLEANUP_AFTER_MINUTES; fixed phrases never expire", () => {
    const reply = "Ram Prasad vs Shyam Lal: next date 11 December.";
    expect(clipExpiry(reply, "en", NOW)).toBe(new Date(NOW.getTime() + 15 * MIN).toISOString());
    process.env.CLEANUP_AFTER_MINUTES = "60";
    reloadConfig();
    expect(clipExpiry(reply, "en", NOW)).toBe(new Date(NOW.getTime() + 60 * MIN).toISOString());
    expect(clipExpiry(phrases("hi").greet, "hi", NOW)).toBeNull();
  });

  it("fixed phrases are recognised in every language, one-off replies are not", () => {
    expect(isFixedPhrase(phrases("hi").greet, "hi")).toBe(true);
    expect(isFixedPhrase(`  ${phrases("ta").retry} `, "ta")).toBe(true);
    expect(isFixedPhrase(phrases("hi").next("11 दिसंबर", "पटना सिविल कोर्ट"), "hi")).toBe(false);
  });

  it("an expired clip is not served even before cleanup runs", async () => {
    await audioStore.put("e".repeat(40), bytes, "audio/mpeg", "2000-01-01T00:00:00.000Z");
    expect(await audioStore.has("e".repeat(40))).toBe(false);
    expect(await audioStore.get("e".repeat(40))).toBeUndefined();
  });

  it("clips stored before expiry existed are cleared by migration 5", async () => {
    const { openSqlite, migrate } = await import("@/platform/db");
    const s = openSqlite(":memory:");
    await migrate(s);
    await s.exec("ALTER TABLE audio_cache DROP COLUMN expires_at");
    await s.exec("ALTER TABLE outbox DROP COLUMN claimed_at");
    // Migration 11's columns and table, so the database is as it was at 4.
    for (const c of ["case_diary DROP COLUMN outcome", "case_diary DROP COLUMN no_next", "subscriptions DROP COLUMN owner_id"]) await s.exec(`ALTER TABLE ${c}`);
    await s.exec("DROP TABLE my_cases");
    // Migration 12's column.
    await s.exec("ALTER TABLE assist_requests DROP COLUMN claimed_by");
    await s.run("DELETE FROM schema_migrations WHERE version >= 5");
    for (const t of ["people", "session_links", "link_codes", "case_file", "usage_daily"]) await s.exec(`DROP TABLE ${t}`);
    await s.run("INSERT INTO audio_cache (id, mime, data, created_at) VALUES (?, ?, ?, ?)", "o".repeat(40), "audio/mpeg", new Uint8Array([1]), "2026-12-01T10:00:00.000Z");
    await migrate(s);
    expect(await s.get("SELECT expires_at FROM audio_cache")).toEqual({ expires_at: "2026-12-01T10:00:00.000Z" });
  });
});
