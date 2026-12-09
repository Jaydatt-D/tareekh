// Saved answers for the sample conversations, made fresh each day, which the
// browser keeps for when the network fails (on a stage, on a weak connection).
// Built by running the real conversation, so the answers are exactly what the
// app would say; spoken by the browser's own voice when used.

import crypto from "node:crypto";
import { DEMO_UTTERANCES } from "@/adapters/courts/sample-data";
import type { Lang } from "@/core/domain/types";
import { offlineKey } from "@/core/offline-key";
import { ORDER_PHRASES } from "@/core/orders/phrases";
import { phraseLang } from "@/core/i18n/languages";
import { todayIst } from "@/core/speech/format";
import { runTurn, type TurnInput, type TurnResult } from "@/services/turn-service";

export type OfflinePack = { lang: Lang; day: string; answers: Record<string, TurnResult> };

const made = new Map<string, Promise<OfflinePack>>();

export function offlinePack(lang: Lang): Promise<OfflinePack> {
  const day = todayIst();
  const key = `${lang}:${day}`;
  let pack = made.get(key);
  if (!pack) {
    for (const k of made.keys()) if (!k.endsWith(day)) made.delete(k);
    pack = build(lang, day).catch((err) => {
      made.delete(key);
      throw err;
    });
    made.set(key, pack);
  }
  return pack;
}

async function build(lang: Lang, day: string): Promise<OfflinePack> {
  const answers: Record<string, TurnResult> = {};
  const keep = (key: string | undefined, turn: TurnResult) => {
    if (!key || answers[key]) return;
    answers[key] = { ...turn, speech: { engine: "browser" }, meta: { understoodBy: "none", providers: {}, timings: {} } };
  };
  const conversation = () => {
    const sessionId = `offline-${crypto.randomUUID()}`;
    return (input: Omit<TurnInput, "sessionId" | "channel">) => runTurn({ sessionId, channel: "web", lang, silent: true, ...input });
  };

  /** "yes", then every button the answer and its case file offer. */
  const afterConfirm = async (turn: TurnResult, say: ReturnType<typeof conversation>) => {
    if (!turn.confirm) return;
    const answer = await say({ action: "yes" });
    keep(offlineKey({ action: "yes" }, turn.confirm.cnr), answer);
    const asks = [...(answer.followUps ?? []).map((f) => f.say), answer.card?.hearingDay?.ask, ORDER_PHRASES[phraseLang(lang)].say];
    for (const text of asks) {
      if (!text || answers[offlineKey({ text })!]) continue;
      keep(offlineKey({ text }), await say({ text, source: "sample" }));
    }
  };

  const demos = DEMO_UTTERANCES.filter((d) => d.lang === lang).slice(0, 3);
  for (const d of demos) {
    const say = conversation();
    const first = await say({ text: d.text, source: "sample" });
    keep(offlineKey({ text: d.text }), first);
    await afterConfirm(first, say);
  }
  const say = conversation();
  const order = await say({ action: "sample_order" });
  keep(offlineKey({ action: "sample_order" }), order);
  await afterConfirm(order, say);
  return { lang, day, answers };
}
