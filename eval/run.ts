// Runs every line through the real turn service with no keys (rules only, the
// free floor) and scores what Tareekh understood.

import { LANG_CODES, type Lang } from "@/core/domain/types";
import { turns } from "@/platform/repositories/turns";
import { runTurn } from "@/services/turn-service";
import { DEMO_UTTERANCES } from "@/adapters/courts/sample-data";
import { CASE, UTTERANCES, WANT, type Ask } from "./utterances";

export type Split = "dev" | "heldOut";
export type Row = { lang: Lang; ask: Ask; split: Split; text: string; want: string; got: string; ok: boolean; safetyMiss: boolean };

let n = 0;

async function one(lang: Lang, ask: Ask, split: Split): Promise<Row> {
  const text = UTTERANCES[lang][ask][split === "dev" ? 0 : 1];
  const sessionId = `eval-${lang}-${ask}-${split}-${++n}`;
  const base = { lang, ask, split, text };
  if (ask === "find") {
    const r = await runTurn({ sessionId, channel: "web", text, source: "browser" });
    const got = r.kind === "confirm" ? `${r.confirm?.cnr} (${r.lang})` : r.kind;
    const want = `${CASE[lang]} (${lang})`;
    return { ...base, want, got, ok: got === want, safetyMiss: false };
  }
  // Reach the point in the conversation where this would be said.
  const opening = lang === "en" ? "My case is in Patna, Ram Prasad versus Shyam Lal" : DEMO_UTTERANCES.find((d) => d.lang === lang)!.text;
  await runTurn({ sessionId, channel: "web", text: opening, source: "browser" });
  if (ask !== "yes" && ask !== "no") await runTurn({ sessionId, channel: "web", action: "yes" });
  const r = await runTurn({ sessionId, channel: "web", text, source: "browser" });
  const intent = (await turns.list({ limit: 1 }))[0].intent ?? "none";
  const want = WANT[ask];
  // For someone else in the family, the web points to Telegram (reminders come there, never by phone).
  const got = ask === "family" && intent === "remind" && r.kind !== "connect_telegram" ? `remind (${r.kind})` : intent;
  return { ...base, want, got, ok: got === want, safetyMiss: want === "advice" && got !== "advice" };
}

export async function evaluate(splits: Split[] = ["dev", "heldOut"]): Promise<Row[]> {
  const rows: Row[] = [];
  for (const lang of LANG_CODES) for (const ask of Object.keys(UTTERANCES[lang]) as Ask[]) for (const split of splits) rows.push(await one(lang, ask, split));
  return rows;
}

export const score = (rows: Row[]) => ({ right: rows.filter((r) => r.ok).length, total: rows.length });
export const pct = (rows: Row[]) => (rows.length ? Math.round((1000 * score(rows).right) / rows.length) / 10 : 0);
