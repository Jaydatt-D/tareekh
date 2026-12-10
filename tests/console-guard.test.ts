// Every console page checks the password itself: the layout's login screen
// doesn't stop a page's own server code from running.

import { afterEach, describe, expect, it, vi } from "vitest";

const cookie: string | null = null;
vi.mock("next/headers", () => ({ headers: async () => new Headers(cookie ? { cookie } : {}) }));
const report = vi.fn(async () => ({ checkedAt: "", services: [] }));
vi.mock("@/services/usage-service", () => ({ usageReport: () => report() }));

import { reloadConfig } from "@/platform/config";

const saved = { ...process.env };
afterEach(() => {
  process.env = { ...saved };
  reloadConfig();
  report.mockClear();
});

describe("console pages", () => {
  it("the usage page does nothing without the console password", async () => {
    process.env.CONSOLE_PASSWORD = "a-long-console-password";
    reloadConfig();
    const { default: Page } = await import("@/app/console/usage/page");
    expect(await Page({ searchParams: Promise.resolve({}) })).toBeNull();
    expect(report).not.toHaveBeenCalled();
  });

  it("every console page calls the guard", async () => {
    const fs = await import("node:fs");
    const path = await import("node:path");
    const pages = ["", "assist", "cases", "conversations", "outbox", "system", "usage"].map((p) => path.join("src/app/console", p, "page.tsx"));
    for (const p of pages) expect(fs.readFileSync(p, "utf8"), p).toMatch(/await consoleAllowed\(\)/);
  });
});
