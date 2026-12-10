// A mistake in one setting must not throw away the others: above all, a
// typo elsewhere must never switch the app off its database.

import { afterEach, describe, expect, it, vi } from "vitest";
import { config, reloadConfig } from "@/platform/config";

const saved = { ...process.env };
afterEach(() => {
  process.env = { ...saved };
  reloadConfig();
  vi.restoreAllMocks();
});

describe("config", () => {
  it("an invalid value falls back for that setting only, and names it without its value", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    process.env.TAREEKH_ROLE = "Web";
    process.env.DATABASE_URL = "postgresql://postgres.ref:secretpw@aws-1-ap-northeast-1.pooler.supabase.com:5432/postgres";
    process.env.DB_POOL_SIZE = "4";
    reloadConfig();
    expect(config.db.url).toBe(process.env.DATABASE_URL);
    expect(config.db.poolSize).toBe(4);
    expect(config.role).toBe("all");
    const said = warn.mock.calls.flat().join(" ");
    expect(said).toContain("TAREEKH_ROLE");
    expect(said).not.toContain("secretpw");
  });

  it("cleanup and voice settings have safe defaults and can be changed", () => {
    for (const k of ["CLEANUP_AFTER_MINUTES", "CONVERSATION_KEEP_HOURS", "TELEGRAM_VOICE_REPLIES", "WEB_VOICE_REPLIES", "CRON_SECRET", "TELEGRAM_BOT_USERNAME"]) delete process.env[k];
    reloadConfig();
    expect(config.cleanup.afterMinutes).toBe(15);
    expect(config.cleanup.conversationHours).toBe(24);
    expect(config.voiceReplies.telegram).toBe("when_spoken");
    expect(config.voiceReplies.web).toBe("when_spoken");
    expect(config.cron.secret).toBeUndefined();
    expect(config.telegram.botUsername).toBeUndefined();

    vi.spyOn(console, "warn").mockImplementation(() => {});
    process.env.CLEANUP_AFTER_MINUTES = "abc";
    process.env.CONVERSATION_KEEP_HOURS = "48";
    process.env.TELEGRAM_VOICE_REPLIES = "never";
    process.env.WEB_VOICE_REPLIES = "always";
    process.env.TELEGRAM_BOT_USERNAME = "@tareekh_bot";
    reloadConfig();
    expect(config.cleanup.afterMinutes).toBe(15);
    expect(config.cleanup.conversationHours).toBe(48);
    expect(config.voiceReplies.telegram).toBe("never");
    expect(config.voiceReplies.web).toBe("always");
    expect(config.telegram.botUsername).toBe("tareekh_bot");
  });
});
