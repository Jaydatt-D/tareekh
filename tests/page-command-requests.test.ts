// "Speak a command" with real requests: two things in one go, "add a case of
// Murugan vs Selvi to my cases" (handed to the chat, which adds it without
// eCourts), and "has my lawyer sent anything" on any page. No model is
// reached: llm says it is unavailable, so only the rules answer.

import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/adapters", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/adapters")>();
  return { ...real, llm: { ...real.llm, available: () => false } };
});

import { POST } from "@/app/api/v1/command/route";
import { namesInRequest } from "@/core/nlu/add-case";
import { partiesFrom } from "@/core/nlu/parties";
import { asksLawyerNews, splitRequests } from "@/core/voice-commands/global-words";
import type { CommandReply, PageAction } from "@/core/voice-commands/types";
import { reloadConfig } from "@/platform/config";
import { useMemoryDbForTests } from "@/platform/db";
import { clientSide, lawyerAccounts, lawyerSide } from "@/services/lawyer-service";
import { runTurn } from "@/services/turn-service";
import { signedIn } from "./support/sign-in";

const CNR = "BRPT010012342023";
const ACTIONS: PageAction[] = [
  { id: "my_cases", kind: "go", changes: false, label: "My cases" },
  { id: "add_case", kind: "go", changes: false, label: "Add a case" },
  { id: "read_next", kind: "read", changes: false, label: "Next date", answer: "Your next date is 20 December." },
  { id: "what_can_i_say", kind: "read", changes: false, label: "What can I say" },
];

let n = 0;
async function command(text: string, cookie?: string, page = "/cases"): Promise<CommandReply> {
  const f = new FormData();
  f.set("text", text);
  f.set("lang", "en");
  f.set("page", page);
  f.set("actions", JSON.stringify(ACTIONS));
  const headers: Record<string, string> = { "x-forwarded-for": `10.1.0.${++n}` };
  if (cookie) headers.cookie = cookie;
  const res = await POST(new Request("http://x/api/v1/command", { method: "POST", body: f, headers }), {});
  expect(res.status).toBe(200);
  return (await res.json()) as CommandReply;
}

beforeEach(async () => {
  for (const k of Object.keys(process.env)) if (/_API_KEY$|^TWILIO_|^TELEGRAM_|^ECOURTS_/.test(k)) delete process.env[k];
  reloadConfig();
  await useMemoryDbForTests();
});

describe("reading a request", () => {
  it("splits two requests said together, but not names joined by and", () => {
    expect(splitRequests("can u add a case of murugan vs selvi to my cases, and see if lawyer has sent anything")).toEqual([
      "can u add a case of murugan vs selvi to my cases",
      "see if lawyer has sent anything",
    ]);
    expect(splitRequests("open my cases and tell me the next date")).toEqual(["open my cases", "tell me the next date"]);
    expect(splitRequests("Ram and Shyam case")).toEqual(["Ram and Shyam case"]);
    expect(splitRequests("mera naya case jodo murugan banam selvi aur dekho vakil ne kuch bheja kya")).toHaveLength(2);
  });

  it("finds both sides inside a request", () => {
    expect(namesInRequest("can u add a case of murugan vs selvi to my cases", partiesFrom)).toMatchObject({ petitioner: "murugan", respondent: "selvi" });
    expect(namesInRequest("add murugan vs selvi as a new case", partiesFrom)).toMatchObject({ petitioner: "murugan", respondent: "selvi" });
    expect(namesInRequest("mera naya case jodo murugan banam selvi", partiesFrom)).toMatchObject({ petitioner: "murugan", respondent: "selvi" });
    expect(namesInRequest("add a new case", partiesFrom)).toBeNull();
  });

  it("knows an ask about the lawyer", () => {
    for (const t of ["see if lawyer has sent anything", "has my advocate sent a message", "vakil ne kuch bheja kya", "क्या वकील ने कुछ भेजा"]) expect(asksLawyerNews(t)).toBe(true);
    for (const t of ["open my cases", "who is the lawyer", "add a case", "should I hire a new lawyer?", "should I send my lawyer a note?"]) expect(asksLawyerNews(t)).toBe(false);
  });
});

describe("the page mic", () => {
  it("does both: hands the new case to the chat and says what the lawyer sent", async () => {
    const { owner, cookie } = await signedIn("pmic1");
    const l = await lawyerAccounts.create({ name: "Adv. Kumar", enrolment: "K/1/2020" });
    const { code } = await clientSide.shareCode(owner, CNR, "en", "Murugan");
    const link = await lawyerSide.addClient(l.id, code);
    await lawyerSide.message(l.id, link.id, { kind: "note", text: "Bring the rent receipts." });

    const r = await command("can u add a case of murugan vs selvi to my cases, and see if lawyer has sent anything", cookie);
    expect(r.do).toEqual({ id: "ask_chat", text: "can u add a case of murugan vs selvi to my cases" });
    expect(r.say).toContain("Adv. Kumar");
    expect(r.say).toContain("Bring the rent receipts.");
    expect(r.say).toContain("chat");
    expect(r.confirm).toBeFalsy();
  });

  it("says plainly when there is no lawyer, or nothing new, or no sign-in", async () => {
    expect((await command("has my lawyer sent anything")).say).toMatch(/sign in/i);
    const { owner, cookie } = await signedIn("pmic2");
    expect((await command("has my lawyer sent anything", cookie)).say).toMatch(/none of your cases has a lawyer/i);
    const l = await lawyerAccounts.create({ name: "Adv. Rao", enrolment: "R/2/2020" });
    await lawyerSide.addClient(l.id, (await clientSide.shareCode(owner, CNR, "en")).code);
    expect((await command("has my lawyer sent anything", cookie)).say).toMatch(/hasn't sent anything/);
  });

  it("still does the page's own commands, one after the other", async () => {
    const r = await command("open my cases and tell me the next date");
    expect(r.say).toContain("Your next date is 20 December.");
    expect(r.do?.id).toBe("my_cases");
  });

  it("'add a case' with no names stays the page's own action", async () => {
    expect((await command("add a case")).do?.id).toBe("add_case");
  });

  it("a request no page action covers goes to the chat instead of a shrug", async () => {
    const r = await command("why was my hearing adjourned last time");
    expect(r.do?.id).toBe("ask_chat");
  });
});

describe("the chat takes it from there", () => {
  it("adds Murugan vs Selvi with the names already heard, no eCourts", async () => {
    const { owner } = await signedIn("pmic3");
    const r = await runTurn({ sessionId: owner, channel: "web", source: "typed", lang: "en", text: "can u add a case of murugan vs selvi to my cases" } as never);
    expect(r.text).toMatch(/which court/i);
    expect(r.text).not.toMatch(/who are the two sides/i);
  });

  it("answers what the lawyer sent", async () => {
    const { owner } = await signedIn("pmic4");
    const l = await lawyerAccounts.create({ name: "Adv. Iyer", enrolment: "I/3/2020" });
    const link = await lawyerSide.addClient(l.id, (await clientSide.shareCode(owner, CNR, "en")).code);
    await lawyerSide.message(l.id, link.id, { kind: "reminder", text: "Hearing is on Monday." });
    const r = await runTurn({ sessionId: owner, channel: "web", source: "typed", lang: "en", text: "has my lawyer sent anything?" } as never);
    expect(r.text).toContain("Hearing is on Monday.");
  });
});

describe("the lawyer's pages", () => {
  it("keep to their own actions: nothing goes to the person's chat", async () => {
    const r = await command("why was my hearing adjourned last time", undefined, "/lawyer");
    expect(r.do?.id).not.toBe("ask_chat");
    expect(r.via).toBe("none");
  });
});
