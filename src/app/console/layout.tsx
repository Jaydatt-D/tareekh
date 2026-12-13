import type { Metadata } from "next";
import { headers } from "next/headers";
import { LADDER_ORDER, messaging } from "@/adapters";
import { config } from "@/platform/config";
import { hasConsoleAccess } from "@/platform/http";
import { ladderStatus } from "@/platform/registry";
import { assist } from "@/platform/repositories/assist";
import { outbox } from "@/platform/repositories/outbox";
import { turns } from "@/platform/repositories/turns";
import { todayIst } from "@/core/speech/format";
import { lastUsageWarnings } from "@/services/usage-service";
import { ConsoleShell, type ConsoleStatus } from "@/components/console/console-nav";
import { ConsoleLogin } from "@/components/console/console-login";
import { Toaster } from "@/components/ui/sonner";
import { LiveRefresh } from "@/components/live-refresh";

export const metadata: Metadata = { title: { default: "Console", template: "%s · Tareekh console" } };
export const dynamic = "force-dynamic";

const STEP: Record<string, string> = { stt: "Listening", llm: "Understanding", tts: "Speaking", courts: "Case records", messaging: "Reminders" };

/** Badge counts and the health card, read once per page; a slow database never holds the page. */
async function consoleStatus(): Promise<ConsoleStatus> {
  const ladder = ladderStatus({ stt: LADDER_ORDER.stt, tts: LADDER_ORDER.tts, llm: LADDER_ORDER.llm, courts: LADDER_ORDER.courts, messaging: LADDER_ORDER.messaging });
  const stepsDown = Object.entries(ladder)
    .filter(([, list]) => !list.some((p) => p.state === "ready" || p.state === "degraded"))
    .map(([cap]) => STEP[cap] ?? cap);
  const simulated = [!messaging.telegramConfigured() && "Reminders on Telegram"].filter((s): s is string => Boolean(s));
  const [stats, waiting] = await Promise.all([outbox.stats().catch(() => null), assist.openCount().catch(() => 0)]);
  return {
    failed: stats?.failed ?? 0,
    waiting,
    usageLow: lastUsageWarnings(),
    allServing: stepsDown.length === 0,
    stepsDown,
    simulated,
    signedIn: Boolean(config.consolePassword),
  };
}

export default async function ConsoleLayout({ children }: { children: React.ReactNode }) {
  const cookie = (await headers()).get("cookie");
  if (!hasConsoleAccess(cookie)) {
    // Two counts only, no names or numbers: how busy today is and who is waiting.
    const since = new Date(`${todayIst()}T00:00:00+05:30`).toISOString();
    const [today, waiting] = await Promise.all([
      turns
        .since(since)
        .then((t) => new Set(t.map((x) => x.sessionId)).size)
        .catch(() => undefined),
      assist.openCount().catch(() => undefined),
    ]);
    return <ConsoleLogin today={today} waiting={waiting} judgePassword={config.showJudgeLogins ? config.consolePassword : undefined} />;
  }
  return (
    <ConsoleShell status={await consoleStatus()}>
      {children}
      <Toaster position="bottom-right" />
      <LiveRefresh scope="console" />
    </ConsoleShell>
  );
}
