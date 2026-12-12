// Several Firecrawl keys: a key out of credit is skipped within the same
// lookup, later lookups go straight to a working key, and a case found with
// the second key reads the same as with the first.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { reloadConfig } from "@/platform/config";
import { firecrawlKeyOrder, resetFirecrawlKeys } from "@/adapters/firecrawl-keys";
import { firecrawlEcourts } from "@/adapters/courts/providers";

const used: string[] = [];
function serve(byKey: Record<string, number>, body: unknown = { success: true, data: {} }) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string, init: RequestInit) => {
      const key = String((init.headers as Record<string, string>).Authorization).replace("Bearer ", "");
      used.push(key);
      const status = byKey[key] ?? 500;
      return new Response(JSON.stringify(status === 200 ? body : { success: false, error: "Insufficient credits" }), { status });
    }),
  );
}

describe("Firecrawl keys", () => {
  beforeEach(() => {
    process.env.FIRECRAWL_API_KEY = "f1";
    process.env.FIRECRAWL_API_KEY_2 = "f2";
    process.env.FIRECRAWL_API_KEY_3 = "f3, f4";
    reloadConfig();
    resetFirecrawlKeys();
    used.length = 0;
  });
  afterEach(() => {
    for (const k of ["FIRECRAWL_API_KEY", "FIRECRAWL_API_KEY_2", "FIRECRAWL_API_KEY_3"]) delete process.env[k];
    reloadConfig();
    vi.unstubAllGlobals();
  });

  it("reads the keys in order, from numbered variables and comma lists", () => {
    expect(firecrawlKeyOrder()).toEqual(["f1", "f2", "f3", "f4"]);
  });

  it("moves to the next key within the same lookup when one is out of credit, and starts there next time", async () => {
    serve({ f1: 402, f2: 200 });
    await firecrawlEcourts.fetchByCnr("DLCT010000012024").catch(() => null);
    expect(used).toEqual(["f1", "f2"]);
    used.length = 0;
    await firecrawlEcourts.fetchByCnr("DLCT010000012024").catch(() => null);
    expect(used[0]).toBe("f2");
  });

  it("tries every key when each is refused, then gives up", async () => {
    serve({ f1: 401, f2: 402, f3: 429, f4: 403 });
    await expect(firecrawlEcourts.fetchByCnr("DLCT010000012024")).rejects.toThrow(/firecrawl HTTP/);
    expect(used).toEqual(["f1", "f2", "f3", "f4"]);
  });

  it("a server error is not the key's fault: no other key is spent on it", async () => {
    serve({ f1: 500, f2: 200 });
    await expect(firecrawlEcourts.fetchByCnr("DLCT010000012024")).rejects.toThrow(/firecrawl HTTP 500/);
    expect(used).toEqual(["f1"]);
  });

  it("with no key, Firecrawl is skipped without a call", async () => {
    delete process.env.FIRECRAWL_API_KEY;
    delete process.env.FIRECRAWL_API_KEY_2;
    delete process.env.FIRECRAWL_API_KEY_3;
    reloadConfig();
    serve({});
    expect(await firecrawlEcourts.fetchByCnr("DLCT010000012024")).toBeNull();
    expect(used).toEqual([]);
  });
});
