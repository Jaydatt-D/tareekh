// Call 1: the model hears the message with the recent chat and the open
// case's facts, and returns what the person wants plus a reply in its own words.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { llm } from "@/adapters";
import { reloadConfig } from "@/platform/config";
import { resetRegistryStats } from "@/platform/registry";

const INPUT = {
  text: "i want to update this case, judge has favoured in my end and i have won the case",
  stage: "idle",
  lang: "en" as const,
  langPinned: false,
  history: [
    { who: "tareekh" as const, text: "Your next date is 13 December, at Patna civil court." },
    { who: "person" as const, text: "ok thanks" },
  ],
  facts: [{ key: "next_date", spoken: "13 December 2026" }],
  examples: ["Hello, I'm Tareekh."],
};

const said = (o: object) => ({ intent: "other", language: "en", cnr: null, petitioner: null, respondent: null, court: null, district: null, case_type: null, phone: null, switch_to: null, confidence: 0.9, ...o });
const ok = (content: string) => new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 });

function stub(...replies: Response[]) {
  const fn = vi.fn(async () => replies.shift() ?? new Response("{}", { status: 500 }));
  vi.stubGlobal("fetch", fn);
  return fn;
}

beforeEach(() => {
  for (const k of Object.keys(process.env)) if (/^CLOUDFLARE_|^ANTHROPIC_/.test(k)) delete process.env[k];
  process.env.CLOUDFLARE_ACCOUNT_ID = "acc123";
  process.env.CLOUDFLARE_API_TOKEN = "cf-token";
  reloadConfig();
  resetRegistryStats();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("converse", () => {
  it("sends the case facts, the recent chat and the new message", async () => {
    const fn = stub(ok(JSON.stringify(said({ intent: "update_case", reply: "Congratulations!", guidance: false }))));
    await llm.converse(INPUT);
    const body = JSON.parse((fn.mock.calls[0] as unknown as [string, { body: string }])[1].body);
    const all = body.messages.map((m: { content: string }) => m.content).join("\n");
    expect(all).toContain("13 December 2026");
    expect(all).toContain("Tareekh: Your next date is 13 December");
    expect(all).toContain("Person: ok thanks");
    expect(all).toContain("i have won the case");
  });

  it("returns what they want and the model's reply", async () => {
    stub(ok(JSON.stringify(said({ intent: "update_case", language: "hi", reply: "बहुत बधाई हो!", guidance: false }))));
    const out = await llm.converse(INPUT);
    expect(out).toMatchObject({ intent: "update_case", reply: "बहुत बधाई हो!", guidance: false, by: "llm", lang: "hi" });
  });

  it("reads an answer wrapped in a code fence", async () => {
    stub(ok("```json\n" + JSON.stringify(said({ intent: "advice", reply: "Usually…", guidance: true })) + "\n```"));
    expect(await llm.converse(INPUT)).toMatchObject({ intent: "advice", guidance: true });
  });

  it("tries again once after a passing failure, then gives up", async () => {
    stub(new Response('{"errors":[{"code":10000}]}', { status: 401 }), ok(JSON.stringify(said({ intent: "greet", reply: "Hi!" }))));
    expect(await llm.converse(INPUT)).toMatchObject({ intent: "greet", reply: "Hi!" });
    stub(new Response("{}", { status: 500 }), new Response("{}", { status: 500 }));
    expect(await llm.converse(INPUT)).toBeNull();
  });

  it("an answer without a reply still counts (the template answers instead)", async () => {
    stub(ok(JSON.stringify(said({ intent: "ask_next_date" }))));
    const out = await llm.converse(INPUT);
    expect(out?.intent).toBe("ask_next_date");
    expect(out?.reply).toBeUndefined();
    expect(out?.guidance).toBe(false);
  });
});

describe("script", () => {
  it("tells the model to answer Roman Hindi in Roman letters", async () => {
    const { scriptLine } = await import("@/adapters/llm/jobs");
    expect(scriptLine("agli tareekh kab hai", "hi")).toContain("Roman letters");
    expect(scriptLine("अगली तारीख कब है", "hi")).not.toContain("Roman letters");
    expect(scriptLine("when is it", "en")).toBe("");
  });
});
