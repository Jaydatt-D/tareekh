// A photo of a paper leads where saying or typing the same details does:
// the same case found and confirmed, the same reminder offer, the same
// read-back before an unknown case is added, and the same volunteer offer
// after two misses. The models are stubbed: no API is called.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { llm } from "@/adapters";
import { sampleCases } from "@/adapters/courts/sample-data";
import { reloadConfig } from "@/platform/config";
import { useMemoryDbForTests } from "@/platform/db";
import { caseFile } from "@/platform/repositories/case-file";
import { sessions } from "@/platform/repositories/sessions";
import { runTurn } from "@/services/turn-service";

let n = 0;
beforeEach(async () => {
  for (const k of Object.keys(process.env)) if (/_API_KEY$|^TELEGRAM_|^ECOURTS_/.test(k)) delete process.env[k];
  reloadConfig();
  await useMemoryDbForTests();
  vi.restoreAllMocks();
  vi.spyOn(llm, "available").mockReturnValue(true);
  vi.spyOn(llm, "converse").mockResolvedValue(null as never);
  vi.spyOn(llm, "speak").mockResolvedValue(null as never);
  vi.spyOn(llm, "explain").mockResolvedValue(null as never);
});

const known = () => sampleCases().find((c) => c.petitioners[0].name === "Ram Prasad")!;
type Step = { text: string } | { paper: object };
/** Each step's reply kind, stage, open case and how many cases are in their case file. */
async function walk(sid: string, steps: Step[]): Promise<string[]> {
  const seen: string[] = [];
  for (const step of steps) {
    let r;
    if ("paper" in step) {
      vi.spyOn(llm, "readNotice").mockResolvedValue({ legible: true, lang: "en", check: "agreed", ...step.paper } as never);
      r = await runTurn({ sessionId: sid, channel: "web", image: { data: Buffer.from(`paper-${n++}`), mediaType: "image/jpeg" }, lang: "en" });
    } else {
      r = await runTurn({ sessionId: sid, channel: "web", text: step.text, source: "typed", lang: "en" });
    }
    const s = await sessions.get(sid);
    seen.push(`${r.kind}|${s?.stage}|${s?.lastCnr ?? "-"}|${(await caseFile.list(sid)).length}`);
  }
  return seen;
}

describe("a photo does what words do", () => {
  it("a known case by CNR: confirmed, opened, reminder offered", async () => {
    const c = known();
    const said = await walk("par-t1", [{ text: c.cnr }, { text: "yes" }, { text: "yes" }]);
    const seen = await walk("par-p1", [{ paper: { kind: "notice", cnr: c.cnr, petitioner: c.petitioners[0].name, respondent: c.respondents[0].name } }, { text: "yes" }, { text: "yes" }]);
    expect(seen).toEqual(said);
  });

  it("a known case by names", async () => {
    const c = known();
    const said = await walk("par-t2", [{ text: `${c.petitioners[0].name} vs ${c.respondents[0].name}` }, { text: "yes" }]);
    const seen = await walk("par-p2", [{ paper: { kind: "notice", petitioner: c.petitioners[0].name, respondent: c.respondents[0].name } }, { text: "yes" }]);
    expect(seen).toEqual(said);
  });

  it("an unknown case: read back, added to their cases only after a yes", async () => {
    const said = await walk("par-t3", [{ text: "Zoya Fernandes vs Iqbal Qureshi" }, { text: "yes" }]);
    const seen = await walk("par-p3", [{ paper: { kind: "notice", petitioner: "Zoya Fernandes", respondent: "Iqbal Qureshi" } }, { text: "yes" }]);
    expect(seen.map((x) => x.split("|").slice(1).join("|"))).toEqual(said.map((x) => x.split("|").slice(1).join("|")));
    expect(seen[0]).toMatch(/^keep_offer\|keep_offer\|-\|0$/);
    expect(seen[1]).toMatch(/^case_saved\|idle\|PAPER-\w+\|1$/);
  });

  it("an unknown case and a no: nothing is added", async () => {
    const said = await walk("par-t4", [{ text: "Zoya Fernandes vs Iqbal Qureshi" }, { text: "no" }]);
    const seen = await walk("par-p4", [{ paper: { kind: "notice", petitioner: "Zoya Fernandes", respondent: "Iqbal Qureshi" } }, { text: "no" }]);
    expect(seen).toEqual(said);
  });

  it("an unknown paper while a case is open: asked first, the open case stays open", async () => {
    const c = known();
    const seen = await walk("par-p5", [{ text: c.cnr }, { text: "yes" }, { paper: { kind: "notice", petitioner: "Zoya Fernandes", respondent: "Iqbal Qureshi" } }]);
    // Nothing added yet: the case file is as it was before the photo.
    expect(seen[2]).toBe(`keep_offer|keep_offer|${c.cnr}|${seen[1].split("|")[3]}`);
  });

  it("nothing to go on twice: a volunteer is offered", async () => {
    const said = await walk("par-t6", [{ text: "Xyzzy Qwerty" }, { text: "Plugh Frobozz" }]);
    const seen = await walk("par-p6", [{ paper: { kind: "notice", court: "Civil Court, Gaya" } }, { paper: { kind: "notice", court: "Civil Court, Gaya" } }]);
    expect(seen.at(-1)?.split("|").slice(0, 2)).toEqual(["assist_offer", "assist_offer"]);
    expect(said.at(-1)?.split("|").slice(0, 2)).toEqual(["assist_offer", "assist_offer"]);
  });
});
