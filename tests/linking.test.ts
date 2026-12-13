// Accounts and Telegram: who can see what. Each account sees only its own
// cases, chats and reminders. The server reads who someone is from its own
// session cookie, never from an id the browser sends. A Telegram chat linked
// to an account speaks as that account; one chat linked from two accounts
// speaks as the one linked last, and neither sees the other's data.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/server", () => ({ after: (fn: () => unknown) => void Promise.resolve().then(fn) }));
import { reloadConfig } from "@/platform/config";
import { useMemoryDbForTests } from "@/platform/db";
import { caseFile } from "@/platform/repositories/case-file";
import { links, telegramLinks } from "@/platform/repositories/links";
import { subscriptions } from "@/platform/repositories/outbox";
import { linkService } from "@/services/link-service";
import { accounts } from "@/services/accounts";
import { runTurn } from "@/services/turn-service";

const saved = { ...process.env };
const TG = "tg-42";
const CASE = "Ram Prasad vs Shyam Lal Patna";
const CNR = "BRPT010012342023";

beforeEach(async () => {
  for (const k of Object.keys(process.env)) if (/_API_KEY$|^TWILIO_|^TELEGRAM_|^ECOURTS_/.test(k)) delete process.env[k];
  reloadConfig();
  await useMemoryDbForTests();
});
afterEach(() => {
  process.env = { ...saved };
  reloadConfig();
});

/** A signed-in account: its owner id and the cookie its browser sends. */
async function account(id: string, name = "Asha") {
  const res = await accounts.signIn(id, name, true);
  if ("problem" in res) throw new Error(res.problem);
  return { owner: `u:${res.user.id}`, cookie: `tareekh_user=${res.token}` };
}
const web = (owner: string, text: string | undefined, extra: Record<string, unknown> = {}) =>
  runTurn({ sessionId: owner, channel: "web", text, source: "typed", lang: "en", ...extra });
const tg = (text: string | undefined, extra: Record<string, unknown> = {}) =>
  runTurn({ sessionId: TG, channel: "telegram", text, source: "telegram", lang: "en", phone: "tg:42", ...extra });

async function myCases(cookie?: string) {
  const { GET } = await import("@/app/api/v1/cases/mine/route");
  return GET(new Request("http://x/api/v1/cases/mine?lang=en", { headers: cookie ? { cookie } : {} }), {});
}

describe("signing in", () => {
  it("an ID nobody has is made only when asked, and the name must match after", async () => {
    expect(await accounts.signIn("asha.patna", "Asha", false)).toEqual({ problem: "not_found" });
    const made = await accounts.signIn("Asha.Patna", "Asha  Devi", true);
    expect(made).toMatchObject({ user: { id: "asha.patna", name: "Asha Devi" }, created: true });
    // Capitals and spaces don't matter; a different name does.
    expect(await accounts.signIn("ASHA.PATNA", "asha devi")).toMatchObject({ user: { id: "asha.patna" }, created: false });
    expect(await accounts.signIn("asha.patna", "Ravi")).toEqual({ problem: "mismatch" });
    // Making an ID someone has is signing in to it, and needs their name too.
    expect(await accounts.signIn("asha.patna", "Ravi", true)).toEqual({ problem: "mismatch" });
    expect(await accounts.signIn("a", "Asha", true)).toEqual({ problem: "bad_id" });
    expect(await accounts.signIn("asha2", "   ", true)).toEqual({ problem: "bad_name" });
  });

  it("the account route sets the session cookie, and signing out ends it", async () => {
    const route = await import("@/app/api/v1/account/route");
    const req = (method: string, body?: object, cookie?: string) =>
      new Request("http://x/api/v1/account", { method, ...(body ? { body: JSON.stringify(body) } : {}), headers: cookie ? { cookie } : {} });
    expect((await route.POST(req("POST", { id: "ravi01", name: "Ravi" }), {})).status).toBe(404);
    const made = await route.POST(req("POST", { id: "ravi01", name: "Ravi", create: true }), {});
    expect(made.status).toBe(200);
    const token = /tareekh_user=([A-Za-z0-9_-]+)/.exec(made.headers.get("set-cookie") ?? "")?.[1];
    expect(token).toBeTruthy();
    expect(made.headers.get("set-cookie")).toContain("HttpOnly");
    const me = await (await route.GET(req("GET", undefined, `tareekh_user=${token}`), {})).json();
    expect(me.user).toEqual({ id: "ravi01", name: "Ravi" });
    await route.DELETE(req("DELETE", undefined, `tareekh_user=${token}`), {});
    expect((await (await route.GET(req("GET", undefined, `tareekh_user=${token}`), {})).json()).user).toBeNull();
    expect((await route.POST(req("POST", { id: "ravi01", name: "Someone else" }), {})).status).toBe(409);
  });
});

describe("signing in from a shared address", () => {
  it("a right ID and name always goes through; guesses that miss are slowed", async () => {
    (globalThis as { __tareekhBuckets?: Map<string, unknown> }).__tareekhBuckets?.clear();
    const { POST } = await import("@/app/api/v1/account/route");
    const post = (body: object) => POST(new Request("http://x/api/v1/account", { method: "POST", headers: { "x-forwarded-for": "10.9.8.7" }, body: JSON.stringify(body) }), {});
    expect((await post({ id: "venue01", name: "Asha", create: true })).status).toBe(200);
    // A room full of people on one Wi-Fi, signing in again and again.
    for (let i = 0; i < 60; i++) expect((await post({ id: "venue01", name: "Asha" })).status).toBe(200);
    // Someone trying names: refused after a few.
    const tries: number[] = [];
    for (let i = 0; i < 25; i++) tries.push((await post({ id: "venue01", name: `Guess ${i}` })).status);
    expect(tries.slice(0, 20).every((t) => t === 409)).toBe(true);
    expect(tries).toContain(429);
  });
});

describe("who can see what", () => {
  it("each account sees only its own cases", async () => {
    const a = await account("asha01", "Asha");
    const b = await account("ravi01", "Ravi");
    await web(a.owner, CASE);
    await web(a.owner, undefined, { action: "yes" });
    const listA = await (await myCases(a.cookie)).json();
    const listB = await (await myCases(b.cookie)).json();
    expect(listA.cases.map((c: { cnr: string }) => c.cnr)).toContain(CNR);
    expect(listB.cases).toEqual([]);
  });

  it("personal routes need a sign-in, and an id sent by the browser is not one", async () => {
    const a = await account("asha01");
    await web(a.owner, CASE);
    await web(a.owner, undefined, { action: "yes" });
    // No cookie: refused, even naming the account in the old header.
    const res = await (await import("@/app/api/v1/cases/mine/route")).GET(new Request("http://x/api/v1/cases/mine", { headers: { "X-Session-Id": "u:asha01" } }), {});
    expect(res.status).toBe(401);
    const { GET: history } = await import("@/app/api/v1/history/route");
    expect((await history(new Request("http://x/api/v1/history", { headers: { "X-Session-Id": "asha01-session" } }), {})).status).toBe(401);
    const { POST: turn } = await import("@/app/api/v1/turn/route");
    const form = new FormData();
    form.set("sessionId", "u:asha01");
    form.set("text", "yes");
    expect((await turn(new Request("http://x/api/v1/turn", { method: "POST", body: form }), {})).status).toBe(401);
    // A made-up or stolen-looking cookie is nobody.
    expect((await myCases("tareekh_user=not-a-real-token-at-all-123")).status).toBe(401);
  });

  it("a web turn always runs in the signed-in account's conversation, whatever id the form sends", async () => {
    const a = await account("asha01");
    const b = await account("ravi01", "Ravi");
    await web(b.owner, CASE);
    const { POST: turn } = await import("@/app/api/v1/turn/route");
    const form = new FormData();
    form.set("sessionId", "u:ravi01");
    form.set("action", "yes");
    const res = await turn(new Request("http://x/api/v1/turn", { method: "POST", body: form, headers: { cookie: a.cookie } }), {});
    expect(res.status).toBe(200);
    // Ravi's question is still waiting for his own yes; Asha has no case.
    expect(await caseFile.list("u:ravi01")).toEqual([]);
    expect(await caseFile.list("u:asha01")).toEqual([]);
  });

  it("Listen plays only the account's own replies", async () => {
    const a = await account("asha01");
    const b = await account("ravi01", "Ravi");
    await web(a.owner, CASE, { requestId: "req-asha-listen" });
    const { POST } = await import("@/app/api/v1/speak/route");
    const ask = (cookie: string) => POST(new Request("http://x/api/v1/speak", { method: "POST", headers: { cookie }, body: JSON.stringify({ requestId: "req-asha-listen" }) }), {});
    expect((await ask(a.cookie)).status).toBe(200);
    expect((await ask(b.cookie)).status).toBe(404);
  });

  it("a web turn can't reach a Telegram, WhatsApp or call conversation by naming it", async () => {
    await tg(CASE);
    for (const id of ["tg-42", "wa-919800000001", "call-919800000001", "TG-42"]) {
      await expect(runTurn({ sessionId: id, channel: "web", text: "yes", source: "typed" })).rejects.toMatchObject({ code: "INVALID_INPUT" });
    }
  });
});

describe("Telegram on an account", () => {
  it("linking brings the chat's own cases into the account, and the chat then speaks as the account", async () => {
    const a = await account("asha01");
    await tg(CASE);
    await tg(undefined, { action: "yes" });
    expect((await caseFile.list(TG)).map((c) => c.cnr)).toEqual([CNR]);
    await linkService.join(a.owner, TG);
    expect(await caseFile.list(TG)).toEqual([]);
    expect((await caseFile.list(a.owner)).map((c) => c.cnr)).toEqual([CNR]);
    expect(await links.conversationFor(TG)).toBe(a.owner);
    expect(await telegramLinks.chatOf("asha01")).toBe("42");
    // A case asked about on Telegram now lands in the account.
    await tg("Sita Devi vs Mohan Yadav, Purnia");
    await tg(undefined, { action: "yes" });
    expect((await caseFile.list(a.owner)).length).toBe(2);
  });

  it("one chat linked from two accounts speaks as the latest; neither sees the other's cases", async () => {
    const a = await account("asha01");
    const b = await account("ravi01", "Ravi");
    await linkService.join(a.owner, TG);
    await tg(CASE);
    await tg(undefined, { action: "yes" });
    await linkService.join(b.owner, TG);
    expect(await links.conversationFor(TG)).toBe(b.owner);
    expect((await (await myCases(b.cookie)).json()).cases).toEqual([]);
    expect((await (await myCases(a.cookie)).json()).cases.map((c: { cnr: string }) => c.cnr)).toEqual([CNR]);
    // Both accounts' reminders still go to the chat.
    expect(await telegramLinks.chatOf("asha01")).toBe("42");
    expect(await telegramLinks.chatOf("ravi01")).toBe("42");
    // Ravi disconnects: the chat speaks as Asha again.
    await linkService.unlinkAccount(b.owner);
    expect(await links.conversationFor(TG)).toBe(a.owner);
    expect(await telegramLinks.chatOf("ravi01")).toBeUndefined();
  });

  it("history shows only the account's own Telegram messages", async () => {
    const a = await account("asha01");
    const b = await account("ravi01", "Ravi");
    await linkService.join(a.owner, TG);
    await tg("Asha's question about Ram Prasad vs Shyam Lal Patna");
    await linkService.join(b.owner, TG);
    await tg("Ravi's own question");
    const { GET } = await import("@/app/api/v1/history/route");
    const said = async (cookie: string) => ((await (await GET(new Request("http://x/api/v1/history", { headers: { cookie } }), {})).json()) as { messages: { text: string }[] }).messages.map((m) => m.text);
    expect(await said(a.cookie)).toContain("Asha's question about Ram Prasad vs Shyam Lal Patna");
    expect(await said(a.cookie)).not.toContain("Ravi's own question");
    expect(await said(b.cookie)).toContain("Ravi's own question");
    expect(await said(b.cookie)).not.toContain("Asha's question about Ram Prasad vs Shyam Lal Patna");
  });

  it("/unlink in the bot lets the chat go from every account", async () => {
    const a = await account("asha01");
    const b = await account("ravi01", "Ravi");
    await linkService.join(a.owner, TG);
    await linkService.join(b.owner, TG);
    await linkService.unlinkTelegram(TG);
    expect(await links.conversationFor(TG)).toBe(TG);
    expect(await telegramLinks.chatOf("asha01")).toBeUndefined();
    expect(await telegramLinks.chatOf("ravi01")).toBeUndefined();
  });

  it("Remind me on Telegram goes to the account's own chat, and needs one", async () => {
    const a = await account("asha01");
    const { POST } = await import("@/app/api/v1/cases/[cnr]/subscribe/route");
    const ask = (cookie?: string) =>
      POST(new Request(`http://x/api/v1/cases/${CNR}/subscribe`, { method: "POST", headers: cookie ? { cookie } : {}, body: JSON.stringify({ lang: "en", channel: "telegram", sessionId: "tg-99" }) }), {
        params: Promise.resolve({ cnr: CNR }),
      });
    expect((await ask()).status).toBe(401);
    expect((await ask(a.cookie)).status).toBe(400); // no Telegram yet
    await linkService.join(a.owner, TG);
    expect((await ask(a.cookie)).status).toBe(200);
    expect(await subscriptions.all()).toEqual([expect.objectContaining({ contact: "tg:42", channel: "telegram", ownerId: a.owner })]);
  });

  it("a linked account's web answer offers a Telegram reminder and sets it on yes", async () => {
    const a = await account("asha01");
    await linkService.join(a.owner, TG);
    await web(a.owner, CASE);
    const answer = await web(a.owner, undefined, { action: "yes" });
    expect(answer.reminder).toBeUndefined();
    const yes = await web(a.owner, "yes");
    expect(yes.kind).toBe("reminder_set");
    expect((await subscriptions.all())[0]).toMatchObject({ contact: "tg:42", channel: "telegram" });
  });
});
