// Several chats on one device: each chat says which case it is about, a new
// chat forgets the last one's case, and a case can open its own chat.

import { beforeEach, describe, expect, it } from "vitest";
import { useMemoryDbForTests } from "@/platform/db";
import { sessions } from "@/platform/repositories/sessions";
import { runTurn } from "@/services/turn-service";

const RAM = "BRPT010012342023"; // next date 13 December
const SITA = "BRPU020045672022"; // another case

beforeEach(async () => {
  await useMemoryDbForTests();
});

async function opened(id: string, cnr: string) {
  const s = await sessions.getOrCreate(id, "web", "en");
  s.lastCnr = cnr;
  s.langPinned = true;
  await sessions.save(s);
}

describe("chats", () => {
  it("'open this case' answers about that case at once, with no 'is this your case?'", async () => {
    const r = await runTurn({ sessionId: "chat-open", channel: "web", action: "open_case", cnr: SITA, lang: "en" });
    expect(r.kind).toBe("answer");
    expect(r.card?.cnr).toBe(SITA);
    expect((await sessions.get("chat-open"))?.lastCnr).toBe(SITA);
  });

  it("a chat about one case asks about that case, even after another chat opened a different one", async () => {
    await opened("chat-focus", RAM);
    const r = await runTurn({ sessionId: "chat-focus", channel: "web", text: "when is the next date?", cnr: SITA, lang: "en" });
    expect((await sessions.get("chat-focus"))?.lastCnr).toBe(SITA);
    expect(r.text).not.toContain("13 December");
  });

  it("a new chat forgets the last chat's case", async () => {
    await opened("chat-fresh", RAM);
    const r = await runTurn({ sessionId: "chat-fresh", channel: "web", text: "when is the next date?", fresh: true, lang: "en" });
    expect((await sessions.get("chat-fresh"))?.lastCnr).toBeUndefined();
    expect(r.text).not.toContain("13 December");
  });

  it("a made-up case number is not opened", async () => {
    const r = await runTurn({ sessionId: "chat-bad", channel: "web", action: "open_case", cnr: "not-a-cnr", lang: "en" });
    expect(r.kind).not.toBe("answer");
    expect((await sessions.get("chat-bad"))?.lastCnr).toBeUndefined();
  });
});
