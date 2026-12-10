// The app's side of linking: make a code, check, claim the bot's link, undo.

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { reloadConfig } from "@/platform/config";
import { useMemoryDbForTests } from "@/platform/db";
import { linkCodes, links } from "@/platform/repositories/links";
import { GET, POST, DELETE } from "@/app/api/v1/link/route";
import { POST as CLAIM } from "@/app/api/v1/link/claim/route";

const saved = { ...process.env };
const SID = "web-route-000001";
const req = (method: string, body?: unknown, query = "") =>
  new Request(`http://x/api/v1/link${query}`, { method, headers: { "Content-Type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) });

beforeEach(async () => {
  for (const k of Object.keys(process.env)) if (/^TELEGRAM_/.test(k)) delete process.env[k];
  process.env.TELEGRAM_BOT_TOKEN = "123456:test-token";
  process.env.TELEGRAM_BOT_USERNAME = "@TareekhBot";
  reloadConfig();
  await useMemoryDbForTests();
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
    const ask = async () => (await (await GET(req("GET", undefined, `?sessionId=${SID}`), {})).json()) as { linked: boolean; bot?: string };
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
