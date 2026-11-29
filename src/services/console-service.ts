// Read models for the operator console (overview numbers, tables).

import { LADDER_ORDER } from "@/adapters";
import { keyStatus } from "@/platform/config";
import { ladderStatus } from "@/platform/registry";
import { assist } from "@/platform/repositories/assist";
import { cases } from "@/platform/repositories/cases";
import { outbox } from "@/platform/repositories/outbox";
import { turns } from "@/platform/repositories/turns";
import { recentLogs } from "@/platform/logger";

export async function overview() {
  const t = await turns.stats();
  const ladder = ladderStatus({ stt: LADDER_ORDER.stt, tts: LADDER_ORDER.tts, llm: LADDER_ORDER.llm, courts: LADDER_ORDER.courts, messaging: LADDER_ORDER.messaging });
  const live = Object.fromEntries(
    Object.entries(ladder).map(([cap, list]) => {
      const paid = list.find((p) => p.state === "ready" && !p.free);
      // With no live court source, answers come from the sample dataset.
      const floor = cap === "courts" ? list.find((p) => p.id === "sample") : list.find((p) => p.free);
      return [cap, paid?.label ?? floor?.label ?? "—"];
    }),
  );
  return {
    turns: t,
    cases: await cases.count(),
    outbox: await outbox.stats(),
    assistOpen: await assist.openCount(),
    keys: keyStatus(),
    activeProvider: live,
    errors24h: recentLogs({ level: "error", limit: 500 }).filter((e) => Date.now() - Date.parse(e.ts) < 86_400_000).length,
    recentEvents: await cases.events({ limit: 8 }),
  };
}

export type Overview = Awaited<ReturnType<typeof overview>>;
