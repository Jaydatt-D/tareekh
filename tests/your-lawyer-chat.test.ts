// "Who is my lawyer?" in the chat: the lawyer the person linked to the case
// in Tareekh is named, not only the court record's list. The models are
// stubbed: no API is called.

import crypto from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { llm } from "@/adapters";
import { sampleCases } from "@/adapters/courts/sample-data";
import { reloadConfig } from "@/platform/config";
import { useMemoryDbForTests } from "@/platform/db";
import { clientSide, lawyerAccounts, lawyerSide } from "@/services/lawyer-service";
import { runTurn } from "@/services/turn-service";

beforeEach(async () => {
  for (const k of Object.keys(process.env)) if (/_API_KEY$|^TELEGRAM_|^ECOURTS_/.test(k)) delete process.env[k];
  reloadConfig();
  await useMemoryDbForTests();
  vi.restoreAllMocks();
  vi.spyOn(llm, "available").mockReturnValue(false);
});

const known = () => sampleCases().find((c) => c.petitioners[0].name === "Ram Prasad")!;
const typed = (sid: string, text: string, lang = "en") => runTurn({ sessionId: sid, channel: "web", text, source: "typed", lang } as never);

async function linkLawyer(owner: string, cnr: string, name: string) {
  const l = await lawyerAccounts.create({ name, enrolment: `T/${crypto.randomInt(1e6)}/2020` });
  const { code } = await clientSide.shareCode(owner, cnr, "en");
  await lawyerSide.addClient(l.id, code);
}

describe("who is my lawyer", () => {
  it("names the lawyer they linked in Tareekh", async () => {
    const sid = `yl-${crypto.randomUUID()}`;
    await typed(sid, known().cnr);
    await typed(sid, "yes");
    await linkLawyer(sid, known().cnr, "Adv. Meera Sinha");
    const r = await typed(sid, "who is my lawyer?");
    expect(r.text).toContain("Adv. Meera Sinha");
    expect(r.text).not.toContain("doesn't list a lawyer");
  });

  it("in Hindi too", async () => {
    const sid = `yl-${crypto.randomUUID()}`;
    await typed(sid, known().cnr, "hi");
    await typed(sid, "हाँ", "hi");
    await linkLawyer(sid, known().cnr, "Adv. Meera Sinha");
    const r = await typed(sid, "मेरा वकील कौन है?", "hi");
    expect(r.text).toContain("Adv. Meera Sinha");
  });

  it("someone else's case: their lawyer is not named", async () => {
    await linkLawyer(`other-${crypto.randomUUID()}`, known().cnr, "Adv. Hidden");
    const sid = `yl-${crypto.randomUUID()}`;
    await typed(sid, known().cnr);
    const r = await typed(sid, "who is my lawyer?");
    expect(r.text).not.toContain("Adv. Hidden");
  });
});
