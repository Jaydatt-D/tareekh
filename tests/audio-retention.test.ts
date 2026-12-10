// Voice clips: fixed phrases (the greeting, "please say that again"…) are
// kept and reused; anything else carries someone's case details and is
// deleted after a day.

import { beforeEach, describe, expect, it } from "vitest";
import { phrases } from "@/core/i18n/phrases";
import { AUDIO_KEEP_MS, clipExpiry, isFixedPhrase } from "@/core/speech/fixed-phrases";
import { useMemoryDbForTests } from "@/platform/db";
import { audioStore } from "@/platform/repositories/audio";

const bytes = Buffer.from([1, 2, 3]);

describe("which clips are kept", () => {
  it("fixed phrases are recognised in every language, one-off replies are not", () => {
    expect(isFixedPhrase(phrases("hi").greet, "hi")).toBe(true);
    expect(isFixedPhrase(`  ${phrases("ta").retry} `, "ta")).toBe(true);
    expect(isFixedPhrase(phrases("hi").next("11 दिसंबर", "पटना सिविल कोर्ट"), "hi")).toBe(false);
    expect(isFixedPhrase("Your next date is 11 December at Patna civil court.", "en")).toBe(false);
  });

  it("fixed phrases never expire; everything else expires after one day", () => {
    const now = new Date("2026-12-10T10:00:00.000Z");
    expect(AUDIO_KEEP_MS).toBe(24 * 60 * 60 * 1000);
    expect(clipExpiry(phrases("hi").greet, "hi", now)).toBeNull();
    expect(clipExpiry("Ram Prasad vs Shyam Lal: next date 11 December.", "en", now)).toBe("2026-12-11T10:00:00.000Z");
  });
});

describe("audio store retention", () => {
  beforeEach(async () => {
    await useMemoryDbForTests();
  });

  it("an expired clip is not served even before cleanup runs", async () => {
    await audioStore.put("a".repeat(40), bytes, "audio/mpeg", "2000-01-01T00:00:00.000Z");
    expect(await audioStore.has("a".repeat(40))).toBe(false);
    expect(await audioStore.get("a".repeat(40))).toBeUndefined();
  });

  it("cleanup deletes expired clips only; kept clips stay whatever the voice settings", async () => {
    await audioStore.put("t".repeat(40), bytes, "audio/mpeg", "2026-12-11T10:00:00.000Z"); // one-off, still fresh
    await audioStore.put("e".repeat(40), bytes, "audio/mpeg", "2026-12-09T10:00:00.000Z"); // one-off, expired
    await audioStore.put("k".repeat(40), bytes, "audio/mpeg", null); // a fixed phrase
    const now = new Date("2026-12-10T10:00:00.000Z");
    expect(await audioStore.purge(now)).toBe(1);
    const present = await Promise.all(["t", "e", "k"].map((c) => audioStore.has(c.repeat(40), now)));
    expect(present).toEqual([true, false, true]);
  });
});

describe("cleanup job", () => {
  beforeEach(async () => {
    await useMemoryDbForTests();
  });

  it("deletes one-off replies a day after they were made and keeps fixed phrases", async () => {
    const { audioIdFor } = await import("@/adapters");
    const { purgeAudio } = await import("@/services/audio-cleanup");
    const made = new Date("2026-12-10T10:00:00.000Z");
    const greet = phrases("hi").greet;
    const reply = "Ram Prasad vs Shyam Lal: next date 11 December.";
    await audioStore.put(audioIdFor(greet, "hi"), bytes, "audio/mpeg", clipExpiry(greet, "hi", made));
    await audioStore.put(audioIdFor(reply, "en"), bytes, "audio/mpeg", clipExpiry(reply, "en", made));
    expect(await purgeAudio(new Date("2026-12-11T09:59:00.000Z"))).toBe(0);
    expect(await purgeAudio(new Date("2026-12-11T10:00:00.000Z"))).toBe(1);
    expect(await audioStore.has(audioIdFor(greet, "hi"), new Date("2027-01-01T00:00:00.000Z"))).toBe(true);
    expect(await audioStore.has(audioIdFor(reply, "en"), new Date("2026-12-10T11:00:00.000Z"))).toBe(false);
  });

  it("clips stored before expiry existed are cleared by the migration", async () => {
    const { openSqlite, migrate } = await import("@/platform/db");
    const s = openSqlite(":memory:");
    await migrate(s);
    // Back to version 4, with one clip from before.
    await s.exec("ALTER TABLE audio_cache DROP COLUMN expires_at");
    await s.run("DELETE FROM schema_migrations WHERE version = 5");
    await s.run("INSERT INTO audio_cache (id, mime, data, created_at) VALUES (?, ?, ?, ?)", "o".repeat(40), "audio/mpeg", new Uint8Array([1]), "2026-12-01T10:00:00.000Z");
    await migrate(s);
    expect(await s.get("SELECT expires_at FROM audio_cache")).toEqual({ expires_at: "2026-12-01T10:00:00.000Z" });
  });
});
