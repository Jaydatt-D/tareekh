// A CNR that is someone else's case (a misread or mistyped digit) is never
// taken as the person's: not when adding a case, not from a photo, and the
// chat does not keep offering a case they said is not theirs.

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { fixNoticeReading, NoticeSchema } from "@/adapters/llm/jobs";
import { CNR_WORDS } from "@/core/i18n/cnr-words";
import { partiesAgree } from "@/core/resolve/parties-agree";
import { reloadConfig } from "@/platform/config";
import { useMemoryDbForTests } from "@/platform/db";
import { caseFile } from "@/platform/repositories/case-file";
import { caseService } from "@/services/case-service";
import { registerCase } from "@/services/case-updates";
import { runTurn } from "@/services/turn-service";
import { signedIn } from "./support/sign-in";

// A demo case: Ram Prasad vs Shyam Lal, Patna.
const RAM = "BRPT010012342023";
const saved = { ...process.env };

beforeEach(async () => {
  reloadConfig();
  await useMemoryDbForTests();
  (globalThis as { __tareekhBuckets?: Map<string, unknown> }).__tareekhBuckets?.clear();
});
afterEach(() => {
  process.env = { ...saved };
  reloadConfig();
});

describe("reading a photo as small models write it", () => {
  it("fits wrappers, language names and loose kinds instead of refusing the reading", () => {
    const fixed = fixNoticeReading({ result: { language: "English", kind: "Court Notice", cnr: "MHPU020012342024", petitioner: "Asha Rani", respondent: "Mohan Lal", court: "Civil Court Pune" } });
    const parsed = NoticeSchema.safeParse(fixed);
    expect(parsed.success).toBe(true);
    expect(parsed.data).toMatchObject({ legible: true, language: "en", kind: "notice", cnr: "MHPU020012342024", petitioner: "Asha Rani", order_text: null });
    expect(NoticeSchema.parse(fixNoticeReading({ legible: "yes", language: "hi", kind: "ORDER", order_text: "Next date 20.01.2027" }))).toMatchObject({ legible: true, kind: "order", language: "hi" });
  });

  it("nothing read stays nothing read: no names made up, and not legible", () => {
    const r = NoticeSchema.parse(fixNoticeReading({ language: "Hindi", kind: "unknown", petitioner: "Not visible", respondent: "N/A" }));
    expect(r).toMatchObject({ legible: false, petitioner: null, respondent: null, kind: "other", language: "hi" });
  });
});

describe("do the names agree", () => {
  it("compares names, not the words every case has", async () => {
    const ram = (await caseService.get(RAM))!.record;
    expect(partiesAgree({ petitioner: "Ram Prasad", respondent: "Shyam Lal" }, ram)).toBe(true);
    expect(partiesAgree({ petitioner: "IDFC First Bank Ltd", respondent: "Suresh Kumar and others" }, ram)).toBe(false);
    // Nothing to compare, or another script than the record has: can't tell, so not refused.
    expect(partiesAgree({}, ram)).toBeUndefined();
    expect(partiesAgree({ petitioner: "சுரேஷ்" }, { ...ram, petitioners: [{ name: "Ram Prasad" }], respondents: [{ name: "Shyam Lal" }] })).toBeUndefined();
  });

  it("one name spelt another way, or joined up, is the same name", async () => {
    const ram = (await caseService.get(RAM))!.record;
    const as = (petitioner: string, respondent: string) => ({ ...ram, petitioners: [{ name: petitioner }], respondents: [{ name: respondent }] });
    expect(partiesAgree({ petitioner: "Ramprasad" }, ram)).toBe(true);
    expect(partiesAgree({ petitioner: "Prashad Kumaar" }, as("Prasad Kumar", "Mohan Lal"))).toBe(true);
    expect(partiesAgree({ respondent: "Sunita Chaudhary" }, as("Anil Verma", "Sunitaa Choudhary"))).toBe(true);
    expect(partiesAgree({ petitioner: "रामप्रसाद" }, as("राम प्रसाद", "श्याम लाल"))).toBe(true);
    expect(partiesAgree({ petitioner: "रमेश" }, as("रामेश", "सुरेश"))).toBe(true);
    // Other people are still other people.
    expect(partiesAgree({ petitioner: "Rakesh Verma" }, as("Ramesh Gupta", "Mohan Lal"))).toBe(false);
    expect(partiesAgree({ petitioner: "IDFC First Bank Ltd", respondent: "Suresh Kumar and others" }, ram)).toBe(false);
  });

  it("one shared common name is not the same case: each side must agree", () => {
    const as = (petitioner: string, respondent: string) => ({ petitioners: [{ name: petitioner }], respondents: [{ name: respondent }] }) as never;
    // The finale's demo order: its CNR is a real case of other people, who share only "Kumar".
    expect(partiesAgree({ petitioner: "Ramesh Kumar Sharma", respondent: "Vijay Singh Verma" }, as("Idfc First Bank Ltd", "Gaurav Kumar"))).toBe(false);
    expect(partiesAgree({ petitioner: "Ram Prashad", respondent: "Shyam Lal and others" }, as("Ram Prasad", "Shyam Lal"))).toBe(true);
  });
});

describe("a notice whose CNR is another case, in the chat", () => {
  it.each(["web", "telegram"] as const)("says so and offers to add the notice as printed; yes adds it (%s)", async (channel) => {
    const { llm } = await import("@/adapters");
    const { vi } = await import("vitest");
    vi.spyOn(llm, "available").mockReturnValue(true);
    vi.spyOn(llm, "readNotice").mockResolvedValue({ legible: true, kind: "notice", lang: "en", cnr: RAM, petitioner: "Zoya Fernandes", respondent: "Iqbal Qureshi", court: "Civil Court Pune" } as never);
    const { owner } = await signedIn(`notice-${channel}`);
    const t = await runTurn({ sessionId: owner, channel, image: { data: Buffer.from("fake-jpeg"), mediaType: "image/jpeg" }, lang: "en" });
    vi.restoreAllMocks();
    expect(t.kind).toBe("keep_offer");
    expect(t.confirm).toBeUndefined();
    expect(t.text).toContain("is another case in the court records");
    expect(t.text).toContain("Zoya Fernandes vs Iqbal Qureshi");
    await runTurn({ sessionId: owner, channel, action: "yes", lang: "en" });
    const cases = await caseFile.list(owner);
    expect(cases.map((c) => c.title)).toEqual(["Zoya Fernandes vs Iqbal Qureshi"]);
    expect(cases[0].cnr).toMatch(/^PAPER-/);
  });
});

describe("adding a case whose CNR is another case", () => {
  it("keeps nothing and says which case the CNR is; without the CNR, theirs is added", async () => {
    const { owner, cookie } = await signedIn("mismatch01");
    const { POST } = await import("@/app/api/v1/cases/mine/route");
    const add = (extra: object = {}) =>
      POST(new Request("http://x/api/v1/cases/mine", { method: "POST", headers: { cookie }, body: JSON.stringify({ case: { cnr: RAM, petitioner: "Zoya Fernandes", respondent: "Iqbal Qureshi" }, source: "paper", ...extra }) }), {});
    const refused = await add();
    expect(refused.status).toBe(409);
    expect(await refused.json()).toMatchObject({ problem: "cnr_mismatch", cnr: RAM, courtTitle: expect.stringContaining("Ram Prasad") });
    expect(await caseFile.list(owner)).toEqual([]);
    const kept = await add({ withoutCnr: true });
    expect(kept.status).toBe(200);
    const { cnr } = (await kept.json()) as { cnr: string };
    expect(cnr).toMatch(/^PAPER-/);
    expect((await caseFile.list(owner)).map((c) => c.title)).toEqual(["Zoya Fernandes vs Iqbal Qureshi"]);
  });

  it("the right names with the CNR link to the court record as before", async () => {
    const added = await registerCase("u:mismatch02", { cnr: RAM, petitioner: "Ram Prasad", respondent: "Shyam Lal" }, "paper");
    expect(added).toMatchObject({ cnr: RAM, inCourtRecords: true });
  });
});

describe("the chat, after 'no' to the case a CNR belongs to", () => {
  it("says the number may be wrong, offers to add theirs, and never offers that case again", async () => {
    const { owner } = await signedIn("mismatch03");
    const web = (text?: string, extra: Record<string, unknown> = {}) => runTurn({ sessionId: owner, channel: "web", text, source: "typed", lang: "en", ...extra });
    expect((await web(RAM)).kind).toBe("confirm");
    const no = await web(undefined, { action: "no" });
    expect(no.text).toBe(CNR_WORDS.en.notThisOne);
    // Names that match the case they turned down: not offered again; theirs can be kept.
    const named = await web("Ram Prasad vs Shyam Lal Patna");
    expect(named.kind).not.toBe("confirm");
    expect(named.card?.cnr).not.toBe(RAM);
  });
});

describe("updates told as instructions, in a case's chat", () => {
  it("'mark the case as closed', 'close this case', 'mark it as won' are saved after yes; questions stay questions", async () => {
    const { understandByRules } = await import("@/core/nlu/rules");
    const { draftFromWords } = await import("@/core/diary/parse");
    for (const [said, outcome] of [["mark the case as closed", "decided"], ["close this case", "decided"], ["please mark this case as won", "won"], ["mark it as lost", "lost"], ["केस बंद कर दो", "decided"], ["case band kar do", "decided"]] as const) {
      expect(understandByRules(said, "idle").intent, said).toBe("update_case");
      expect(draftFromWords(said)?.outcome, said).toBe(outcome);
    }
    expect(understandByRules("is the case closed?", "idle").intent).not.toBe("update_case");
    expect(understandByRules("how do I close this case", "idle").intent).not.toBe("update_case");

    const { owner } = await signedIn("closer01");
    const { caseDiary } = await import("@/platform/repositories/case-diary");
    const t = (x: Record<string, unknown>) => runTurn({ sessionId: owner, channel: "web", source: "typed", lang: "en", cnr: RAM, ...x } as never);
    await t({ action: "open_case" });
    expect((await t({ text: "mark the case as closed" })).kind).toBe("diary_confirm");
    expect((await t({ text: "yes" })).kind).toBe("diary_saved");
    expect(await caseDiary.list(owner, RAM)).toEqual([expect.objectContaining({ outcome: "decided" })]);
  });
});
