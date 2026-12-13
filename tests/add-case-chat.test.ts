// "Add a new case" in the chat: asks for what is missing, reads it back, and
// saves it without eCourts. Only "check on eCourts" looks it up.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ADD_WORDS } from "@/core/i18n/add-words";
import { ABOUT_WORDS } from "@/core/i18n/about-words";
import { caseStories } from "@/platform/repositories/case-stories";
import { wantsNewCase, asksLookup } from "@/core/nlu/add-case";
import { reloadConfig } from "@/platform/config";
import { useMemoryDbForTests } from "@/platform/db";
import { caseFile } from "@/platform/repositories/case-file";
import { caseService } from "@/services/case-service";
import { runTurn } from "@/services/turn-service";
import { signedIn } from "./support/sign-in";

beforeEach(async () => {
  reloadConfig();
  await useMemoryDbForTests();
});
afterEach(() => vi.restoreAllMocks());

const chat = (owner: string, lang = "en") => (text?: string, action?: string) => runTurn({ sessionId: owner, channel: "web", source: "typed", lang, ...(text ? { text } : {}), ...(action ? { action } : {}) } as never);

describe("adding a case in the chat", () => {
  it("asks for both sides, the court and the date, then saves after yes, never asking eCourts", async () => {
    const { owner } = await signedIn("adder01");
    const lookups = vi.spyOn(caseService, "get");
    const t = chat(owner);
    expect((await t("I want to add a new case")).text).toBe(ADD_WORDS.en.askParties);
    expect((await t("Zoya Fernandes versus Iqbal Qureshi")).text).toBe(ADD_WORDS.en.askCourt);
    expect((await t("Civil Court Pune")).text).toBe(ADD_WORDS.en.askDate);
    expect((await t("19 January 2027")).text).toBe(ABOUT_WORDS.en.askStory);
    // Their story: kept as said, its year is not taken for a hearing date.
    const back = await t("He took a loan of 2 lakh in March 2020 and never paid it back.");
    expect(back.text).toContain("Zoya Fernandes vs Iqbal Qureshi");
    expect(back.text).toContain("Civil Court Pune");
    expect(back.text).toContain("check on eCourts");
    expect((await t(undefined, "yes")).kind).toBe("case_saved");
    expect(await caseFile.list(owner)).toEqual([expect.objectContaining({ title: "Zoya Fernandes vs Iqbal Qureshi", nextDate: "2027-01-19" })]);
    expect(lookups).not.toHaveBeenCalled();
    const cnr = (await caseFile.list(owner))[0].cnr;
    expect(await caseStories.get(owner, cnr)).toBe("He took a loan of 2 lakh in March 2020 and never paid it back.");
  });

  it("one side at a time, and skip for what they don't know", async () => {
    const { owner } = await signedIn("adder02");
    const t = chat(owner);
    await t("add a case");
    expect((await t("Asha Rani")).text).toBe(ADD_WORDS.en.askRespondent("Asha Rani"));
    expect((await t("Mohan Lal")).text).toBe(ADD_WORDS.en.askCourt);
    expect((await t("skip")).text).toBe(ADD_WORDS.en.askDate);
    expect((await t("not yet")).text).toBe(ABOUT_WORDS.en.askStory);
    expect((await t("skip")).text).toContain("Asha Rani vs Mohan Lal");
    expect((await t(undefined, "yes")).kind).toBe("case_saved");
    expect((await caseFile.list(owner)).map((c) => c.title)).toEqual(["Asha Rani vs Mohan Lal"]);
  });

  it("a CNR with it is kept as given, not looked up, even when it is a real court case", async () => {
    const { owner } = await signedIn("adder03");
    const lookups = vi.spyOn(caseService, "get");
    const t = chat(owner);
    expect((await t("add new case BRPT010012342023")).text).toBe(ADD_WORDS.en.askParties);
    await t("skip");
    await t("skip");
    await t("skip");
    const back = await t("skip");
    expect(back.text).toContain("CNR");
    expect((await t(undefined, "yes")).kind).toBe("case_saved");
    expect((await caseFile.list(owner)).map((c) => c.cnr)).toEqual(["BRPT010012342023"]);
    expect(lookups).not.toHaveBeenCalled();
  });

  it("looks in eCourts only when asked to", async () => {
    const { owner } = await signedIn("adder04");
    const t = chat(owner);
    await t("add a new case");
    await t("Ram Prasad vs Shyam Lal");
    const looked = await t("check it on eCourts");
    expect(looked.kind).toBe("confirm");
    expect(looked.confirm?.cnr).toBe("BRPT010012342023");
  });

  it("cancel stops it, and nothing is saved", async () => {
    const { owner } = await signedIn("adder05");
    const t = chat(owner);
    await t("add a new case");
    expect((await t("cancel")).kind).toBe("no");
    expect(await caseFile.list(owner)).toEqual([]);
  });

  it("in Hindi too", async () => {
    const { owner } = await signedIn("adder06");
    expect((await chat(owner, "hi")("मेरा नया केस जोड़ो")).text).toBe(ADD_WORDS.hi.askParties);
  });

  it("knows adding a case from updating one, and asking to look from adding", () => {
    for (const s of ["add a new case", "I want to add my case", "register my case", "naya case jodo", "मेरा नया केस जोड़ो", "add new case MHPU020012342024"]) expect(wantsNewCase(s), s).toBe(true);
    for (const s of ["add this case to my cases", "add the next date to my case", "add a note to my case", "what is my case about", "new case"]) expect(wantsNewCase(s), s).toBe(false);
    for (const s of ["check on eCourts", "look it up", "ई-कोर्ट्स में जाँचो", "check it in the court records"]) expect(asksLookup(s), s).toBe(true);
    expect(asksLookup("Civil Court Pune")).toBe(false);
  });
});
