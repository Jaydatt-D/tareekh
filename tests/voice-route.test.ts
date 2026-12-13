// The words the app says by itself get the same human voice as chat replies,
// for someone signed in (a person or a lawyer), and nobody else.

import crypto from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { speech } from "@/adapters";
import { reloadConfig } from "@/platform/config";
import { useMemoryDbForTests } from "@/platform/db";
import { LAWYER_COOKIE, lawyerAccounts } from "@/services/lawyer-service";
import { signedIn } from "./support/sign-in";

const ask = async (body: unknown, cookie?: string) => {
  const { POST } = await import("@/app/api/v1/voice/route");
  return POST(new Request("http://x/api/v1/voice", { method: "POST", headers: cookie ? { cookie } : {}, body: JSON.stringify(body) }), {} as never);
};

beforeEach(async () => {
  reloadConfig();
  await useMemoryDbForTests();
  (globalThis as { __tareekhBuckets?: Map<string, unknown> }).__tareekhBuckets?.clear();
});
afterEach(() => vi.restoreAllMocks());

describe("a human voice for the app's own words", () => {
  it("is only for someone signed in", async () => {
    expect((await ask({ text: "Done.", lang: "en" })).status).toBe(401);
  });

  it("gives a signed-in person the clip in their language", async () => {
    const made = vi.spyOn(speech, "synthesize").mockResolvedValue({ url: "/api/v1/audio/abc", provider: "sarvam" } as never);
    const { cookie } = await signedIn("voice01");
    const res = await ask({ text: "यह पेज पढ़कर सुनाओ", lang: "hi" }, cookie);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ url: "/api/v1/audio/abc" });
    expect(made).toHaveBeenCalledWith("यह पेज पढ़कर सुनाओ", "hi");
  });

  it("gives a lawyer the clip for the voice-note preview", async () => {
    vi.spyOn(speech, "synthesize").mockResolvedValue({ url: "/api/v1/audio/def", provider: "sarvam" } as never);
    const l = await lawyerAccounts.create({ name: "Adv. Voice", enrolment: `V/${crypto.randomInt(1e6)}/2020` });
    const { code } = await lawyerAccounts.invite(l.id);
    await lawyerAccounts.join(code, "a-long-password");
    const token = await lawyerAccounts.signIn(l.enrolment, "a-long-password");
    const res = await ask({ text: "Bring your Aadhaar.", lang: "en" }, `${LAWYER_COOKIE}=${token}`);
    expect(await res.json()).toEqual({ url: "/api/v1/audio/def" });
  });

  it("no paid voice: null, so the browser speaks", async () => {
    vi.spyOn(speech, "synthesize").mockResolvedValue(null);
    const { cookie } = await signedIn("voice02");
    expect(await (await ask({ text: "Done.", lang: "en" }, cookie)).json()).toEqual({ url: null });
  });

  it("refuses an unknown language, empty or overlong text", async () => {
    const { cookie } = await signedIn("voice03");
    expect((await ask({ text: "Done.", lang: "xx" }, cookie)).status).toBe(400);
    expect((await ask({ text: " ", lang: "en" }, cookie)).status).toBe(400);
    expect((await ask({ text: "a".repeat(2001), lang: "en" }, cookie)).status).toBe(400);
  });
});
