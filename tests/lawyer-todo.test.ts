// The lawyer's to-do: an item done is off the list (and its page says so).
import { describe, expect, it } from "vitest";
import { hearingReminder, istDay, nudgedToday } from "@/services/lawyer-todo";

const today = "2026-12-13";
const msg = (o: Partial<{ linkId: number; kind: string; sendOn: string; createdAt: string }>) => ({ linkId: 1, kind: "reminder", sendOn: today, createdAt: "2026-12-13T05:00:00.000Z", ...o });

describe("hearing tomorrow: send a reminder", () => {
  it("is done by a reminder shown today or tomorrow, before the hearing", () => {
    expect(hearingReminder(1, "2026-12-14", [msg({})], today)).toBeTruthy();
    expect(hearingReminder(1, "2026-12-14", [msg({ sendOn: "2026-12-14" })], today)).toBeTruthy();
  });
  it("not by a note, another client's reminder, an old one, or one after the hearing", () => {
    expect(hearingReminder(1, "2026-12-14", [msg({ kind: "note" })], today)).toBeUndefined();
    expect(hearingReminder(1, "2026-12-14", [msg({ linkId: 2 })], today)).toBeUndefined();
    expect(hearingReminder(1, "2026-12-14", [msg({ sendOn: "2026-12-10" })], today)).toBeUndefined();
    expect(hearingReminder(1, "2026-12-14", [msg({ sendOn: "2026-12-15" })], today)).toBeUndefined();
    expect(hearingReminder(1, undefined, [msg({})], today)).toBeUndefined();
  });
});

describe("not answered / not opened: remind them", () => {
  const since = "2026-12-10T06:00:00.000Z";
  it("is done for today by anything sent since, today", () => {
    expect(nudgedToday(1, since, [msg({})], today)).toBeTruthy();
    expect(nudgedToday(1, since, [msg({ kind: "note" })], today)).toBeTruthy();
  });
  it("comes back the next day, and an older message doesn't count", () => {
    expect(nudgedToday(1, since, [msg({ createdAt: "2026-12-12T05:00:00.000Z" })], today)).toBeUndefined();
    expect(nudgedToday(1, since, [msg({ createdAt: "2026-12-09T05:00:00.000Z" })], today)).toBeUndefined();
    expect(nudgedToday(2, since, [msg({})], today)).toBeUndefined();
  });
  it("counts the day in India: 11 pm UTC on the 12th is the 13th there", () => {
    expect(istDay("2026-12-12T23:00:00.000Z")).toBe("2026-12-13");
    expect(nudgedToday(1, since, [msg({ createdAt: "2026-12-12T23:00:00.000Z" })], today)).toBeTruthy();
  });
});
