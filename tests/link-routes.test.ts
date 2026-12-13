// The app's side of linking an account to Telegram: make a code, check,
// claim the bot's link, undo. Who is asking is the signed-in account.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { reloadConfig } from "@/platform/config";
import { useMemoryDbForTests } from "@/platform/db";
import { linkCodes, links, telegramLinks } from "@/platform/repositories/links";
import { signedIn } from "./support/sign-in";
import { GET, POST, DELETE } from "@/app/api/v1/link/route";
import { POST as CLAIM } from "@/app/api/v1/link/claim/route";
import { POST as CONFIRM } from "@/app/api/v1/link/confirm/route";

const saved = { ...process.env };
const SID = "u:route-asha";
let cookie = "";
const req = (method: string, body?: unknown, who: string | null = cookie) =>
  new Request("http://x/api/v1/link", { method, headers: { "Content-Type": "application/json", ...(who ? { cookie: who } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
const claimReq = (token: string, who: string | null = cookie) =>
  new Request("http://x/api/v1/link/claim", { method: "POST", headers: who ? { cookie: who } : {}, body: JSON.stringify({ token }) });

beforeEach(async () => {
  for (const k of Object.keys(process.env)) if (/^TELEGRAM_/.test(k)) delete process.env[k];
  process.env.TELEGRAM_BOT_TOKEN = "123456:test-token";
  process.env.TELEGRAM_BOT_USERNAME = "@TareekhBot";
  reloadConfig();
  await useMemoryDbForTests();
  (globalThis as { __tareekhBuckets?: Map<string, unknown> }).__tareekhBuckets?.clear();
  cookie = (await signedIn("route-asha", "Asha")).cookie;
});
afterEach(() => {
  process.env = { ...saved };
  reloadConfig();
});

describe("/api/v1/link", () => {
  it("makes a one-tap link and a 6-digit code for this account", async () => {
    const res = await POST(req("POST", { cnr: "BRPT010012342023" }), {});
    expect(res.status).toBe(200);
    const body = (await res.json()) as { token: string; digits: string; botUrl: string; bot: string; expiresAt: string };
    expect(body.bot).toBe("TareekhBot");
    expect(body.botUrl).toBe(`https://t.me/TareekhBot?start=${body.token}`);
    expect(body.digits).toMatch(/^\d{6}$/);
    expect(await linkCodes.consume(body.token, "token")).toEqual({ ownerId: SID, cnr: "BRPT010012342023" });
    expect(await linkCodes.consume(body.digits, "digits")).toEqual({ ownerId: SID, cnr: "BRPT010012342023" });
  });

  it("is not offered without a bot", async () => {
    delete process.env.TELEGRAM_BOT_TOKEN;
    reloadConfig();
    expect((await POST(req("POST", {}), {})).status).toBe(404);
  });

  it("needs a sign-in, whatever id the browser sends", async () => {
    expect((await POST(req("POST", { sessionId: "web-route-000001" }, null), {})).status).toBe(401);
    expect((await GET(new Request("http://x/api/v1/link", { headers: { "X-Session-Id": "web-route-000001" } }), {})).status).toBe(401);
    expect((await CLAIM(claimReq("not-a-real-token-value-000000000", null), {})).status).toBe(401);
  });

  it("is rate-limited per account", async () => {
    const codes = [];
    for (let i = 0; i < 31; i++) codes.push((await POST(req("POST", {}), {})).status);
    expect(codes).toContain(429);
  });

  it("says whether the account is linked, and unlinks", async () => {
    const ask = async () => (await (await GET(req("GET"), {})).json()) as { linked: boolean; bot?: string };
    expect(await ask()).toMatchObject({ linked: false });
    const { code } = await linkCodes.create("token", "tg-42", "BRPT010012342023");
    const claim = await CLAIM(claimReq(code), {});
    expect(claim.status).toBe(200);
    expect(await claim.json()).toEqual({ linked: true, cnr: "BRPT010012342023" });
    // The chat speaks as the account; the account's Telegram is the chat.
    expect(await links.conversationFor("tg-42")).toBe(SID);
    expect(await telegramLinks.chatOf("route-asha")).toBe("42");
    expect(await ask()).toMatchObject({ linked: true, bot: "TareekhBot" });
    expect(await (await DELETE(req("DELETE", {}), {})).json()).toEqual({ linked: false });
    expect(await telegramLinks.chatOf("route-asha")).toBeUndefined();
    expect(await links.conversationFor("tg-42")).toBe("tg-42");
  });

  it("is rate-limited per address too, across accounts", async () => {
    const codes = [];
    for (let i = 0; i < 25; i++) {
      const other = (await signedIn(`route-ip-${String(i).padStart(4, "0")}`)).cookie;
      codes.push((await POST(req("POST", {}, other), {})).status);
    }
    expect(codes).toContain(429);
  });

  it("a new code never takes over an existing one", async () => {
    const crypto = (await import("node:crypto")).default;
    const spy = vi.spyOn(crypto, "randomInt").mockImplementation((() => 123456) as never);
    const first = await linkCodes.create("digits", "web-owner-aaaa-1");
    spy.mockReset();
    spy.mockImplementationOnce((() => 123456) as never).mockImplementation((() => 654321) as never);
    const second = await linkCodes.create("digits", "web-owner-bbbb-2");
    spy.mockRestore();
    expect(first.code).toBe("123456");
    expect(second.code).toBe("654321");
    expect(await linkCodes.consume("123456", "digits")).toEqual({ ownerId: "web-owner-aaaa-1" });
  });

  it("claiming the bot's link keeps the account's own cases in the account", async () => {
    const { caseFile } = await import("@/platform/repositories/case-file");
    await caseFile.record(SID, { cnr: "BRPT010012342023", title: "Ram Prasad vs Shyam Lal" });
    const { code } = await linkCodes.create("token", "tg-42");
    await CLAIM(claimReq(code), {});
    expect(await caseFile.list("tg-42")).toEqual([]);
    expect(await caseFile.list(SID)).toHaveLength(1);
  });

  it("a used or unknown link from the bot is refused", async () => {
    const { code } = await linkCodes.create("token", "tg-42");
    const claim = (token: string) => CLAIM(claimReq(token), {});
    expect((await claim(code)).status).toBe(200);
    expect((await claim(code)).status).toBe(410);
    expect((await claim("not-a-real-token-value-000000000")).status).toBe(410);
  });

  it("a link made for an account can't be claimed by another account", async () => {
    const { code } = await linkCodes.create("token", "u:someone-else");
    const res = await CLAIM(claimReq(code), {});
    expect(res.status).toBe(410);
  });
});

describe("/api/v1/link/confirm: the account's yes after the chat's", () => {
  const confirm = (body: unknown, who: string | null = cookie) => CONFIRM(new Request("http://x/api/v1/link/confirm", { method: "POST", headers: { "Content-Type": "application/json", ...(who ? { cookie: who } : {}) }, body: JSON.stringify(body) }), {});
  const sentTo: string[] = [];
  beforeEach(() => {
    sentTo.length = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string | URL, init?: RequestInit) => {
        if (String(url).endsWith("/sendMessage")) sentTo.push(String(JSON.parse(String(init?.body)).chat_id));
        return new Response(JSON.stringify({ ok: true, result: { message_id: 1 } }), { headers: { "Content-Type": "application/json" } });
      }),
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  it("GET tells the account which Telegram is asking", async () => {
    expect(await linkCodes.offer(SID, "tg-61", "@asha")).toBe(true);
    const body = (await (await GET(req("GET"), {})).json()) as { linked: boolean; pending?: { name: string } };
    expect(body).toMatchObject({ linked: false, pending: { name: "@asha" } });
    expect(await links.conversationFor("tg-61")).toBe("tg-61");
  });

  it("yes links the chat to the account and tells the chat", async () => {
    await linkCodes.offer(SID, "tg-62", "@asha");
    const res = await confirm({ yes: true });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ linked: true });
    expect(await links.conversationFor("tg-62")).toBe(SID);
    expect(await telegramLinks.chatOf("route-asha")).toBe("62");
    expect(sentTo).toEqual(["62"]);
  });

  it("no leaves it unlinked and tells the chat; nothing waiting is refused", async () => {
    await linkCodes.offer(SID, "tg-63", "@asha");
    expect(await (await confirm({ yes: false })).json()).toEqual({ linked: false });
    expect(await telegramLinks.chatOf("route-asha")).toBeUndefined();
    expect(sentTo).toEqual(["63"]);
    expect((await confirm({ yes: true })).status).toBe(410);
    expect((await confirm({ yes: true }, null)).status).toBe(401);
  });

  it("an offer lasts 10 minutes", async () => {
    await linkCodes.offer(SID, "tg-64", "@asha");
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 11 * 60_000 });
    try {
      expect(await linkCodes.offerFor(SID)).toBeNull();
      expect((await confirm({ yes: true })).status).toBe(410);
    } finally {
      vi.useRealTimers();
    }
  });
});
