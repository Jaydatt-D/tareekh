// Off-script understanding fixes: the sentences from the readiness plan's live
// reliability table, in the ten languages, with no model keys.

import { beforeEach, describe, expect, it } from "vitest";
import { LANG_CODES, type CaseRecord, type Lang } from "@/core/domain/types";
import { useMemoryDbForTests } from "@/platform/db";
import { sessions } from "@/platform/repositories/sessions";
import { caseFile } from "@/platform/repositories/case-file";
import { composeFact, runTurn } from "@/services/turn-service";
import { understandByRules } from "@/core/nlu/rules";
import { decide } from "@/core/dialogue/policy";
import { asksAbout, factAsked, withoutLeadingNo } from "@/core/nlu/asks";
import { partiesFrom } from "@/core/nlu/parties";
import { matchCases, resolve } from "@/core/resolve/matcher";
import { TALK, situationOf } from "@/core/i18n/talk-words";
import { buildLedger } from "@/core/grounding/ledger";
import { checkAgainstLedger } from "@/core/grounding/guard";
import { shortDate } from "@/core/speech/format";
import { localizeCourtName } from "@/core/lexicon/court-names";
import { classifyPurpose } from "@/core/lexicon/stages";
import { caseService } from "@/services/case-service";
import { CASE_FACTS } from "@/core/domain/types";

const ALL: Lang[] = [...LANG_CODES];
let n = 0;
const sid = () => `offscript-${Date.now()}-${n++}`;
const OPEN = "BRPT010012342023";

async function withCase(lang: Lang = "hi"): Promise<string> {
  const id = sid();
  const s = await sessions.getOrCreate(id, "web", lang);
  s.lastCnr = OPEN;
  await sessions.save(s);
  return id;
}

const ask = (id: string, text: string) => runTurn({ sessionId: id, channel: "web", text, source: "typed" });

beforeEach(async () => {
  await useMemoryDbForTests();
});

describe("both names said, neither matches: never a case on the district alone", () => {
  it("'Pune district court, Anil Kulkarni versus Vijay Deshmukh' confirms no one else's case", async () => {
    const r = await ask(sid(), "Pune district court, Anil Kulkarni versus Vijay Deshmukh");
    expect(r.kind).not.toBe("confirm");
    expect(r.confirm).toBeUndefined();
  });

  it("the resolver needs a name when names were said", async () => {
    const known = await caseService.known();
    const pune = known.find((c) => /pune/i.test(c.court.district));
    expect(pune).toBeDefined();
    const q = `${pune!.court.district} Anil Kulkarni versus Vijay Deshmukh`;
    expect(resolve(matchCases(q, known), q).kind).toBe("none");
    expect(resolve(matchCases(`${pune!.court.district} Anil Kulkarni`, known), `${pune!.court.district} Anil Kulkarni`, { namesSaid: true }).kind).toBe("none");
  });

  it("a leading no is not a name, in every language", () => {
    for (const no of ["nahi", "nahin", "no", "नहीं", "नाही", "না", "இல்லை", "కాదు", "ના", "ಇಲ್ಲ", "അല്ല", "ਨਹੀਂ"]) {
      expect(withoutLeadingNo(`${no}, Ramesh Patel versus Mahesh Shah`)).toBe("Ramesh Patel versus Mahesh Shah");
      expect(partiesFrom(`${no}, Ramesh Patel versus Mahesh Shah`)).toMatchObject({ petitioner: "Ramesh Patel", respondent: "Mahesh Shah" });
    }
    expect(withoutLeadingNo("Nahi nahi, Ramesh Patel vs Mahesh Shah")).toBe("Ramesh Patel vs Mahesh Shah");
    // A name that only starts like "no" stays whole.
    expect(withoutLeadingNo("Noor Jahan vs Salim")).toBe("Noor Jahan vs Salim");
    expect(withoutLeadingNo("Narayan vs Mohan")).toBe("Narayan vs Mohan");
  });
});

describe("answers from the open case", () => {
  const asked: [string, (typeof CASE_FACTS)[number]][] = [
    ["judge ka naam kya hai", "judge"],
    ["judge kaun hai", "judge"],
    ["who is the judge?", "judge"],
    ["mera vakil kaun hai", "lawyer"],
    ["who is my lawyer", "lawyer"],
    ["court number kya hai", "court"],
    ["case number kya hai", "case_number"],
    ["mera CNR kya hai", "case_number"],
    ["case kab file hua tha", "filed"],
    ["when was the case filed", "filed"],
    ["case kiske beech hai", "parties"],
    ["who are the parties", "parties"],
    ["जज कौन हैं?", "judge"],
    ["मेरा वकील कौन है?", "lawyer"],
    ["न्यायाधीश कोण आहेत?", "judge"],
    ["বিচারক কে?", "judge"],
    ["நீதிபதி யார்?", "judge"],
    ["న్యాయమూర్తి ఎవరు?", "judge"],
    ["જજ કોણ છે?", "judge"],
    ["ನ್ಯಾಯಾಧೀಶರು ಯಾರು?", "judge"],
    ["ജഡ്ജി ആരാണ്?", "judge"],
    ["ਜੱਜ ਕੌਣ ਹੈ?", "judge"],
  ];

  it.each(asked)("'%s' asks for the %s", (text, fact) => {
    const u = understandByRules(text, "idle", "hi");
    expect(u.intent).toBe("ask_fact");
    expect(u.slots.fact).toBe(fact);
  });

  it("not a fact question: dates, reminders, searches", () => {
    for (const t of ["agli tareekh kab hai", "court kab jana hai", "Ram Prasad vs Shyam Lal Patna", "mujhe 9876543210 par yaad dilana", "remind me before the hearing"]) {
      expect(understandByRules(t, "idle", "hi").intent, t).not.toBe("ask_fact");
    }
  });

  it("answers from the record, not a case search", async () => {
    const id = await withCase();
    for (const [text, kind] of [["judge ka naam kya hai", "fact"], ["mera vakil kaun hai", "fact"], ["court number kya hai", "fact"], ["case kab file hua tha", "fact"]] as const) {
      const r = await ask(id, text);
      expect(r.kind, text).toBe(kind);
      expect(r.card?.cnr).toBe(OPEN);
    }
  });

  it("every fact answer passes the fact guard, in every language", async () => {
    const res = (await caseService.known()).find((c) => c.cnr === OPEN)!;
    for (const lang of ALL) {
      const ledger = buildLedger(res, lang);
      for (const fact of CASE_FACTS) {
        const text = composeFact(res, fact, lang);
        expect(checkAgainstLedger(text, ledger), `${lang} ${fact}: ${text}`).toMatchObject({ ok: true });
      }
    }
  });

  it("says what the record lacks instead of inventing it", () => {
    const bare = { cnr: "MHPU010012342024", caseType: { label: "", family: "civil" }, court: { name: "Court", district: "Pune", state: "MH" }, petitioners: [{ name: "A" }], respondents: [{ name: "B" }], status: { disposed: false }, hearings: [], orders: [], source: { kind: "live", provider: "x", observedAt: "2026-01-01" } } as unknown as CaseRecord;
    expect(composeFact(bare, "judge", "en")).toBe(TALK.en.fact.judgeUnknown("Court"));
    expect(composeFact(bare, "lawyer", "en")).toBe(TALK.en.fact.lawyerUnknown);
    expect(composeFact(bare, "court", "en")).toBe(TALK.en.fact.courtNoNumber("Court"));
    expect(composeFact(bare, "filed", "en")).toBe(TALK.en.fact.filedUnknown);
  });

  it("a sentence not understood while a case is open asks again, with chips: no search, no volunteer", async () => {
    const id = await withCase("en");
    const r = await ask(id, "blah blah something random");
    expect(r.kind).toBe("rephrase");
    expect(r.followUps?.length).toBeGreaterThan(0);
    const again = await ask(id, "purple monkey dishwasher");
    expect(again.kind).toBe("rephrase");
  });

  it("with no case open, a fact question asks for the case", async () => {
    const r = await ask(sid(), "judge kaun hai");
    expect(r.kind).toBe("no_case");
    expect(r.followUps?.map((f) => f.key)).not.toContain("next_date");
  });
});

describe("hello, who built you, what can you do", () => {
  const who: Record<Lang, string> = {
    en: "who built you", hi: "आप कौन हैं", mr: "तुम्ही कोण आहात", bn: "আপনি কে", ta: "நீங்கள் யார்", te: "మీరు ఎవరు", gu: "તમે કોણ છો", kn: "ನೀವು ಯಾರು", ml: "നിങ്ങൾ ആരാണ്", pa: "ਤੁਸੀਂ ਕੌਣ ਹੋ",
  } as Record<Lang, string>;

  it.each(ALL.filter((l) => who[l]))("'who are you' in %s", (lang) => {
    expect(asksAbout(who[lang])).toBe(true);
    expect(understandByRules(who[lang], "idle", lang).intent).toBe("about");
  });

  it("'tum kaun ho' and 'who made you' are about Tareekh, 'who is the judge' is not", () => {
    expect(understandByRules("tum kaun ho", "idle", "hi").intent).toBe("about");
    expect(understandByRules("who made you", "idle", "en").intent).toBe("about");
    expect(asksAbout("who is the judge")).toBe(false);
    expect(asksAbout("who are your lawyers")).toBe(false);
  });

  it("replies with what Tareekh is, and chips to start", async () => {
    const r = await ask(sid(), "who built you");
    expect(r.kind).toBe("about");
    expect(r.text).toBe(TALK.en.about);
    expect(r.followUps?.length).toBeGreaterThan(0);
  });

  it("'what can you do?' lists what Tareekh can do, with chips", async () => {
    const r = await ask(sid(), "what can you do?");
    expect(r.kind).toBe("help");
    expect(r.text).toBe(TALK.en.canDo);
    expect(r.followUps?.map((f) => f.key)).toEqual(["find_case", "can_do", "legal_help"]);
  });

  it("'what can I do' is still an advice question", () => {
    expect(understandByRules("what can I do now?", "idle", "en").intent).not.toBe("help");
  });

  it("hello greets", async () => {
    expect((await ask(sid(), "hello")).kind).toBe("greet");
  });

  it("every language has every reply", () => {
    for (const lang of ALL) {
      const t = TALK[lang];
      for (const k of ["about", "canDo", "noCase", "findCase", "rephrase", "keepDropped"] as const) expect(t[k].length, `${lang} ${k}`).toBeGreaterThan(20);
      expect(t.keepOffer("A vs B")).toContain("A vs B");
    }
  });
});

describe("chips ask what they say, in every language", () => {
  it.each(ALL)("%s", (lang) => {
    const c = TALK[lang].chips;
    const intent = (say: string) => understandByRules(say, "idle", lang);
    expect(intent(c.canDo.say).intent, c.canDo.say).toBe("help");
    expect(intent(c.next.say).intent, c.next.say).toBe("ask_next_date");
    expect(intent(c.last.say).intent, c.last.say).toBe("ask_last");
    expect(intent(c.judge.say), c.judge.say).toMatchObject({ intent: "ask_fact", slots: { fact: "judge" } });
    expect(intent(c.lawyer.say), c.lawyer.say).toMatchObject({ intent: "ask_fact", slots: { fact: "lawyer" } });
    // "How do I find my case number?": with no case open, where the CNR is.
    const u = intent(c.findCase.say);
    const d = decide({ id: "x", lang, stage: "idle", misses: 0, failures: 0 } as never, u, c.findCase.say);
    expect(d.do, c.findCase.say).toBe("find_case_help");
  });
});

describe("no CNR: how to find the case", () => {
  it.each([
    ["How do I find my next hearing date?"],
    ["I don't have my case number"],
    ["mujhe CNR nahi pata"],
    ["case number kaise pata kare"],
    ["मेरे पास केस नंबर नहीं है"],
  ])("'%s'", async (text) => {
    const r = await ask(sid(), text);
    expect(r.kind).toBe("find_case_help");
    expect(r.text).toMatch(/16/);
  });

  it("offers a volunteer: yes queues one", async () => {
    const id = sid();
    await ask(id, "How do I find my next hearing date?");
    expect((await ask(id, "yes")).kind).toBe("assist_queued");
  });

  it("with a case open, 'how do I find my next date' gives the date", async () => {
    const r = await ask(await withCase("en"), "How do I find my next hearing date?");
    expect(r.kind).toBe("follow_up");
  });

  it("'search by name' is its own intent (the name-search hook)", () => {
    expect(understandByRules("search by name", "idle", "en").intent).toBe("find_by_name");
    expect(understandByRules("naam se dhundo", "idle", "hi").intent).toBe("find_by_name");
  });
});

describe("a case only said is read back before it is kept", () => {
  it("'Ram versus Shyam' is not saved silently, and stays in the conversation's language", async () => {
    const id = sid();
    await ask(id, "नमस्ते");
    const r = await ask(id, "Ram versus Shyam");
    expect(r.kind).toBe("keep_offer");
    expect(r.lang).toBe("hi");
    expect(await caseFile.list(id)).toEqual([]);
    expect((await ask(id, "haan")).kind).toBe("case_saved");
    expect((await caseFile.list(id))[0]).toMatchObject({ title: "Ram vs Shyam", source: "said" });
  });
});

describe("'my landlord is evicting me'", () => {
  it("advice for the situation, and no case chips with no case open", async () => {
    const r = await ask(sid(), "my landlord is evicting me, what do I do?");
    expect(r.kind).toBe("advice");
    expect(r.text).toContain(TALK.en.situation.eviction);
    const keys = r.followUps?.map((f) => f.key) ?? [];
    for (const k of ["next_date", "last", "next_step", "journey", "remind"]) expect(keys).not.toContain(k);
  });

  it("knows a few situations in several languages", () => {
    expect(situationOf("makaan malik ghar khali karwa raha hai")).toBe("eviction");
    expect(situationOf("मकान मालिक घर खाली करवा रहा है")).toBe("eviction");
    expect(situationOf("police ne mere bhai ko arrest kar liya")).toBe("arrest");
    expect(situationOf("पति गुज़ारा नहीं दे रहा")).toBe("family");
    expect(situationOf("what should I do")).toBeUndefined();
  });
});

describe("spoken dates and court names", () => {
  it("adds the year to a date outside the current year", () => {
    const now = new Date("2026-12-12T10:00:00+05:30");
    expect(shortDate("2024-01-03", "en", now)).toMatch(/2024/);
    expect(shortDate("2026-03-15", "en", now)).not.toMatch(/2026/);
    expect(shortDate("2027-01-15", "hi", now)).toMatch(/2027/);
  });

  it("translates the court type and the place", () => {
    expect(localizeCourtName("District and Sessions Court, Pune", "hi", { district: "Pune", districtLocal: { hi: "पुणे" } })).toBe("पुणे जिला एवं सत्र न्यायालय");
    expect(localizeCourtName("District and Sessions Court, Pune", "mr", { district: "Pune" })).toBe("पुणे जिल्हा व सत्र न्यायालय");
    expect(localizeCourtName("Civil Judge (Senior Division)-I", "hi")).toBe("सिविल जज (सीनियर डिवीजन) I");
    expect(localizeCourtName("Chief Judicial Magistrate, Gaya", "bn")).toBe("গয়া মুখ্য বিচারবিভাগীয় ম্যাজিস্ট্রেট");
    expect(localizeCourtName("Family Court, Chennai", "ta")).toBe("சென்னை குடும்ப நல நீதிமன்றம்");
    expect(localizeCourtName("Family Court, Chennai", "en")).toBe("Family Court, Chennai");
    // An unknown court type: as the court wrote it.
    expect(localizeCourtName("Special Court (NDPS)", "hi")).toBe("Special Court (NDPS)");
    for (const lang of ALL.filter((l) => l !== "en")) {
      expect(localizeCourtName("Civil Judge Junior Division", lang)).not.toMatch(/[A-Za-z]{3}/);
    }
  });

  it("says a live record's place in the spoken language, never in English capitals", () => {
    // The live Pune demo case (MHPU020050242021) as eCourtsIndia writes it.
    const pune = "CIVIL COURT PUNE MAHARASHTRA";
    expect(localizeCourtName(pune, "hi")).toBe("पुणे, महाराष्ट्र सिविल कोर्ट");
    expect(localizeCourtName(pune, "kn")).toBe("ಪುಣೆ, ಮಹಾರಾಷ್ಟ್ರ ಸಿವಿಲ್ ನ್ಯಾಯಾಲಯ");
    expect(localizeCourtName(pune, "en")).toBe("Civil Court Pune Maharashtra");
    // The other demo districts, and a state of several words.
    expect(localizeCourtName("District Court, Karimnagar, Telangana", "te")).toBe("కరీంనగర్, తెలంగాణ జిల్లా కోర్టు");
    expect(localizeCourtName("CIVIL JUDGE SENIOR DIVISION HARDOI UTTAR PRADESH", "hi")).toBe("हरदोई, उत्तर प्रदेश सिविल जज (सीनियर डिवीजन)");
    expect(localizeCourtName("Family Court, Jammu & Kashmir", "pa")).toBe("ਜੰਮੂ ਅਤੇ ਕਸ਼ਮੀਰ ਪਰਿਵਾਰਕ ਅਦਾਲਤ");
    // Old spellings.
    expect(localizeCourtName("City Civil Court, Bangalore", "kn")).toBe("ಬೆಂಗಳೂರು ನಗರ ಸಿವಿಲ್ ನ್ಯಾಯಾಲಯ");
    // A place not in the list: kept, but as a word, not capitals spelt out.
    expect(localizeCourtName("CHIEF JUDICIAL MAGISTRATE SAKET", "hi")).toBe("Saket मुख्य न्यायिक मजिस्ट्रेट");
    // Every language has a name for every place in the record, with no English left.
    for (const lang of ALL.filter((l) => l !== "en")) {
      expect(localizeCourtName(pune, lang)).not.toMatch(/[A-Za-z]/);
    }
    // Short codes stay as written.
    expect(localizeCourtName("SPECIAL COURT NDPS", "en")).toBe("Special Court NDPS");
  });
});

describe("more hearing purposes read as a stage, not just 'Hearing'", () => {
  it.each([
    ["Steps", "notice"],
    ["For Steps", "notice"],
    ["P.F.", "notice"],
    ["Process Fee", "notice"],
    ["RPAD", "notice"],
    ["Dasti", "notice"],
    ["Paper Publication", "notice"],
    ["Compliance", "notice"],
    ["Orders", "orders"],
    ["Order", "orders"],
    ["Hearing", "arguments"],
    ["For Hearing", "arguments"],
    ["Framing of Points", "issues"],
    ["Marking of documents", "evidence"],
    ["Consideration of application", "interim_application"],
    ["Amendment", "interim_application"],
  ])("'%s' → %s", (raw, stage) => {
    expect(classifyPurpose(raw, "civil")).toBe(stage);
  });

  it("criminal 'Consideration' is taking up the police report", () => {
    expect(classifyPurpose("Consideration", "criminal")).toBe("cognizance");
    expect(classifyPurpose("Consideration", "civil")).toBe("misc");
  });

  it("existing readings stand", () => {
    expect(classifyPurpose("For orders on I.A.", "civil")).toBe("interim_application");
    expect(classifyPurpose("Hearing on I.A.", "civil")).toBe("interim_application");
    expect(classifyPurpose("Final Hearing", "civil")).toBe("arguments");
    expect(classifyPurpose("For Orders", "civil")).toBe("orders");
  });
});

describe("the plan's table sentences, end to end", () => {
  it("each gets a reply of the right kind", async () => {
    const fresh: [string, string][] = [
      ["hello", "greet"],
      ["who built you", "about"],
      ["what can you do?", "help"],
      ["How do I find my next hearing date?", "find_case_help"],
      ["my landlord is evicting me, what do I do?", "advice"],
    ];
    for (const [text, kind] of fresh) expect((await ask(sid(), text)).kind, text).toBe(kind);
    const open: [string, string][] = [
      ["judge ka naam kya hai", "fact"],
      ["mera vakil kaun hai", "fact"],
      ["court number kya hai", "fact"],
      ["case kab file hua tha", "fact"],
      ["blah blah something random", "rephrase"],
    ];
    for (const [text, kind] of open) expect((await ask(await withCase(), text)).kind, text).toBe(kind);
    expect(factAsked("judge ka naam kya hai")).toBe("judge");
  });
});
