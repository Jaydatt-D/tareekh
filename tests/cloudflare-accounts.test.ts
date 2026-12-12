// Several Cloudflare accounts: when one account's free daily allowance is
// used up, the same request goes to the next account at once, and the used-up
// account is skipped until 00:00 UTC.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { reloadConfig } from "@/platform/config";
import { cloudflareAccounts } from "@/adapters/llm/cloudflare";

const used: string[] = [];
function serve(byAccount: Record<string, number>) {
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    const account = /accounts\/([^/]+)\//.exec(url)?.[1] ?? "";
    used.push(account);
    const status = byAccount[account] ?? 500;
    const body = status === 429 ? '{"errors":[{"code":4006,"message":"you have used up your daily free allocation of 10,000 neurons"}]}' : '{"choices":[{"message":{"content":"{}"}}]}';
    return new Response(body, { status });
  }));
}
const call = () => cloudflareAccounts.fetch((a) => ({ url: `https://api.cloudflare.com/client/v4/accounts/${a.accountId}/ai/v1/chat/completions`, init: { method: "POST" } }));

describe("Cloudflare accounts", () => {
  beforeEach(() => {
    process.env.CLOUDFLARE_ACCOUNT_ID = "acct1";
    process.env.CLOUDFLARE_API_TOKEN = "tok1";
    process.env.CLOUDFLARE_ACCOUNT_ID_2 = "acct2";
    process.env.CLOUDFLARE_API_TOKEN_2 = "tok2";
    process.env.CLOUDFLARE_ACCOUNT_ID_3 = "acct3"; // no token: not used
    reloadConfig();
    cloudflareAccounts.reset();
    used.length = 0;
  });
  afterEach(() => {
    for (const k of ["CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID_2", "CLOUDFLARE_API_TOKEN_2", "CLOUDFLARE_ACCOUNT_ID_3"]) delete process.env[k];
    reloadConfig();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("pairs each account with its own token, and skips an account with no token", () => {
    expect(cloudflareAccounts.order().map((a) => a.accountId)).toEqual(["acct1", "acct2"]);
  });

  it("moves to the next account at once when the daily allowance is used up, and skips it until 00:00 UTC", async () => {
    serve({ acct1: 429, acct2: 200 });
    expect((await call()).status).toBe(200);
    expect(used).toEqual(["acct1", "acct2"]);
    used.length = 0;
    expect((await call()).status).toBe(200);
    expect(used).toEqual(["acct2"]);
    // Still skipped later on (a plain rate limit would be back after a minute):
    // an hour on, or just before midnight UTC when that comes sooner.
    const midnight = new Date().setUTCHours(24, 0, 0, 0);
    const later = Math.min(Date.now() + 3600_000, midnight - 1000);
    expect(cloudflareAccounts.order(later).map((a) => a.accountId)).toEqual(["acct2", "acct1"]);
    // Back after midnight UTC.
    expect(cloudflareAccounts.order(Date.now() + 25 * 3600_000).map((a) => a.accountId)).toEqual(["acct1", "acct2"]);
  });

  it("moves on when a token is refused", async () => {
    serve({ acct1: 401, acct2: 200 });
    expect((await call()).status).toBe(200);
    expect(used).toEqual(["acct1", "acct2"]);
  });
});
