// The app's side of linking: make a code, check, claim the bot's link, undo.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { reloadConfig } from "@/platform/config";
import { useMemoryDbForTests } from "@/platform/db";
import { linkCodes, links } from "@/platform/repositories/links";
import { GET, POST, DELETE } from "@/app/api/v1/link/route";
import { POST as CLAIM } from "@/app/api/v1/link/claim/route";
import { POST as CONFIRM } from "@/app/api/v1/link/confirm/route";

const saved = { ...process.env };
const SID = "web-route-000001";
const req = (method: string, body?: unknown, sessionHeader?: string) =>
  new Request("http://x/api/v1/link", { method, headers: { "Content-Type": "application/json", ...(sessionHeader ? { "X-Session-Id": sessionHeader } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });

beforeEach(async () => {
  for (const k of Object.keys(process.env)) if (/^TELEGRAM_/.test(k)) delete process.env[k];
  process.env.TELEGRAM_BOT_TOKEN = "123456:test-token";
  process.env.TELEGRAM_BOT_USERNAME = "@TareekhBot";
  reloadConfig();
  await useMemoryDbForTests();
  (globalThis as { __tareekhBuckets?: Map<string, unknown> }).__tareekhBuckets?.clear();
});
afterEach(() => {
  process.env = { ...saved };
  reloadConfig();
});

describe("/api/v1/link", () => {
  it("makes a one-tap link and a 6-digit code for this browser", async () => {
    const res = await POST(req("POST", { sessionId: SID, cnr: "BRPT010012342023" }), {});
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
    expect((await POST(req("POST", { sessionId: SID }), {})).status).toBe(404);
  });

  it("refuses a bad session id", async () => {
    expect((await POST(req("POST", { sessionId: "x" }), {})).status).toBe(400);
  });

  it("is rate-limited per browser", async () => {
    const id = "web-route-limit-01";
    const codes = [];
    for (let i = 0; i < 31; i++) codes.push((await POST(req("POST", { sessionId: id }), {})).status);
    expect(codes).toContain(429);
  });

  it("says whether the browser is linked, and unlinks", async () => {
    const ask = async () => (await (await GET(req("GET", undefined, SID), {})).json()) as { linked: boolean; bot?: string };
    expect(await ask()).toMatchObject({ linked: false });
    const { code } = await linkCodes.create("token", "tg-42", "BRPT010012342023");
    const claim = await CLAIM(new Request("http://x/api/v1/link/claim", { method: "POST", body: JSON.stringify({ sessionId: SID, token: code }) }), {});
    expect(claim.status).toBe(200);
    expect(await claim.json()).toEqual({ linked: true, cnr: "BRPT010012342023" });
    expect(await links.conversationFor(SID)).toBe("tg-42");
    expect(await ask()).toMatchObject({ linked: true, bot: "TareekhBot" });
    expect(await (await DELETE(req("DELETE", { sessionId: SID }), {})).json()).toEqual({ linked: false });
    expect(await links.conversationFor(SID)).toBe(SID);
  });

  it("is rate-limited per address too, whatever session ids are sent", async () => {
    const codes = [];
    for (let i = 0; i < 25; i++) codes.push((await POST(req("POST", { sessionId: `web-route-ip-${String(i).padStart(4, "0")}` }), {})).status);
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

  it("claiming the bot's link doesn't carry this browser's own cases into the chat", async () => {
    const { caseFile } = await import("@/platform/repositories/case-file");
    await caseFile.record(SID, { cnr: "BRPT010012342023", title: "Ram Prasad vs Shyam Lal" });
    const { code } = await linkCodes.create("token", "tg-42");
    await CLAIM(new Request("http://x/api/v1/link/claim", { method: "POST", body: JSON.stringify({ sessionId: SID, token: code }) }), {});
    expect(await caseFile.list("tg-42")).toEqual([]);
    expect(await caseFile.list(SID)).toHaveLength(1);
  });

  it("a used or unknown link from the bot is refused", async () => {
    const { code } = await linkCodes.create("token", "tg-42");
    const claim = (token: string) => CLAIM(new Request("http://x/api/v1/link/claim", { method: "POST", body: JSON.stringify({ sessionId: SID, token }) }), {});
    expect((await claim(code)).status).toBe(200);
    expect((await claim(code)).status).toBe(410);
    expect((await claim("not-a-real-token-value-000000000")).status).toBe(410);
  });

  it("a link made by a browser can't be claimed by another browser", async () => {
    const { code } = await linkCodes.create("token", "web-someone-else-1");
    const res = await CLAIM(new Request("http://x/api/v1/link/claim", { method: "POST", body: JSON.stringify({ sessionId: SID, token: code }) }), {});
    expect(res.status).toBe(410);
  });
});

describe("/api/v1/link/confirm: the browser's yes after the chat's", () => {
  const confirm = (body: unknown) => CONFIRM(new Request("http://x/api/v1/link/confirm", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }), {});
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

  it("GET tells the browser which Telegram is asking", async () => {
    expect(await linkCodes.offer(SID, "tg-61", "@asha")).toBe(true);
    const body = (await (await GET(req("GET", undefined, SID), {})).json()) as { linked: boolean; pending?: { name: string } };
    expect(body).toMatchObject({ linked: false, pending: { name: "@asha" } });
    expect(await links.conversationFor(SID)).toBe(SID);
  });

  it("yes links, carrying this browser's cases, and tells the chat", async () => {
    await linkCodes.offer(SID, "tg-62", "@asha");
    const res = await confirm({ sessionId: SID, yes: true });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ linked: true });
    expect(await links.conversationFor(SID)).toBe("tg-62");
    expect(sentTo).toEqual(["62"]);
  });

  it("no leaves it unlinked and tells the chat; nothing waiting is refused", async () => {
    await linkCodes.offer(SID, "tg-63", "@asha");
    expect(await (await confirm({ sessionId: SID, yes: false })).json()).toEqual({ linked: false });
    expect(await links.conversationFor(SID)).toBe(SID);
    expect(sentTo).toEqual(["63"]);
    expect((await confirm({ sessionId: SID, yes: true })).status).toBe(410);
    expect((await confirm({ sessionId: "x", yes: true })).status).toBe(400);
  });

  it("an offer lasts 10 minutes", async () => {
    await linkCodes.offer(SID, "tg-64", "@asha");
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 11 * 60_000 });
    try {
      expect(await linkCodes.offerFor(SID)).toBeNull();
      expect((await confirm({ sessionId: SID, yes: true })).status).toBe(410);
    } finally {
      vi.useRealTimers();
    }
  });
});
