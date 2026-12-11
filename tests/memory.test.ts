// Tareekh keeps the last few messages of a conversation, so the model can
// follow it ("what about the other one?"), without keeping everything.

import { beforeEach, describe, expect, it } from "vitest";
import { recent, remember } from "@/core/dialogue/memory";
import type { Session } from "@/core/domain/types";
import { reloadConfig } from "@/platform/config";
import { useMemoryDbForTests } from "@/platform/db";
import { sessions } from "@/platform/repositories/sessions";
import { runTurn } from "@/services/turn-service";

const blank = () => ({ id: "m", channel: "web", lang: "en", langPinned: false, stage: "idle", failures: 0, misses: 0, turnCount: 0, createdAt: "", updatedAt: "" }) as Session;

describe("remember", () => {
  it("keeps only the last 8 messages", () => {
    const s = blank();
    for (let i = 0; i < 11; i++) remember(s, i % 2 ? "tareekh" : "person", `message ${i}`);
    expect(recent(s)).toHaveLength(8);
    expect(recent(s)[0].text).toBe("message 3");
    expect(recent(s)[7].text).toBe("message 10");
  });

  it("trims each message to 300 characters and skips empty ones", () => {
    const s = blank();
    remember(s, "person", "x".repeat(500));
    remember(s, "tareekh", "");
    remember(s, "person", "   ");
    expect(recent(s)).toEqual([{ who: "person", text: "x".repeat(300) }]);
  });
});

describe("a conversation is remembered", () => {
  beforeEach(async () => {
    for (const k of Object.keys(process.env)) if (/_API_KEY$|^CLOUDFLARE_/.test(k)) delete process.env[k];
    reloadConfig();
    await useMemoryDbForTests();
  });

  it("stores what the person said and what Tareekh answered, in order", async () => {
    const a = await runTurn({ sessionId: "memory-0001", channel: "web", text: "Ram Prasad versus Shyam Lal, Patna", lang: "en" });
    const b = await runTurn({ sessionId: "memory-0001", channel: "web", action: "yes" });
    const h = recent((await sessions.get("memory-0001"))!);
    expect(h.map((m) => m.who)).toEqual(["person", "tareekh", "tareekh"]);
    expect(h[0].text).toBe("Ram Prasad versus Shyam Lal, Patna");
    expect(h[1].text).toBe(a.text.slice(0, 300));
    expect(h[2].text).toBe(b.text.slice(0, 300));
  });
});
