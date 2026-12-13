// The case page's "What this case is about" (only what the record says),
// "In your words" (saved per person, private) and the save route.

import { beforeEach, describe, expect, it } from "vitest";
import { PUT } from "@/app/api/v1/cases/[cnr]/story/route";
import { sampleCases } from "@/adapters/courts/sample-data";
import { aboutCase, actsLine } from "@/core/grounding/case-about";
import { ABOUT_WORDS } from "@/core/i18n/about-words";
import { LANG_CODES, type CaseRecord } from "@/core/domain/types";
import { reloadConfig } from "@/platform/config";
import { useMemoryDbForTests } from "@/platform/db";
import { caseStories } from "@/platform/repositories/case-stories";
import { signedIn } from "./support/sign-in";

const CNR = "BRPT010012342023";
const record = (): CaseRecord => sampleCases().find((c) => c.cnr === CNR)!;

beforeEach(async () => {
  reloadConfig();
  await useMemoryDbForTests();
});

describe("what this case is about", () => {
  it("says who brought it against whom, the kind of case, the law and how far it has come", () => {
    const lines = aboutCase(record(), "en");
    expect(lines[0]).toMatch(/^Ram Prasad brought this case against Shyam Lal, in /);
    expect(lines.join(" ")).toContain(ABOUT_WORDS.en.family.civil);
    expect(lines.join(" ")).toContain("Code of Civil Procedure Order XXXIX Rules 1 & 2");
    expect(lines.join(" ")).toMatch(/hearings? so far/);
  });

  it("leaves out what the record doesn't say, and the step when the page shows it", () => {
    const r = { ...record(), acts: undefined, filedOn: undefined, hearings: [], caseType: { label: "", family: "other" as const } };
    const lines = aboutCase(r, "en", { stage: false });
    expect(lines.join(" ")).not.toMatch(/law it is filed under|filed on|hearing|Right now/);
    expect(aboutCase(r, "en", { own: true }).at(-1)).toBe(ABOUT_WORDS.en.added);
  });

  it("works in every language", () => {
    for (const lang of LANG_CODES) expect(aboutCase(record(), lang).length).toBeGreaterThan(2);
  });

  it("groups sections under their act", () => {
    expect(actsLine({ ...record(), acts: [{ act: "IPC", section: "420" }, { act: "IPC", section: "406" }, { act: "NI Act", section: "138" }] })).toBe("IPC 420, 406; NI Act 138");
  });
});

describe("in your words", () => {
  const put = (cnr: string, body: unknown, cookie?: string) =>
    PUT(new Request(`http://x/api/v1/cases/${cnr}/story`, { method: "PUT", body: JSON.stringify(body), headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) } }), { params: Promise.resolve({ cnr }) });

  it("saves it for that person only, and empty removes it", async () => {
    const a = await signedIn("story-a");
    const b = await signedIn("story-b");
    const res = await put(CNR, { text: "  My brother sold our land.  " }, a.cookie);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ text: "My brother sold our land." });
    expect(await caseStories.get(a.owner, CNR)).toBe("My brother sold our land.");
    expect(await caseStories.get(b.owner, CNR)).toBeUndefined();
    await put(CNR, { text: "" }, a.cookie);
    expect(await caseStories.get(a.owner, CNR)).toBeUndefined();
  });

  it("needs a sign-in and a real case id", async () => {
    expect((await put(CNR, { text: "x" })).status).toBe(401);
    const a = await signedIn("story-c");
    expect((await put("NOTACASE", { text: "x" }, a.cookie)).status).toBe(400);
    expect((await put(CNR, { nope: 1 }, a.cookie)).status).toBe(400);
  });
});
