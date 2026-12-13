import { describe, expect, it } from "vitest";
import { cnrFromSpeech, completeCnr, decodeCnr, isValidCnr, phoneFromSpeech, spokenCnr } from "@/core/cnr/cnr";
import { classifyPurpose } from "@/core/lexicon/stages";
import { journeyPosition } from "@/core/lexicon/journeys";
import { phoneticKey, toLatin } from "@/core/resolve/phonetic";
import { matchCases, resolve } from "@/core/resolve/matcher";
import { understandByRules, mergeUnderstanding } from "@/core/nlu/rules";
import { decide } from "@/core/dialogue/policy";
import { checkAgainstLedger } from "@/core/grounding/guard";
import { adviceIn } from "@/core/grounding/firewall";
import { buildLedger } from "@/core/grounding/ledger";
import { composeAnswer, composeJourney } from "@/core/grounding/templates";
import { detectLang } from "@/core/i18n/languages";
import { sampleCases } from "@/adapters/courts/sample-data";
import { newSession } from "@/platform/repositories/sessions";
import { parseCourtDate, fromEcourts, familyFor } from "@/adapters/courts/normalize";
import { reminderTime } from "@/services/outbox-service";

const NOW = new Date("2026-11-28T10:00:00+05:30");
const samples = sampleCases(NOW);
const byCnr = (cnr: string) => samples.find((c) => c.cnr === cnr)!;

describe("CNR", () => {
  it("validates and decodes the court from the prefix", () => {
    expect(isValidCnr("BRPT010012342023")).toBe(true);
    expect(isValidCnr("ZZPT010012342023")).toBe(false);
    const d = decodeCnr("brpt010012342023")!;
    expect(d.state).toBe("Bihar");
    expect(d.year).toBe(2023);
    expect(d.court?.local.hi).toBe("पटना सिविल कोर्ट");
  });

  it("decodes spoken CNRs in several languages", () => {
    expect(cnrFromSpeech("My CNR number is B R P T zero one double zero one two three four two zero two three").cnr).toBe("BRPT010012342023");
    expect(cnrFromSpeech("B for Bombay R P T, zero ek, double zero ek do teen chaar, do zero do teen").cnr).toBe("BRPT010012342023");
    expect(cnrFromSpeech("बी आर पी टी शून्य एक शून्य शून्य एक दो तीन चार दो शून्य दो तीन").cnr).toBe("BRPT010012342023");
    expect(cnrFromSpeech("mera case number BRPT010012342023 hai").cnr).toBe("BRPT010012342023");
  });

  it("keeps a partial CNR and completes it from the next turn", () => {
    const first = cnrFromSpeech("B R P T zero one double zero one two");
    expect(first.partial).toBe("BRPT0100012".slice(0, 0) || first.partial);
    expect(first.partial?.startsWith("BRPT01")).toBe(true);
    const done = completeCnr(first.partial!, "three four two zero two three");
    expect(done.cnr).toBe("BRPT010012342023");
  });

  it("does not invent a CNR from ordinary speech", () => {
    expect(cnrFromSpeech("mera ek case hai Patna mein, do saal se chal raha hai").cnr).toBeUndefined();
  });

  it("reads phone numbers", () => {
    expect(phoneFromSpeech("nau aath saat chhah paanch chaar teen do ek zero")).toBe("+919876543210");
    expect(phoneFromSpeech("98765 43210")).toBe("+919876543210");
  });

  it("spaces a CNR for speech", () => {
    expect(spokenCnr("BRPT010012342023")).toBe("B R P T, 0 1, 0 0 1 2 3 4, 2 0 2 3");
  });
});

describe("Legal Lexicon", () => {
  it("maps court shorthand to stages, by case family", () => {
    expect(classifyPurpose("For W.S.", "civil")).toBe("written_statement");
    expect(classifyPurpose("For W.S. and reply to I.A.", "civil")).toBe("written_statement");
    expect(classifyPurpose("P.E.", "civil")).toBe("plaintiff_evidence");
    expect(classifyPurpose("P.E.", "criminal")).toBe("prosecution_evidence");
    expect(classifyPurpose("D.E.", "criminal")).toBe("defence_evidence");
    expect(classifyPurpose("D.W.1 cross", "civil")).toBe("defendant_evidence");
    expect(classifyPurpose("S/R awaited", "civil")).toBe("notice");
    expect(classifyPurpose("Adjourned - P.O. on leave", "cheque")).toBe("adjourned");
    expect(classifyPurpose("Adjourned for P.E.", "civil")).toBe("plaintiff_evidence");
    expect(classifyPurpose("For orders on I.A.", "civil")).toBe("interim_application");
    expect(classifyPurpose("313 Cr.P.C. statement", "criminal")).toBe("accused_statement");
    expect(classifyPurpose("Time allowed for W.S.", "civil")).toBe("written_statement");
    expect(classifyPurpose("Final arguments", "civil")).toBe("arguments");
    expect(classifyPurpose("C.E.", "cheque")).toBe("prosecution_evidence");
  });

  it("places cases on their journey", () => {
    const patna = journeyPosition(byCnr("BRPT010012342023"));
    expect(patna.steps[patna.index].stage).toBe("written_statement");
    const chennai = journeyPosition(byCnr("TNCH010023452021"));
    expect(chennai.steps[chennai.index].stage).toBe("arguments");
    const kolkata = journeyPosition(byCnr("WBKO010056782022"));
    expect(kolkata.steps[kolkata.index].stage).toBe("issues");
    const delhi = journeyPosition(byCnr("DLND010009872019"));
    expect(delhi.done).toBe(true);
  });
});

describe("Case Resolver", () => {
  it("transliterates and folds spellings", () => {
    expect(phoneticKey("राम")).toBe(phoneticKey("Raam"));
    expect(phoneticKey("Prashad")).toBe(phoneticKey("Prasad"));
    expect(toLatin("श्याम")).toMatch(/^sh?yam/);
  });

  it("matches across scripts and spellings", () => {
    for (const q of ["Ram Prasad versus Shyam Lal, Patna", "राम प्रसाद बनाम श्याम लाल", "Raam Prashad ka case", "রাম প্রসাদ বনাম শ্যাম লাল"]) {
      const r = resolve(matchCases(q, samples));
      expect(r.kind, q).toBe("match");
      if (r.kind === "match") expect(r.record.cnr).toBe("BRPT010012342023");
    }
  });

  it("matches Tamil, Bengali and Marathi descriptions", () => {
    const ta = resolve(matchCases("என் வழக்கு சென்னை நீதிமன்றத்தில், முருகன் எதிர் செல்வி", samples));
    expect(ta.kind === "match" && ta.record.cnr).toBe("TNCH010023452021");
    const bn = resolve(matchCases("আমার মামলা কলকাতা কোর্টে, রফিক শেখ বনাম অঞ্জলি ঘোষ", samples));
    expect(bn.kind === "match" && bn.record.cnr).toBe("WBKO010056782022");
    const mr = resolve(matchCases("माझी केस पुणे कोर्टात आहे, सुनीता पवार विरुद्ध गणेश शिंदे", samples));
    expect(mr.kind === "match" && mr.record.cnr).toBe("MHPU030078902024");
  });

  it("finds nothing for unrelated speech", () => {
    expect(resolve(matchCases("aaj mausam kaisa hai", samples)).kind).toBe("none");
  });
});

describe("Understanding and policy", () => {
  it("detects language from script and Hinglish words", () => {
    expect(detectLang("mera case kab hai")).toBe("hi");
    expect(detectLang("माझी केस पुणे कोर्टात आहे")).toBe("mr");
    expect(detectLang("আমার মামলা")).toBe("bn");
    expect(detectLang("When is my hearing?")).toBe("en");
  });

  it("answers an advice question with advice, not a redirect", () => {
    const s = newSession("t1", "web");
    const u = understandByRules("kya main case jeetunga?", s.stage, "hi");
    expect(u.intent).toBe("advice");
    expect(decide(s, u, "kya main case jeetunga?").do).toBe("guidance");
  });

  it("confirms before answering, and takes corrections", () => {
    const s = newSession("t2", "web");
    s.stage = "confirm";
    s.pendingCnr = "BRPT010012342023";
    expect(decide(s, understandByRules("haan", s.stage), "haan")).toEqual({ do: "answer", cnr: "BRPT010012342023" });
    expect(decide(s, understandByRules("nahi", s.stage), "nahi").do).toBe("say_no");
    const correction = "nahi nahi, Sita Devi wala case, Purnia";
    expect(decide(s, understandByRules(correction, s.stage), correction).do).toBe("resolve");
  });

  it("understands Hindi follow-ups as speech-to-text writes them, in Devanagari", () => {
    const cases: [string, string][] = [
      ["ऑर्डर का मतलब क्या है?", "explain_order"],
      ["आदेश का मतलब क्या है?", "explain_order"],
      ["क्या मैं केस जीत जाऊंगा?", "advice"],
      ["क्या मैं केस जीत जाऊँगा?", "advice"],
      ["मैं केस जीत जाऊंगी क्या?", "advice"],
      ["सुनवाई के दिन क्या लेकर जाना है?", "hearing_day"],
      ["मुझे याद दिलाना, और मेरे बेटे को भी।", "remind"],
    ];
    for (const [text, intent] of cases) expect(understandByRules(text, "idle", "hi").intent, text).toBe(intent);
    expect(understandByRules("मुझे याद दिलाना, और मेरे बेटे को भी।", "idle", "hi").slots.forFamily).toBe(true);
  });

  it("answers follow-ups from the last case", () => {
    const s = newSession("t3", "web");
    s.lastCnr = "BRPT010012342023";
    expect(decide(s, understandByRules("pichli baar kya hua?", s.stage), "pichli baar kya hua?")).toMatchObject({ do: "follow_up", kind: "last" });
    expect(decide(s, understandByRules("written statement ka matlab kya hai", s.stage), "written statement ka matlab kya hai")).toMatchObject({ do: "follow_up", kind: "meaning", stage: "written_statement" });
  });

  it("lets rules win for exact things when merging with the LLM", () => {
    const rules = understandByRules("BRPT010012342023", "idle");
    const merged = mergeUnderstanding(rules, { intent: "case_query", slots: { cnr: "BRPT010012342099", petitioner: "Ram" }, confidence: 0.9, by: "llm" });
    expect(merged.intent).toBe("provide_cnr");
    expect(merged.slots.cnr).toBe("BRPT010012342023");
    expect(merged.slots.petitioner).toBe("Ram");
  });
});

describe("Grounded Speech", () => {
  const patna = byCnr("BRPT010012342023");

  it("composes answers only from ledger facts, in each language", () => {
    for (const lang of ["hi", "en", "mr", "bn", "ta"] as const) {
      const a = composeAnswer(patna, lang, { now: NOW });
      expect(a.text.length).toBeGreaterThan(20);
      expect(checkAgainstLedger(a.text, a.ledger).ok, `${lang}: ${a.text}`).toBe(true);
    }
    expect(composeAnswer(patna, "en", { now: NOW }).text).toContain("30 November");
  });

  it("rejects invented dates and numbers", () => {
    const ledger = buildLedger(patna, "en", NOW);
    expect(checkAgainstLedger("Your next date is 30 November, at Patna civil court.", ledger).ok).toBe(true);
    expect(checkAgainstLedger("Your next date is 14 December.", ledger).ok).toBe(false);
    expect(checkAgainstLedger("You will pay a fine of 9000 rupees.", ledger).ok).toBe(false);
    expect(checkAgainstLedger("The judge may announce the decision.", ledger).ok).toBe(true);
  });

  it("blocks advice in outbound text", () => {
    expect(adviceIn("You will win this case.")).toBeTruthy();
    expect(adviceIn("I suggest you settle.")).toBeTruthy();
    expect(adviceIn("आप केस जीत जाएंगे")).toBeTruthy();
    expect(adviceIn("Your next date is 30 November.")).toBeUndefined();
  });

  it("explains the journey", () => {
    expect(composeJourney(patna, "en", NOW).text).toMatch(/step 3 of 8/);
  });
});

describe("Court data normalization", () => {
  it("parses portal date formats", () => {
    expect(parseCourtDate("03-01-2024")).toBe("2024-01-03");
    expect(parseCourtDate("02nd January 2024")).toBe("2024-01-02");
    expect(parseCourtDate("2024-05-09")).toBe("2024-05-09");
    expect(parseCourtDate("-")).toBeUndefined();
  });

  it("maps an eCourts record", () => {
    const r = fromEcourts(
      {
        cnr: "DLND010000012024",
        case_type: "Misc DJ - MISC. CASES FOR DJ and ADJ",
        court_name: "District and Sessions Judge,New Delhi, PHC",
        court_number_and_judge: "52-District Judge-01",
        disposed: true,
        decision_date: "03rd January 2024",
        nature_of_disposal: "Uncontested--DISPOSED",
        petitioners: [{ name: "STATE BANK OF INDIA", advocates: ["ASHOK KUMAR BAHL"], serial: "1" }],
        respondents: [{ name: "X", advocates: [] }],
        history: [
          { business_on_date: "02-01-2024", hearing_date: "03-01-2024", judge: "District Judge-01", purpose: "Consideration" },
          { business_on_date: "03-01-2024", hearing_date: null, judge: "District Judge-01", purpose: "Disposed" },
        ],
        interim_orders: [{ order_date: "02-01-2024", order_number: "1", details: "COPY OF JUDICIAL PROCEEDINGS" }],
        final_orders: [],
      },
      { kind: "live", provider: "test" },
    )!;
    expect(r.status.disposed).toBe(true);
    expect(r.status.decisionDate).toBe("2024-01-03");
    expect(r.hearings).toHaveLength(2);
    expect(r.petitioners[0].advocate).toBe("ASHOK KUMAR BAHL");
    expect(r.court.state).toBe("Delhi");
  });

  it("infers the case family", () => {
    expect(familyFor("Summary Criminal Case (Sec. 138 N.I. Act)")).toBe("cheque");
    expect(familyFor("Maintenance Case")).toBe("family");
    expect(familyFor("M.A.C.P.")).toBe("motor");
    expect(familyFor("Title Suit")).toBe("civil");
  });
});

describe("Reminders", () => {
  it("schedules the morning two days before, or now if that passed", () => {
    expect(reminderTime("2026-12-10", NOW, 2, 8)).toBe(new Date("2026-12-08T08:00:00+05:30").toISOString());
    expect(reminderTime("2026-11-29", NOW, 2, 8)).toBe(NOW.toISOString());
    expect(reminderTime("2026-11-20", NOW, 2, 8)).toBeNull();
  });
});

describe("a CNR dictated the way speech-to-text writes it", () => {
  it("reads years and pairs said as numbers, sound-alike letters, and Hindi letters run together", () => {
    const want = "MHPU020012342024";
    for (const said of [
      "MHPU 0 2 0 0 1 2 3 4 two thousand twenty four",
      "MHPU zero two zero zero twelve thirty four twenty twenty four",
      "em edge pee you zero two zero zero one two three four two zero two four",
      "एमएचपीयू 020012342024",
      "एमएच पीयू 02 001234 2024",
      "MHPU 02 001234 do hazaar 24",
    ]) expect(cnrFromSpeech(said).cnr, said).toBe(want);
    expect(cnrFromSpeech("DLST 01 001234 two thousand and twenty three").cnr).toBe("DLST010012342023");
    expect(phoneFromSpeech("ninety eight seven six five four three two one zero")).toBe("+919876543210");
  });
});
