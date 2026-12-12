// Page commands: the phrase rules in ten languages, names on screen across
// scripts, the lawyer's commands, and the read-back gate before any change.

import { describe, expect, it } from "vitest";
import { LANG_CODES } from "@/core/domain/types";
import { dateIn, matchCommand, messageText, readBack, type Decision } from "@/core/voice-commands/match";
import { replyFor } from "@/core/voice-commands/reply";
import type { PageAction } from "@/core/voice-commands/types";
import { PHRASES } from "@/core/voice-commands/words";

const TODAY = "2026-12-12"; // a Saturday

const act = (id: string, kind: PageAction["kind"] = "go", more: Partial<PageAction> = {}): PageAction => ({ id, kind, changes: false, label: id, ...more });

/** What a person's case page offers, as the page registers it. */
const CASE_PAGE: PageAction[] = [
  act("read_next", "read", { answer: "Your next date is 13 December." }),
  act("read_last", "read"),
  act("explain_order", "read"),
  act("remind", "set"),
  act("open_update", "open"),
  act("open_lawyer", "open"),
  act("open_timeline", "open"),
  act("go_home"),
  act("my_cases"),
  act("add_case"),
  act("open_help"),
  act("find_volunteer"),
  act("how_it_works"),
  act("set_lang", "set"),
  act("go_back"),
  act("read_page", "read"),
  act("what_can_i_say", "read"),
  act("stop", "go", { short: true }),
];

const pick = (text: string, actions: PageAction[] = CASE_PAGE, pending?: Parameters<typeof matchCommand>[0]["pending"]): Decision => matchCommand({ text, actions, pending, today: TODAY });
const idOf = (d: Decision) => (d.type === "do" || d.type === "confirm" ? d.chosen.id : d.type);

describe("phrase rules in ten languages", () => {
  const ids = CASE_PAGE.map((a) => a.id).filter((id) => PHRASES[id]);
  for (const lang of LANG_CODES) {
    it(`every chip phrase in ${lang} picks its own action`, () => {
      for (const id of ids) {
        const phrase = PHRASES[id][lang]?.[0] ?? PHRASES[id].en[0];
        expect(idOf(pick(phrase)), `${lang}: "${phrase}"`).toBe(id);
      }
    });
  }

  it("understands commands said the way people say them", () => {
    expect(idOf(pick("mere case ki agli tareekh kab hai"))).toBe("read_next");
    expect(idOf(pick("अगली तारीख कब है बताइए"))).toBe("read_next");
    expect(idOf(pick("ನನ್ನ ಕೇಸುಗಳನ್ನು ತೆರೆಯಿರಿ"))).toBe("my_cases");
    expect(idOf(pick("পিছনে যাও"))).toBe("go_back");
    expect(idOf(pick("ye page padh ke sunao"))).toBe("read_page");
    expect(idOf(pick("What can I say here?"))).toBe("what_can_i_say");
    expect(idOf(pick("உத்தரவை விளக்குங்கள்"))).toBe("explain_order");
    expect(idOf(pick("पिछली बार क्या हुआ था"))).toBe("read_last");
    expect(idOf(pick("muft vakil chahiye"))).toBe("find_volunteer");
  });

  it("the longest phrase wins: 'next hearing' is not the hearings list", () => {
    expect(idOf(pick("अगली सुनवाई कब है"))).toBe("read_next");
    expect(idOf(pick("सारी सुनवाई दिखाओ"))).toBe("open_timeline");
  });

  it("stop only when that is nearly all they said", () => {
    expect(idOf(pick("stop"))).toBe("stop");
    expect(idOf(pick("bas"))).toBe("stop");
    expect(idOf(pick("please stop sending this to my old number"))).not.toBe("stop");
  });

  it("a language switch, when the page offers it", () => {
    expect(pick("Tamil mein bolo")).toEqual({ type: "language", lang: "ta" });
    expect(pick("Tamil mein bolo", CASE_PAGE.filter((a) => a.id !== "set_lang")).type).not.toBe("language");
  });

  it("nothing it knows: none, with the page's own commands as chips", () => {
    const d = pick("the weather in Pune");
    expect(d.type).toBe("none");
    const reply = replyFor(d, { heard: "the weather in Pune", lang: "hi", actions: CASE_PAGE, via: "rules" });
    expect(reply.chips?.[0].say).toBe(PHRASES.read_next.hi![0]);
    expect(reply.say).toContain("समझ नहीं आया");
  });

  it("'what can I say' lists the page's own actions, in its language", () => {
    const reply = replyFor(pick("kya bol sakta hoon"), { heard: "", lang: "hi", actions: CASE_PAGE, via: "rules" });
    expect(reply.do?.id).toBe("what_can_i_say");
    expect(reply.say).toMatch(/^यहाँ आप बोल सकते हैं/);
    expect(reply.chips?.map((c) => c.say)).toContain(PHRASES.read_next.hi![0]);
    expect(reply.chips?.some((c) => c.say === "stop")).toBe(false);
  });

  it("a read action speaks the page's answer", () => {
    const reply = replyFor(pick("next date"), { heard: "next date", lang: "en", actions: CASE_PAGE, via: "rules" });
    expect(reply).toMatchObject({ do: { id: "read_next" }, say: "Your next date is 13 December." });
    expect(reply.confirm).toBeUndefined();
  });
});

describe("names on screen", () => {
  const MY_CASES: PageAction[] = [
    act("open_case", "open", {
      needs: ["target"],
      targets: [
        { id: "BRPT010012342023", name: "Ram Prasad vs Shyam Lal", aliases: ["Ram Prasad", "Shyam Lal"] },
        { id: "MHPU030078902024", name: "Sunita Pawar vs Ganesh Shinde", aliases: ["Sunita Pawar", "Ganesh Shinde"] },
      ],
    }),
    act("add_case"),
    act("go_back"),
  ];

  it("opens the case named, in any script", () => {
    expect(pick("open the case against Shyam Lal", MY_CASES)).toMatchObject({ type: "do", chosen: { id: "open_case", target: "BRPT010012342023" } });
    expect(pick("राम प्रसाद वाला केस खोलो", MY_CASES)).toMatchObject({ type: "do", chosen: { target: "BRPT010012342023" } });
    expect(pick("Raam Prashad ka case dikhao", MY_CASES)).toMatchObject({ type: "do", chosen: { target: "BRPT010012342023" } });
  });

  it("a name alone opens it", () => {
    expect(pick("Sunita Pawar", MY_CASES)).toMatchObject({ type: "do", chosen: { id: "open_case", target: "MHPU030078902024" } });
  });

  it("'open' with no name asks which, with the names as chips", () => {
    const d = pick("open", MY_CASES);
    expect(d).toMatchObject({ type: "ask", missing: "target" });
    const reply = replyFor(d, { heard: "open", lang: "en", actions: MY_CASES, via: "rules" });
    expect(reply.chips?.map((c) => c.say)).toEqual(["open the case Ram Prasad vs Shyam Lal", "open the case Sunita Pawar vs Ganesh Shinde"]);
  });
});

describe("a lawyer's commands, each read back before it happens", () => {
  const clients = [
    { id: "3", name: "Meena Devi", aliases: ["Meena Devi vs Rakesh Kumar"] },
    { id: "1", name: "Ram Prasad", aliases: ["Ram Prasad vs Shyam Lal"] },
  ];
  const LAWYER: PageAction[] = [
    act("propose_stage", "set", { changes: true, label: "Send for approval: stage", targets: clients, needs: ["target", "stage"] }),
    act("propose_next_date", "set", { changes: true, label: "Send for approval: next date", targets: clients, needs: ["target", "date"] }),
    act("message_client", "send", { changes: true, label: "Send a note", targets: clients, needs: ["target", "text"] }),
    act("remind_client", "send", { changes: true, label: "Set a reminder", targets: clients, needs: ["target", "date"] }),
    act("take_next", "set", { changes: true, label: "Take the next volunteer request" }),
    act("show_tomorrow", "read", { answer: "One hearing tomorrow: Ram Prasad." }),
    act("open_client", "open", { targets: clients, needs: ["target"] }),
    act("lawyer_reminders"),
    act("read_reminders", "read"),
    act("go_back"),
  ];
  const onPageOf = (id: string) => LAWYER.map((a) => (a.targets ? { ...a, defaultTarget: id } : a));

  it("message a client: read back with the words to send", () => {
    const d = pick("Message Meena: bring the sale deed", LAWYER);
    expect(d).toMatchObject({ type: "confirm", chosen: { id: "message_client", target: "3", text: "bring the sale deed" } });
    if (d.type !== "confirm") throw new Error();
    expect(readBack(d.action, d.chosen, "en")).toBe("Send a note: Meena Devi, “bring the sale deed”.");
    const reply = replyFor(d, { heard: "", lang: "en", actions: LAWYER, via: "rules" });
    expect(reply).toMatchObject({ confirm: true, do: { id: "message_client" } });
    expect(reply.say).toMatch(/Shall I go ahead\? Say yes or no\.$/);
  });

  it("without a colon, the message is what follows the name", () => {
    expect(pick("tell Meena Devi bring your Aadhaar card on Monday", LAWYER)).toMatchObject({ chosen: { target: "3", text: "bring your Aadhaar card on Monday" } });
  });

  it("move a case to a stage", () => {
    expect(pick("Move the Ram Prasad case to arguments", LAWYER)).toMatchObject({ type: "confirm", chosen: { id: "propose_stage", target: "1", stage: "arguments" } });
  });

  it("a next date on the client's own page needs no name", () => {
    expect(pick("Next date is 20 January", onPageOf("1"))).toMatchObject({ type: "confirm", chosen: { id: "propose_next_date", target: "1", date: "2027-01-20" } });
  });

  it("a reminder on a weekday, with what to say", () => {
    expect(pick("Remind Meena on Friday to bring the Aadhaar card", LAWYER)).toMatchObject({ type: "confirm", chosen: { id: "remind_client", target: "3", date: "2026-12-18", text: "bring the Aadhaar card" } });
  });

  it("a day in a reminder is not a question about tomorrow's hearings", () => {
    expect(pick("remind Meena tomorrow", LAWYER)).toMatchObject({ type: "confirm", chosen: { id: "remind_client", target: "3", date: "2026-12-13" } });
  });

  it("taking the next volunteer request is a change too", () => {
    expect(pick("accept the next request", LAWYER).type).toBe("confirm");
  });

  it("reading and opening happen at once", () => {
    expect(pick("show tomorrow's hearings", LAWYER)).toMatchObject({ type: "do", chosen: { id: "show_tomorrow" } });
    expect(pick("read my reminders", LAWYER)).toMatchObject({ type: "do", chosen: { id: "read_reminders" } });
    expect(pick("open my client Meena Devi", LAWYER)).toMatchObject({ type: "do", chosen: { id: "open_client", target: "3" } });
  });

  it("asks for what is missing instead of guessing", () => {
    expect(pick("move to arguments", LAWYER)).toMatchObject({ type: "ask", missing: "target" });
    expect(pick("next date for Meena Devi", LAWYER)).toMatchObject({ type: "ask", missing: "date" });
    expect(pick("move Meena Devi", LAWYER)).toMatchObject({ type: "ask", missing: "stage" });
    expect(pick("message Meena Devi", LAWYER)).toMatchObject({ type: "ask", missing: "text" });
  });

  describe("the yes", () => {
    const pending = { id: "message_client", target: "3", text: "bring the sale deed" };
    it("a spoken yes runs the change that was waiting", () => {
      for (const yes of ["yes", "haan", "हाँ", "haan ji kar do"]) expect(pick(yes, LAWYER, pending), yes).toMatchObject({ type: "do", confirmed: true, chosen: pending });
    });
    it("a no cancels it", () => {
      for (const no of ["no", "nahi", "नहीं"]) expect(pick(no, LAWYER, pending).type, no).toBe("cancel");
    });
    it("a new command replaces it, and is read back itself", () => {
      expect(pick("Move the Ram Prasad case to arguments", LAWYER, pending)).toMatchObject({ type: "confirm", chosen: { id: "propose_stage" } });
    });
    it("a yes with nothing waiting does nothing", () => {
      expect(pick("yes", LAWYER).type).toBe("none");
    });
  });
});

describe("dates and messages", () => {
  it("dates said for something ahead", () => {
    expect(dateIn("kal", TODAY)).toBe("2026-12-13");
    expect(dateIn("parso", TODAY)).toBe("2026-12-14");
    expect(dateIn("on Friday", TODAY)).toBe("2026-12-18");
    expect(dateIn("शुक्रवार को", TODAY)).toBe("2026-12-18");
    expect(dateIn("on Saturday", TODAY)).toBe("2026-12-19");
    expect(dateIn("20 January", TODAY)).toBe("2027-01-20");
    expect(dateIn("15 December", TODAY)).toBe("2026-12-15");
    expect(dateIn("no date here", TODAY)).toBeUndefined();
  });

  it("the message is what is left after the command and the name", () => {
    expect(messageText("message Meena: bring the sale deed")).toBe("bring the sale deed");
    expect(messageText("send a message to Meena Devi please come early", { id: "3", name: "Meena Devi" })).toBe("come early");
    expect(messageText("message Meena Devi", { id: "3", name: "Meena Devi" })).toBeUndefined();
  });
});
