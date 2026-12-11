// Several Sarvam keys: a refused key is skipped within the same call, later
// calls go straight to a working key, and the person never waits on a dead one.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { reloadConfig } from "@/platform/config";
import { resetSarvamKeys, sarvamFetch, sarvamKeyOrder } from "@/adapters/sarvam-keys";

const used: string[] = [];
function serve(byKey: Record<string, number>) {
  vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => {
    const key = (init.headers as Record<string, string>)["api-subscription-key"];
    used.push(key);
    return new Response(byKey[key] === 200 ? "{}" : '{"error":{"message":"No credits available."}}', { status: byKey[key] ?? 500 });
  }));
}
const call = () => sarvamFetch("https://api.sarvam.ai/text-to-speech", (key) => ({ method: "POST", headers: { "api-subscription-key": key } }));

describe("Sarvam keys", () => {
  beforeEach(() => {
    process.env.SARVAM_API_KEY = "k1, k2";
    process.env.SARVAM_API_KEY_2 = "k3";
    reloadConfig();
    resetSarvamKeys();
    used.length = 0;
  });
  afterEach(() => {
    delete process.env.SARVAM_API_KEY;
    delete process.env.SARVAM_API_KEY_2;
    reloadConfig();
    vi.unstubAllGlobals();
  });

  it("reads keys from a comma list and the numbered variables, in order", () => {
    expect(sarvamKeyOrder()).toEqual(["k1", "k2", "k3"]);
  });

  it("reads numbered keys past nine", () => {
    process.env.SARVAM_API_KEY_14 = "k14";
    reloadConfig();
    expect(sarvamKeyOrder()).toEqual(["k1", "k2", "k3", "k14"]);
    delete process.env.SARVAM_API_KEY_14;
  });

  it("moves to the next key at once when one is out of credit, and starts there next time", async () => {
    serve({ k1: 402, k2: 200, k3: 200 });
    expect((await call()).status).toBe(200);
    expect(used).toEqual(["k1", "k2"]);
    used.length = 0;
    expect((await call()).status).toBe(200);
    expect(used).toEqual(["k2"]);
  });

  it("skips invalid and rate-limited keys too", async () => {
    serve({ k1: 401, k2: 429, k3: 200 });
    expect((await call()).status).toBe(200);
    expect(used).toEqual(["k1", "k2", "k3"]);
  });

  it("returns the last refusal when every key is refused", async () => {
    serve({ k1: 402, k2: 402, k3: 402 });
    expect((await call()).status).toBe(402);
  });

  it("does not try another key for a server error (not the key's fault)", async () => {
    serve({ k1: 500, k2: 200 });
    expect((await call()).status).toBe(500);
    expect(used).toEqual(["k1"]);
  });
});
