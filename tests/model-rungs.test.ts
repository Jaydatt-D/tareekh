// More free model rungs (Groq, Gemini, OpenRouter) behind Cloudflare; a rung
// switched off in the console is skipped on every server; and a reply says
// when a backup answered.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { reloadConfig } from "@/platform/config";
import { useMemoryDbForTests } from "@/platform/db";
import { runWithContext, currentContext } from "@/platform/logger";
import { resetRegistryStats, isSwitchedOff, ladderStatus } from "@/platform/registry";
import { LADDER_ORDER, llm } from "@/adapters";
import { resetHostedKeys } from "@/adapters/llm/hosted";
import { cloudflareAccounts } from "@/adapters/llm/cloudflare";
import { providerSwitches, resetSwitchSync } from "@/platform/repositories/provider-switches";
import { fallbackNote } from "@/core/i18n/fallback-words";

const ENV = ["CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_API_TOKEN", "GROQ_API_KEY", "GROQ_API_KEY_2", "GEMINI_API_KEY", "OPENROUTER_API_KEY", "OPENROUTER_MODELS", "GEMINI_MODELS", "ANTHROPIC_API_KEY"];

/** A good "understand" answer, as a model would write it. */
const ANSWER = JSON.stringify({ intent: "case_query", language: "hi", cnr: null, petitioner: null, respondent: null, court: null, district: null, case_type: null, phone: null, confidence: 0.9 });

type Call = { host: string; key: string; body: Record<string, unknown> };
const calls: Call[] = [];
function serve(status: (c: Call) => number) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit) => {
      const headers = (init.headers ?? {}) as Record<string, string>;
      const c = { host: new URL(url).host, key: (headers.Authorization ?? "").replace("Bearer ", ""), body: JSON.parse(String(init.body)) };
      calls.push(c);
      const s = status(c);
      return new Response(s === 200 ? JSON.stringify({ choices: [{ message: { content: ANSWER } }] }) : '{"error":{"message":"nope"}}', { status: s });
    }),
  );
}

beforeEach(async () => {
  for (const k of ENV) delete process.env[k];
  process.env.CLOUDFLARE_ACCOUNT_ID = "acct";
  process.env.CLOUDFLARE_API_TOKEN = "cf-token";
  process.env.GROQ_API_KEY = "groq-key-1";
  process.env.GROQ_API_KEY_2 = "groq-key-2";
  process.env.GEMINI_API_KEY = "gemini-key";
  process.env.OPENROUTER_API_KEY = "or-key";
  reloadConfig();
  await useMemoryDbForTests();
  resetRegistryStats();
  resetHostedKeys();
  cloudflareAccounts.reset();
  resetSwitchSync();
  calls.length = 0;
});
afterEach(() => {
  for (const k of ENV) delete process.env[k];
  reloadConfig();
  vi.unstubAllGlobals();
});

const understand = () => runWithContext({ requestId: "t" }, async () => ({ out: await llm.understand("agli tareekh kab hai", { stage: "idle", lang: "hi" }), fallbacks: currentContext()?.fallbacks }));

describe("model rungs", () => {
  it("lists Groq, Gemini and OpenRouter after Cloudflare and before Claude and the rules", () => {
    expect(LADDER_ORDER.llm).toEqual(["cloudflare", "groq", "gemini", "openrouter", "anthropic", "rules"]);
  });

  it("Cloudflare answers first when it can, and no backup is noted", async () => {
    serve(() => 200);
    const { out, fallbacks } = await understand();
    expect(out?.provider).toBe("cloudflare");
    expect(fallbacks ?? []).toEqual([]);
  });

  it("when Cloudflare fails, Groq answers, with gpt-oss thinking kept low", async () => {
    serve((c) => (c.host.includes("cloudflare") ? 500 : 200));
    const { out, fallbacks } = await understand();
    expect(out?.provider).toBe("groq");
    const groqCall = calls.find((c) => c.host === "api.groq.com")!;
    expect(groqCall.body.model).toBe("openai/gpt-oss-120b");
    expect(groqCall.body.reasoning_effort).toBe("low");
    expect(fallbacks).toEqual([{ capability: "llm", provider: "groq", passed: ["cloudflare"] }]);
  });

  it("a refused Groq key goes straight to the next key in the same call", async () => {
    serve((c) => (c.host.includes("cloudflare") ? 500 : c.key === "groq-key-1" ? 401 : 200));
    const { out } = await understand();
    expect(out?.provider).toBe("groq");
    expect(calls.filter((c) => c.host === "api.groq.com").map((c) => c.key).slice(0, 2)).toEqual(["groq-key-1", "groq-key-2"]);
  });

  it("then Gemini, through its OpenAI-compatible address", async () => {
    serve((c) => (c.host.includes("cloudflare") || c.host === "api.groq.com" ? 500 : 200));
    const { out } = await understand();
    expect(out?.provider).toBe("gemini");
    expect(calls.find((c) => c.host === "generativelanguage.googleapis.com")?.body.model).toBe("gemini-flash-latest");
  });

  it("OpenRouter only ever asks free models", async () => {
    process.env.OPENROUTER_MODELS = "anthropic/claude-opus,meta-llama/llama-3.3-70b-instruct:free";
    reloadConfig();
    serve((c) => (c.host === "openrouter.ai" ? 200 : 500));
    const { out } = await understand();
    expect(out?.provider).toBe("openrouter");
    const asked = calls.filter((c) => c.host === "openrouter.ai").map((c) => c.body.model);
    expect(asked).not.toContain("anthropic/claude-opus");
    expect(asked).toContain("meta-llama/llama-3.3-70b-instruct:free");
  });

  it("with every model down, the rules floor is noted as the backup", async () => {
    serve(() => 500);
    const { out, fallbacks } = await understand();
    expect(out).toBeNull();
    expect(fallbacks?.[0]).toMatchObject({ capability: "llm", provider: null });
    expect(fallbackNote(fallbacks, "en")?.text).toBe("Answered by a backup: Tareekh's own rules");
  });
});

describe("switching a rung off in the console", () => {
  it("skips it on the next call, notes the backup, and comes back when switched on", async () => {
    serve(() => 200);
    await providerSwitches.set("llm", "cloudflare", false);
    expect(isSwitchedOff("llm", "cloudflare")).toBe(true);
    expect(ladderStatus().llm.find((p) => p.id === "cloudflare")?.state).toBe("switched_off");

    const off = await understand();
    expect(off.out?.provider).toBe("groq");
    expect(calls.some((c) => c.host.includes("cloudflare"))).toBe(false);
    const note = fallbackNote(off.fallbacks, "hi");
    expect(note?.text).toContain("Groq");
    expect(note?.detail).toContain("Workers AI");

    await providerSwitches.set("llm", "cloudflare", true);
    expect((await understand()).out?.provider).toBe("cloudflare");
  });

  it("is kept in the database, so another server picks it up", async () => {
    await providerSwitches.set("llm", "groq", false);
    resetRegistryStats(); // this server forgets
    expect(isSwitchedOff("llm", "groq")).toBe(false);
    resetSwitchSync();
    serve(() => 200);
    await understand(); // the next call reads the switches again
    expect(isSwitchedOff("llm", "groq")).toBe(true);
    expect(await providerSwitches.list()).toMatchObject([{ capability: "llm", id: "groq" }]);
  });

  it("only paid rungs can be switched off", () => {
    const llmList = ladderStatus().llm;
    expect(llmList.find((p) => p.id === "rules")?.switchable).toBe(false);
    expect(llmList.find((p) => p.id === "groq")?.switchable).toBe(true);
  });
});

describe("the note under a reply", () => {
  it("says nothing when the first rung answered", () => {
    expect(fallbackNote(undefined, "en")).toBeNull();
    expect(fallbackNote([{ capability: "tts", provider: "elevenlabs", passed: ["sarvam"] }], "en")).toBeNull();
  });
  it("names a saved copy of the court record in the person's language", () => {
    expect(fallbackNote([{ capability: "courts", provider: "cache", passed: ["firecrawl"] }], "hi")).toEqual({ text: "बैकअप से जवाब: सहेजी हुई कॉपी", detail: "eCourts (Firecrawl) ने जवाब नहीं दिया" });
  });
});
