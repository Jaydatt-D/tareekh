// "My old cases": the case file, in the app and the bot, and the shared history.

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { reloadConfig } from "@/platform/config";
import { useMemoryDbForTests } from "@/platform/db";
import { caseFile } from "@/platform/repositories/case-file";
import { understandByRules } from "@/core/nlu/rules";
import { newSession } from "@/platform/repositories/sessions";
import { phrases } from "@/core/i18n/phrases";
import { linkService } from "@/services/link-service";
import { runTurn } from "@/services/turn-service";
import { GET as history } from "@/app/api/v1/history/route";
import { GET as mine } from "@/app/api/v1/cases/mine/route";

const saved = { ...process.env };
const WEB = "web-history-0001";

beforeEach(async () => {
  for (const k of Object.keys(process.env)) if (/_API_KEY$|^TWILIO_|^TELEGRAM_|^ECOURTS_/.test(k)) delete process.env[k];
  reloadConfig();
  await useMemoryDbForTests();
});
afterEach(() => {
  process.env = { ...saved };
  reloadConfig();
});

const web = (text?: string, extra: Record<string, unknown> = {}) => runTurn({ sessionId: WEB, channel: "web", text, source: "typed", lang: "en", ...extra });

async function fileTwo() {
  await caseFile.record(WEB, { cnr: "DLND010045672022", title: "Sunita Devi vs Rakesh Kumar", court: "Delhi court", nextDate: "2026-12-20" }, "2026-12-01T10:00:00.000Z");
  await caseFile.record(WEB, { cnr: "BRPT010012342023", title: "Ram Prasad vs Shyam Lal", court: "Patna Civil Court", nextDate: "2026-12-14" }, "2026-12-09T10:00:00.000Z");
}

describe("older cases in the conversation", () => {
  it("'my old cases' lists the case file newest first, as options", async () => {
    await fileTwo();
    const r = await web("my old cases");
    expect(r.kind).toBe("choose");
    expect(r.text).toContain(phrases("en").historyList(2));
    expect(r.options?.map((o) => o.cnr)).toEqual(["BRPT010012342023", "DLND010045672022"]);
    expect(r.options?.[0].label).toMatch(/Ram Prasad vs Shyam Lal.*Patna Civil Court/);
  });

  it("picking one answers for that case", async () => {
    await fileTwo();
    await web("my cases");
    const r = await web(undefined, { action: "choose", choice: "BRPT010012342023" });
    expect(r.kind).toBe("confirm");
    expect(r.confirm?.cnr).toBe("BRPT010012342023");
    expect((await web(undefined, { action: "yes" })).card?.cnr).toBe("BRPT010012342023");
  });

  it("an empty case file says so", async () => {
    const r = await web("what did you tell me last time");
    expect(r.text).toBe(phrases("en").historyEmpty);
  });

  it("Hindi, Tamil and other phrasings are understood", () => {
    const s = newSession("x-history-1", "web", "hi");
    for (const said of ["मेरे केस", "पिछली बार क्या बताया", "pichla case", "purane case dikhao", "என் வழக்குகள்", "నా కేసులు", "મારા કેસ", "ನನ್ನ ಪ್ರಕರಣಗಳು", "എന്റെ കേസുകൾ", "ਮੇਰੇ ਕੇਸ", "আমার মামলা", "आधीचे केस", "my old cases", "what did you tell me last time", "/history", "/mycases"]) {
      expect(understandByRules(said, "idle", "hi").intent, said).toBe("history");
    }
  });

  it("'my case is in Patna' is not a history request", () => {
    const s = newSession("x-history-2", "web", "en");
    expect(understandByRules("my case is in Patna", "idle", "en").intent).not.toBe("history");
    expect(understandByRules("Ram Prasad vs Shyam Lal previous date", "idle", "en").intent).not.toBe("history");
  });
});

describe("history and case file routes", () => {
  it("history returns both channels' turns for a linked browser only", async () => {
    await runTurn({ sessionId: "tg-42", channel: "telegram", text: "Ram Prasad vs Shyam Lal Patna", source: "telegram", lang: "en", phone: "tg:42" });
    const before = (await (await history(new Request("http://x/api/v1/history", { headers: { "X-Session-Id": WEB } }), {})).json()) as { messages: unknown[] };
    expect(before.messages).toEqual([]);
    await linkService.join(WEB, "tg-42");
    await web("yes");
    const after = (await (await history(new Request("http://x/api/v1/history", { headers: { "X-Session-Id": WEB } }), {})).json()) as { messages: { channel: string; who: string; text: string }[] };
    expect(after.messages.map((m) => `${m.channel}:${m.who}`)).toEqual(["telegram:you", "telegram:tareekh", "web:you", "web:tareekh"]);
    expect(after.messages[0].text).toBe("Ram Prasad vs Shyam Lal Patna");
    expect((await history(new Request("http://x/api/v1/history", { headers: { "X-Session-Id": "tg-42" } }), {})).status).toBe(400);
    // Not in the address: addresses end up in access logs.
    expect((await history(new Request(`http://x/api/v1/history?sessionId=${WEB}`), {})).status).toBe(400);
  });

  it("cases/mine returns the case file", async () => {
    await fileTwo();
    const body = (await (await mine(new Request("http://x/api/v1/cases/mine", { headers: { "X-Session-Id": WEB } }), {})).json()) as { cases: { cnr: string }[] };
    expect(body.cases.map((c) => c.cnr)).toEqual(["BRPT010012342023", "DLND010045672022"]);
  });
});
