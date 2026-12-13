// Fixes from the whole-branch review: kept cases can be picked and removed,
// questions with "vs" aren't saved as cases, the date question isn't "my
// cases", a claimed link doesn't show the browser's earlier turns, and the
// usage page answers even when the database hangs.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/server", () => ({ after: (fn: () => unknown) => void Promise.resolve().then(fn) }));
vi.mock("@/adapters/usage-checks", async (orig) => {
  const real = await orig<typeof import("@/adapters/usage-checks")>();
  return { ...real, databaseCheck: () => (globalThis as { __hangDb?: boolean }).__hangDb ? new Promise(() => undefined) : real.databaseCheck() };
});

import { partiesFrom } from "@/core/nlu/parties";
import { understandByRules } from "@/core/nlu/rules";
import { phrases } from "@/core/i18n/phrases";
import { reloadConfig } from "@/platform/config";
import { useMemoryDbForTests } from "@/platform/db";
import { caseFile } from "@/platform/repositories/case-file";
import { linkService } from "@/services/link-service";
import { accounts } from "@/services/accounts";
import { signedIn } from "./support/sign-in";
import { runTurn } from "@/services/turn-service";

// A signed-in account: the web routes read it from the session cookie.
const WEB = "u:review-web";
let COOKIE = "";

beforeEach(async () => {
  for (const k of Object.keys(process.env)) if (/_API_KEY$|^TWILIO_|^TELEGRAM_|^ECOURTS_|^FIRECRAWL/.test(k)) delete process.env[k];
  reloadConfig();
  await useMemoryDbForTests();
  (globalThis as { __tareekhBuckets?: Map<string, unknown> }).__tareekhBuckets?.clear();
  COOKIE = (await signedIn("review-web")).cookie;
});
afterEach(() => {
  (globalThis as { __hangDb?: boolean }).__hangDb = false;
  vi.restoreAllMocks();
});

describe("cases kept from a paper or a description", () => {
  it("can be picked from My cases on the web (the turn route accepts the id)", async () => {
    await caseFile.record(WEB, { cnr: "PAPER-0A1B2C3D4E", title: "Zoya Fernandes vs Iqbal Qureshi", court: "Gaya civil court", source: "said" });
    await runTurn({ sessionId: WEB, channel: "web", text: "my cases", source: "typed", lang: "en" }); // lists it as an option
    const { POST } = await import("@/app/api/v1/turn/route");
    const form = new FormData();
    form.set("sessionId", WEB);
    form.set("action", "choose");
    form.set("choice", "PAPER-0A1B2C3D4E");
    form.set("lang", "en");
    const res = await POST(new Request("http://x/api/v1/turn", { method: "POST", body: form, headers: { cookie: COOKIE } }), {});
    expect(res.status).toBe(200);
    const body = (await res.json()) as { text: string };
    expect(body.text).toContain("Zoya Fernandes vs Iqbal Qureshi");
    expect(body.text).toContain(phrases("en").notCheckedYet);
  });

  it("can be removed from My cases for good", async () => {
    await caseFile.record(WEB, { cnr: "PAPER-0A1B2C3D4E", title: "A vs B", source: "said" });
    const { DELETE } = await import("@/app/api/v1/cases/mine/route");
    const res = await DELETE(new Request("http://x/api/v1/cases/mine", { method: "DELETE", headers: { cookie: COOKIE, "Content-Type": "application/json" }, body: JSON.stringify({ cnr: "PAPER-0A1B2C3D4E" }) }), {});
    expect(res.status).toBe(200);
    expect(await caseFile.list(WEB)).toEqual([]);
  });

  it("a question that has 'vs' in it isn't taken for two parties", async () => {
    expect(partiesFrom("What happens in State vs accused bail hearing?")).toBeNull();
    expect(partiesFrom("Is a will stronger vs a gift deed in court")).toBeNull();
    expect(partiesFrom("क्या राज्य बनाम आरोपी में जमानत मिलती है?")).toBeNull();
    const r = await runTurn({ sessionId: WEB, channel: "web", text: "What happens in State vs accused bail hearing?", source: "typed", lang: "en" });
    expect(r.text).not.toContain(phrases("en").notCheckedYet);
    expect(await caseFile.list(WEB)).toEqual([]);
  });
});

describe("the date question", () => {
  it("'my case's date' asks for the date, not for the list of cases", () => {
    for (const t of ["मेरे केस की तारीख", "mere case ki tareekh", "my cases date", "मेरे केस कब है"]) expect(understandByRules(t, "idle").intent, t).not.toBe("history");
    expect(understandByRules("मेरे केस", "idle").intent).toBe("history");
  });
});

describe("an account linked to Telegram", () => {
  it("its Telegram chat shows what was said on Telegram, not in the app", async () => {
    const made = await accounts.signIn("review01", "Asha", true);
    if ("problem" in made) throw new Error(made.problem);
    const owner = `u:${made.user.id}`;
    await runTurn({ sessionId: owner, channel: "web", text: "Ram Prasad vs Shyam Lal Patna", source: "typed", lang: "en" });
    await linkService.join(owner, "tg-90");
    await runTurn({ sessionId: "tg-90", channel: "telegram", text: "hello", source: "telegram", lang: "en", phone: "tg:90" });
    const { GET } = await import("@/app/api/v1/history/route");
    const body = (await (await GET(new Request("http://x/api/v1/history", { headers: { cookie: `tareekh_user=${made.token}` } }), {})).json()) as { messages: { text: string }[] };
    expect(body.messages.map((m) => m.text)).not.toContain("Ram Prasad vs Shyam Lal Patna");
    expect(body.messages.map((m) => m.text)).toContain("hello");
  });
});

describe("the usage page", () => {
  it("answers within about 6 seconds when the database hangs, and says why", async () => {
    (globalThis as { __hangDb?: boolean }).__hangDb = true;
    const { usageReport } = await import("@/services/usage-service");
    const t0 = Date.now();
    const report = await usageReport({ fresh: true });
    expect(Date.now() - t0).toBeLessThan(6_500);
    const db = report.services.find((s) => s.id === "database");
    expect(db?.live?.headline ?? "").toMatch(/time|reach|answer/i);
  }, 10_000);
});
