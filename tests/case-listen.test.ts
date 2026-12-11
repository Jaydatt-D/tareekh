// The case page's Listen button: opening a case page makes no paid clip;
// the clip is made only when Listen is tapped, from the case's own summary
// (never from text the browser sends), and a stored clip is reused for free.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { audioIdFor, speech } from "@/adapters";
import { reloadConfig } from "@/platform/config";
import { useMemoryDbForTests } from "@/platform/db";
import CasePage from "@/app/(app)/case/[cnr]/page";
import { POST as caseSpeak } from "@/app/api/v1/cases/[cnr]/speak/route";

const saved = { ...process.env };
let made: string[] = [];

beforeEach(async () => {
  for (const k of Object.keys(process.env)) if (/_API_KEY$|^TWILIO_|^TELEGRAM_/.test(k)) delete process.env[k];
  reloadConfig();
  await useMemoryDbForTests();
  made = [];
  vi.spyOn(speech, "serverTtsAvailable").mockReturnValue(true);
  vi.spyOn(speech, "synthesize").mockImplementation(async (text, lang) => {
    made.push(text);
    const id = audioIdFor(text, lang);
    return { id, url: `/api/audio/${id}`, provider: "sarvam", cached: false, ms: 5 };
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  process.env = { ...saved };
  reloadConfig();
});

const post = (cnr: string, body: unknown) =>
  caseSpeak(new Request(`http://localhost/api/v1/cases/${cnr}/speak`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }), {
    params: Promise.resolve({ cnr }),
  });

describe("case page Listen", () => {
  it("opening a case page makes no paid clip", async () => {
    await CasePage({ params: Promise.resolve({ cnr: "BRPT010012342023" }), searchParams: Promise.resolve({ lang: "en" }) });
    expect(made).toEqual([]);
  });

  it("tapping Listen makes the clip of the case's own summary", async () => {
    const res = await post("BRPT010012342023", { lang: "en", text: "say something else entirely" });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { url: string | null };
    expect(body.url).toMatch(/^\/api\/audio\/[a-f0-9]{40}$/);
    expect(made).toHaveLength(1);
    expect(made[0]).not.toContain("say something else entirely");
    expect(made[0]).toMatch(/Patna/);
  });

  it("an unknown or malformed case makes no clip", async () => {
    expect((await post("NOTACNR", { lang: "en" })).status).toBeGreaterThanOrEqual(400);
    expect((await post("BRPT019999992023", { lang: "en" })).status).toBe(404);
    expect(made).toEqual([]);
  });
});
