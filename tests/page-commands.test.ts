// Page commands: the phrase rules in ten languages, names on screen across
// scripts, the lawyer's commands, and the read-back gate before any change.

import { describe, expect, it } from "vitest";
import { LANG_CODES } from "@/core/domain/types";
import { dateIn, dictated, matchCommand, messageText, proceed, readBack, startsDictation, targetsNamed, type Decision } from "@/core/voice-commands/match";
import { replyFor } from "@/core/voice-commands/reply";
import type { PageAction } from "@/core/voice-commands/types";
import { COMMAND_WORDS, PHRASES } from "@/core/voice-commands/words";
import { LAWYER_VOICE } from "@/core/i18n/lawyer-voice-words";

const TODAY = "2026-12-12"; // a Saturday

const act = (id: string, kind: PageAction["kind"] = "go", more: Partial<PageAction> = {}): PageAction => ({ id, kind, changes: false, label: id, ...more });

/** A lawyer's updates waiting on a case page. */
const UPDATES = [
  { id: "41", name: "Adv. Meena Rao, 12 Dec, Evidence", aliases: ["Adv. Meena Rao"] },
  { id: "42", name: "Adv. Meena Rao, 13 Dec, Arguments", aliases: ["Adv. Meena Rao"] },
];

/** What a person's case page offers, as the page registers it. */
const CASE_PAGE: PageAction[] = [
  act("read_next", "read", { answer: "Your next date is 13 December." }),
  act("read_last", "read"),
  act("explain_order", "read"),
  act("remind", "set"),
  act("open_update", "open"),
  act("open_lawyer", "open"),
  act("open_timeline", "open"),
  act("open_file", "open"),
  act("open_rules", "open"),
  act("open_sources", "open"),
  act("read_about", "read", { answer: "Ram Prasad brought this case against Shyam Lal." }),
  act("read_why", "read"),
  act("accept_update", "set", { changes: true, targets: UPDATES, defaultTarget: "41" }),
  act("decline_update", "set", { changes: true, targets: UPDATES, defaultTarget: "41" }),
  act("write_story", "add", { changes: true, needs: ["text"] }),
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
/** The action chosen, even when it still asks for something ("in my words" alone asks what happened). */
const actionOf = (d: Decision) => (d.type === "ask" ? d.action.id : idOf(d));

describe("phrase rules in ten languages", () => {
  const ids = CASE_PAGE.map((a) => a.id).filter((id) => PHRASES[id]);
  for (const lang of LANG_CODES) {
    it(`every chip phrase in ${lang} picks its own action`, () => {
      for (const id of ids) {
        const phrase = PHRASES[id][lang]?.[0] ?? PHRASES[id].en[0];
        expect(actionOf(pick(phrase)), `${lang}: "${phrase}"`).toBe(id);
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
    expect(pick("Remind Meena on Friday to bring the Aadhaar card", LAWYER)).toMatchObject({ type: "confirm", chosen: { id: "remind_client", target: "3", date: "2026-12-18", text: "Please bring the Aadhaar card" } });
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

describe("the case page's other tabs, what it is about, the lawyer's updates and their own words", () => {
  it.each([
    ["open the case file", "open_file"],
    ["case file kholo", "open_file"],
    ["வழக்குக் கோப்பைத் திற", "open_file"],
    ["show the general rules", "open_rules"],
    ["आम नियम दिखाओ", "open_rules"],
    ["where does this come from", "open_sources"],
    ["यह कहाँ से आया, दिखाओ", "open_sources"],
    ["what is this case about", "read_about"],
    ["mera case kis baare mein hai", "read_about"],
    ["ಈ ಪ್ರಕರಣ ಯಾವುದರ ಬಗ್ಗೆ", "read_about"],
    ["why is this case happening", "read_why"],
    ["ye case kyun chal raha hai", "read_why"],
    ["ਇਹ ਕੇਸ ਕਿਉਂ ਚੱਲ ਰਿਹਾ ਹੈ", "read_why"],
    ["accept my lawyer's update", "accept_update"],
    ["वकील का अपडेट मान लो", "accept_update"],
    ["don't accept it", "decline_update"],
    ["वकील का अपडेट मत जोड़ो", "decline_update"],
    ["in my words my brother sold our land", "write_story"],
    ["मेरे शब्दों में, भाई ने ज़मीन बेच दी", "write_story"],
  ])("%s", (said, id) => {
    expect(idOf(pick(said))).toBe(id);
  });

  it("accepting or declining is read back and waits for a yes, in every language", () => {
    for (const lang of LANG_CODES) {
      for (const id of ["accept_update", "decline_update"]) {
        const phrase = PHRASES[id][lang]![0];
        const d = pick(phrase);
        expect(d.type, `${lang}: ${phrase}`).toBe("confirm");
        const r = replyFor(d, { heard: phrase, lang, actions: CASE_PAGE, via: "rules" });
        expect(r.confirm).toBe(true);
        expect(r.say).toContain(COMMAND_WORDS[lang].confirm);
        expect(r.say).toContain("Adv. Meena Rao, 12 Dec, Evidence");
      }
    }
  });

  it("the update named is the one answered; a yes then does it", () => {
    const d = pick("accept the update of 13 Dec arguments");
    expect(d.type === "confirm" && d.chosen.target).toBe("42");
    const yes = pick("yes", CASE_PAGE, { id: "accept_update", target: "42" });
    expect(yes).toMatchObject({ type: "do", confirmed: true, chosen: { id: "accept_update", target: "42" } });
  });

  it("their words: what follows the command, read back, saved after a yes", () => {
    const d = pick("in my words, my brother sold our shared land and then he filed a case against me");
    expect(d.type).toBe("confirm");
    expect(d.type === "confirm" && d.chosen.text).toBe("my brother sold our shared land and then he filed a case against me");
    const r = replyFor(d, { heard: "", lang: "en", actions: CASE_PAGE, via: "rules" });
    expect(r.say).toContain("“my brother sold our shared land and then he filed a case against me”");
  });

  it("their words in every language", () => {
    for (const lang of LANG_CODES) {
      const phrase = PHRASES.write_story[lang]![0];
      const d = pick(`${phrase}, abc def`);
      expect(d.type === "confirm" && d.chosen, lang).toMatchObject({ id: "write_story", text: "abc def" });
      expect(startsDictation(`${phrase} abc and then tell me`), lang).toBe(true);
    }
  });

  it("the command with nothing after it: asks what happened, in their language", () => {
    for (const lang of LANG_CODES) {
      const d = pick(PHRASES.write_story[lang]![0]);
      expect(d.type, lang).toBe("ask");
      expect(replyFor(d, { heard: "", lang, actions: CASE_PAGE, via: "rules" }).say).toBe(COMMAND_WORDS[lang].needStory);
    }
  });

  it("dictation keeps long accounts whole (up to 1000 characters)", () => {
    const long = "x".repeat(900);
    const write = CASE_PAGE.find((a) => a.id === "write_story")!;
    expect(dictated(`in my words ${long}`, write)).toHaveLength(900);
  });

  it("no update waiting: said so in their language, nothing changes", () => {
    for (const lang of LANG_CODES) {
      const page = CASE_PAGE.map((a) => (a.id === "accept_update" ? act("accept_update", "read", { answer: COMMAND_WORDS[lang].noUpdateWaiting }) : a));
      const d = matchCommand({ text: PHRASES.accept_update[lang]![0], actions: page, today: TODAY });
      expect(d.type, lang).toBe("do");
      expect(replyFor(d, { heard: "", lang, actions: page, via: "rules" }).say).toBe(COMMAND_WORDS[lang].noUpdateWaiting);
    }
  });

  it("every language has its words", () => {
    for (const lang of LANG_CODES) {
      for (const id of ["open_file", "open_rules", "open_sources", "read_about", "read_why", "accept_update", "decline_update", "write_story"]) expect(PHRASES[id][lang]?.length, `${lang} ${id}`).toBeGreaterThan(0);
      expect(COMMAND_WORDS[lang].needStory.length).toBeGreaterThan(10);
      expect(COMMAND_WORDS[lang].noUpdateWaiting.length).toBeGreaterThan(10);
    }
  });
});

describe("a lawyer's longer commands: several clients, groups, 'them', and what to send", () => {
  const clients = [
    { id: "3", name: "Meena Devi", aliases: ["Meena Devi vs Rakesh Kumar"], tags: ["week"] },
    { id: "1", name: "Ram Prasad", aliases: ["Ram Prasad vs Shyam Lal"], tags: ["tomorrow", "week"] },
    { id: "5", name: "Sita Kumari", aliases: ["Sita Kumari vs State"], tags: ["tomorrow", "week"] },
  ];
  const many = { targets: clients, multi: true };
  const LAWYER: PageAction[] = [
    act("update_cases", "set", { changes: true, label: "Update cases", needs: ["target", "update"], ...many }),
    act("propose_stage", "set", { changes: true, label: "Send for approval: stage", needs: ["target", "stage"], ...many }),
    act("propose_next_date", "set", { changes: true, label: "Send for approval: next date", needs: ["target", "date"], ...many }),
    act("message_client", "send", { changes: true, label: "Send a note", needs: ["target", "text"], ...many }),
    act("remind_client", "send", { changes: true, label: "Send a reminder", needs: ["target", "date"], dateDefault: "today", ...many }),
    act("open_client", "open", { targets: clients, needs: ["target"] }),
    act("show_tomorrow", "read", { answer: "Two hearings tomorrow." }),
    act("lawyer_requests"),
  ];
  const say = (text: string, context?: string[]) => matchCommand({ text, actions: LAWYER, today: TODAY, context });
  const ids = (text: string) => targetsNamed(clients, text).map((t) => t.id);

  it("names several clients, a group, or all of them", () => {
    expect(ids("Ram Prasad and Meena Devi")).toEqual(["1", "3"]);
    expect(ids("tomorrow's cases")).toEqual(["1", "5"]);
    expect(ids("kal ki sunwai wale clients")).toEqual(["1", "5"]);
    expect(ids("this week's hearings")).toEqual(["3", "1", "5"]);
    expect(ids("all my clients")).toEqual(["3", "1", "5"]);
    expect(ids("सभी क्लाइंट को")).toEqual(["3", "1", "5"]);
    expect(ids("sabhi clients ko")).toEqual(["3", "1", "5"]);
  });

  it("'all' about the documents is not all the clients", () => {
    expect(ids("tell Meena to bring all the documents")).toEqual(["3"]);
    expect(ids("Meena ko bolo saare documents le aaye")).toEqual(["3"]);
  });

  it("'take the following cases and update them', all in one go", () => {
    const d = say("Take the following cases and update them: Ram Prasad and Meena Devi, next date 20 January, arguments");
    expect(d).toMatchObject({ type: "confirm", chosen: { id: "update_cases", targets: ["1", "3"], date: "2027-01-20", stage: "arguments" } });
    if (d.type !== "confirm") throw new Error();
    expect(readBack(d.action, d.chosen, "en")).toBe("Update cases: Ram Prasad and Meena Devi, 20 January 2027, Arguments.");
  });

  it("…or a bit at a time: which clients, then what", () => {
    const first = say("take the following cases and update them");
    expect(first).toMatchObject({ type: "ask", missing: "target" });
    expect(replyFor(first, { heard: "", lang: "en", actions: LAWYER, via: "rules" }).say).toMatch(/^Which clients\? .*Meena Devi, Ram Prasad, Sita Kumari$/);
    if (first.type !== "ask") throw new Error();
    const second = proceed(first.chosen!, "Ram Prasad and Sita", LAWYER, TODAY);
    expect(second).toMatchObject({ type: "ask", missing: "update", chosen: { targets: ["1", "5"] } });
    if (second?.type !== "ask") throw new Error();
    expect(replyFor(second, { heard: "", lang: "en", actions: LAWYER, via: "rules" }).say).toMatch(/^What is the update\?/);
    expect(proceed(second.chosen!, "stage is evidence", LAWYER, TODAY)).toMatchObject({ type: "confirm", chosen: { id: "update_cases", targets: ["1", "5"], stage: "evidence" } });
    // Saying nothing that helps: not taken as the answer.
    expect(proceed(second.chosen!, "hmm", LAWYER, TODAY)).toBeUndefined();
  });

  it("'send them another reminder for this case': the client just spoken about, today", () => {
    expect(say("send them another reminder for this case", ["3"])).toMatchObject({ type: "confirm", chosen: { id: "remind_client", target: "3", date: TODAY } });
    expect(say("send them another reminder", ["1", "5"])).toMatchObject({ type: "confirm", chosen: { id: "remind_client", targets: ["1", "5"], date: TODAY } });
    // Nobody spoken about yet: asks who.
    expect(say("send them another reminder")).toMatchObject({ type: "ask", missing: "target" });
    // With nothing to say, the page's own reminder words are used.
    const d = say("send them another reminder", ["3"]);
    expect(d.type === "confirm" && d.chosen.text).toBeFalsy();
  });

  it("a reminder to tomorrow's cases", () => {
    expect(say("send another reminder to tomorrow's cases")).toMatchObject({ type: "confirm", chosen: { id: "remind_client", targets: ["1", "5"] } });
  });

  it("'ask them to submit the following documents': the whole list, said to the client", () => {
    const text = "Ask them to submit the following documents: sale deed, Aadhaar card and the last tax receipt";
    expect(say(text, ["1"])).toMatchObject({ type: "confirm", chosen: { id: "message_client", target: "1", text: "Please submit the following documents: sale deed, Aadhaar card and the last tax receipt" } });
    expect(messageText("Ask Meena Devi to submit the following documents: sale deed and the tax receipt", clients[0])).toBe("Please submit the following documents: sale deed and the tax receipt");
  });

  it("a message to several, word for word after 'that'", () => {
    expect(say("message all my clients that the court is closed on Monday because of the strike")).toMatchObject({
      type: "confirm",
      chosen: { id: "message_client", targets: ["3", "1", "5"], text: "the court is closed on Monday because of the strike" },
    });
    expect(say("tell Ram Prasad and Sita that the hearing has moved to Wednesday")).toMatchObject({ chosen: { targets: ["1", "5"], text: "the hearing has moved to Wednesday" } });
    expect(say("Meena ko bolo ki sale deed le kar aaye")).toMatchObject({ chosen: { id: "message_client", target: "3", text: "sale deed le kar aaye" } });
  });

  it("several next dates and stages at once", () => {
    expect(say("next date for Ram Prasad and Meena is 20 January")).toMatchObject({ chosen: { id: "propose_next_date", targets: ["1", "3"], date: "2027-01-20" } });
    expect(say("move tomorrow's cases to arguments")).toMatchObject({ chosen: { id: "propose_stage", targets: ["1", "5"], stage: "arguments" } });
  });

  it("Hindi: a reminder to all, tomorrow, with nothing else to say", () => {
    const d = say("sabhi clients ko kal yaad dilao");
    expect(d).toMatchObject({ type: "confirm", chosen: { id: "remind_client", targets: ["3", "1", "5"], date: "2026-12-13" } });
    expect(d.type === "confirm" && d.chosen.text).toBeFalsy();
  });

  it("the read-back names everyone, in the language of the reply", () => {
    const d = say("message Ram Prasad and Meena Devi: bring the receipts");
    if (d.type !== "confirm") throw new Error();
    expect(readBack(d.action, d.chosen, "en")).toContain("Ram Prasad and Meena Devi");
    expect(readBack(d.action, d.chosen, "hi")).toContain("Ram Prasad और Meena Devi");
  });

  it("the new words exist in every language", () => {
    for (const lang of LANG_CODES) {
      expect(COMMAND_WORDS[lang].whichClients, lang).toBeTruthy();
      expect(COMMAND_WORDS[lang].needUpdate, lang).toBeTruthy();
    }
  });
});

describe("the lawyer's commands in all ten languages", () => {
  // As the lawyer's pages register them, in the same order.
  const clients = [
    { id: "3", name: "Meena Devi", aliases: ["Meena Devi vs Rakesh Kumar"], tags: ["week"] },
    { id: "1", name: "Ram Prasad", aliases: ["Ram Prasad vs Shyam Lal"], tags: ["tomorrow", "week"] },
  ];
  const many = { targets: clients, multi: true };
  const LAWYER: PageAction[] = [
    act("lawyer_overview"),
    act("lawyer_cases"),
    act("lawyer_requests"),
    act("lawyer_reminders"),
    act("lawyer_volunteer"),
    act("show_tomorrow", "read"),
    act("open_client", "open", { targets: clients, needs: ["target"] }),
    act("update_cases", "set", { changes: true, label: "Update cases", needs: ["target", "update"], ...many }),
    act("propose_stage", "set", { changes: true, label: "Move case to stage", needs: ["target", "stage"], ...many }),
    act("propose_next_date", "set", { changes: true, label: "Set next date", needs: ["target", "date"], ...many }),
    act("message_client", "send", { changes: true, label: "Send a note", needs: ["target", "text"], ...many }),
    act("remind_client", "send", { changes: true, label: "Send a reminder", needs: ["target", "date"], dateDefault: "today", ...many }),
    act("take_next", "set", { changes: true, label: "Take the next volunteer request" }),
    act("read_reminders", "read"),
  ];
  const decide = (text: string, context?: string[]) => matchCommand({ text, actions: LAWYER, today: TODAY, context });

  it("every lawyer command's chip phrase picks that command, in every language", () => {
    for (const lang of LANG_CODES) {
      for (const a of LAWYER) {
        const phrase = PHRASES[a.id]?.[lang]?.[0];
        expect(phrase, `${a.id} has a ${lang} phrase`).toBeTruthy();
        expect(actionOf(decide(phrase!)), `${lang}: "${phrase}"`).toBe(a.id);
      }
    }
  });

  // One whole command per language: several clients, a date, a stage, a message.
  const SAID: Record<string, { text: string; context?: string[]; want: Record<string, unknown> }[]> = {
    hi: [
      { text: "सभी क्लाइंट को संदेश भेजो कि सोमवार को कोर्ट बंद है", want: { id: "message_client", targets: ["3", "1"] } },
      { text: "Meena aur Ram ki agli tareekh 20 January", want: { id: "propose_next_date", targets: ["3", "1"], date: "2027-01-20" } },
    ],
    bn: [{ text: "আবার রিমাইন্ডার পাঠাও", context: ["3"], want: { id: "remind_client", target: "3", date: TODAY } }],
    ta: [{ text: "மீண்டும் நினைவூட்டல் அனுப்பு", context: ["1"], want: { id: "remind_client", target: "1" } }],
    mr: [{ text: "पुन्हा रिमाइंडर पाठवा", context: ["1"], want: { id: "remind_client", target: "1" } }],
    te: [{ text: "ఈ కేసులను అప్డేట్ చేయి", want: { id: "update_cases" } }],
    gu: [{ text: "ફરી રિમાઇન્ડર મોકલો", context: ["3"], want: { id: "remind_client", target: "3" } }],
    kn: [{ text: "ಮತ್ತೆ ಜ್ಞಾಪನೆ ಕಳುಹಿಸಿ", context: ["3"], want: { id: "remind_client", target: "3" } }],
    ml: [{ text: "വീണ്ടും ഓർമ്മപ്പെടുത്തൽ അയയ്ക്കൂ", context: ["1"], want: { id: "remind_client", target: "1" } }],
    pa: [{ text: "ਫਿਰ ਰਿਮਾਈਂਡਰ ਭੇਜੋ", context: ["1"], want: { id: "remind_client", target: "1" } }],
  };
  for (const [lang, cases] of Object.entries(SAID)) {
    it(`${lang}: whole commands`, () => {
      for (const c of cases) {
        const d = decide(c.text, c.context);
        expect(d.type === "confirm" || d.type === "ask", c.text).toBe(true);
        expect("chosen" in d ? d.chosen : undefined, c.text).toMatchObject(c.want);
      }
    });
  }

  it("Telugu and Kannada words match with or without the invisible joiner", () => {
    expect(actionOf(decide("ఈ కేసులను అప్డేట్ చేయి"))).toBe("update_cases");
    expect(actionOf(decide("ಈ ಪ್ರಕರಣಗಳನ್ನು ಅಪ್ಡೇಟ್ ಮಾಡಿ"))).toBe("update_cases");
  });

  it("the verb at the end is not sent as part of the message", () => {
    const d = decide("मीना को बोलो सेल डीड लेकर आना को बोलो");
    expect(d).toMatchObject({ chosen: { id: "message_client" } });
    expect(d.type === "confirm" && d.chosen.text).not.toMatch(/बोलो$/);
  });

  it("the read-back is in the language spoken", () => {
    const d = decide("next date for Ram Prasad and Meena is 20 January");
    if (d.type !== "confirm") throw new Error();
    for (const lang of LANG_CODES) expect(readBack(d.action, d.chosen, lang).startsWith(LAWYER_VOICE[lang].labels.propose_next_date), lang).toBe(true);
  });

  it("every spoken reply exists in every language", () => {
    for (const lang of LANG_CODES) {
      const w = LAWYER_VOICE[lang];
      for (const v of [w.whichClient, w.noHearingsTomorrow, w.today, w.volunteerHere, w.remindersHere, w.nobodyWaiting, w.taken, w.reminderText, ...Object.values(w.labels)]) expect(v, lang).toBeTruthy();
      for (const f of [w.sentToApprove, w.sent, w.reminderSet, w.reminderSent, w.notSent, w.takenSaid]) expect(f("Meena Devi"), lang).toContain("Meena Devi");
      expect(w.hearingsTomorrow(2, "Meena Devi, Patna"), lang).toContain("Meena Devi");
      expect(w.reminderItem("X", "Meena Devi", "bring the deed"), lang).toContain("bring the deed");
    }
  });
});
