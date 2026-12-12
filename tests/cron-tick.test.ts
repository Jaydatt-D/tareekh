// The tick: Supabase (pg_cron) calls /api/cron/tick every minute with the
// secret; it sends due reminders, cleans up, and refreshes tracked cases at
// most once per WATCH_INTERVAL_MINUTES.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const watched = vi.hoisted(() => ({ runs: 0 }));
vi.mock("@/services/watch-service", () => ({ runCaseWatch: async () => void watched.runs++ }));

import { sampleCases } from "@/adapters/courts/sample-data";
import { reloadConfig } from "@/platform/config";
import { store, useMemoryDbForTests } from "@/platform/db";
import { outbox } from "@/platform/repositories/outbox";
import { outboxService } from "@/services/outbox-service";
import { GET as tickRoute } from "@/app/api/cron/tick/route";
import { tick } from "@/services/tick";

const saved = { ...process.env };
const call = (auth?: string) => tickRoute(new Request("http://x/api/cron/tick", { headers: auth ? { Authorization: auth } : {} }));

beforeEach(async () => {
  for (const k of Object.keys(process.env)) if (/_API_KEY$|^TWILIO_|^TELEGRAM_|^CRON_|^CASE_WATCH_/.test(k)) delete process.env[k];
  reloadConfig();
  await useMemoryDbForTests();
  watched.runs = 0;
});
afterEach(() => {
  process.env = { ...saved };
  reloadConfig();
});

describe("cron tick route", () => {
  it("is not there without CRON_SECRET", async () => {
    expect((await call("Bearer anything")).status).toBe(404);
  });

  it("refuses a wrong or missing secret", async () => {
    process.env.CRON_SECRET = "s3cret-value-for-tests";
    reloadConfig();
    expect((await call()).status).toBe(401);
    expect((await call("Bearer wrong")).status).toBe(401);
    expect((await call("s3cret-value-for-tests")).status).toBe(401);
  });

  it("with the secret, sends a due reminder and runs cleanup", async () => {
    process.env.CRON_SECRET = "s3cret-value-for-tests";
    reloadConfig();
    const record = sampleCases().find((c) => c.cnr === "BRPT010012342023")!;
    await outboxService.subscribe(record, "+919800000001", "whatsapp", "hi");
    await (await store()).run("UPDATE outbox SET scheduled_for = ?", new Date(Date.now() - 60_000).toISOString());
    const res = await call("Bearer s3cret-value-for-tests");
    expect(res.status).toBe(200);
    const body = (await res.json()) as { sent: number; cleaned: Record<string, number>; errors: string[] };
    expect(body.sent).toBeGreaterThan(0);
    expect(body.cleaned).toHaveProperty("audio");
    expect(body.errors).toEqual([]);
    expect((await outbox.list({ status: "pending" })).length).toBe(0);
  });
});

describe("tick", () => {
  it("leaves Case Watch to the console button unless CASE_WATCH_AUTO is on", async () => {
    delete process.env.CASE_WATCH_AUTO;
    reloadConfig();
    const r = await tick();
    expect(r.watched).toBe(false);
    expect(watched.runs).toBe(0);
    expect(r.errors).toEqual([]);
  });

  it("with CASE_WATCH_AUTO=true, refreshes tracked cases at most once per interval", async () => {
    process.env.CASE_WATCH_AUTO = "true";
    reloadConfig();
    const t0 = new Date();
    expect((await tick(t0)).watched).toBe(true);
    expect((await tick(new Date(t0.getTime() + 60_000))).watched).toBe(false);
    expect(watched.runs).toBe(1);
  });

  it("one step failing doesn't stop the others", async () => {
    vi.spyOn(outboxService, "dispatchDue").mockRejectedValueOnce(new Error("boom"));
    const r = await tick();
    expect(r.errors).toEqual(["outbox"]);
    expect(r.cleaned).toHaveProperty("audio");
  });
});
