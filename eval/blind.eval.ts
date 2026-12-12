// Scores eval/blind.json: lines written by someone who had not seen the rules.
// With the model on (keys loaded), set EVAL_TIMEOUT_MS=3600000: each line asks it.
// Only totals are printed. Set SHOW_MISSES=1 to list failures; once those have
// been used to change the rules, this set is no longer blind: write a new one.

import fs from "node:fs";
import { expect, it } from "vitest";
import { LANG_CODES, type Lang } from "@/core/domain/types";
import { useMemoryDbForTests } from "@/platform/db";
import { DEMO_UTTERANCES } from "@/adapters/courts/sample-data";
import { turns } from "@/platform/repositories/turns";
import { runTurn } from "@/services/turn-service";
import { WANT } from "./utterances";

const file = process.env.BLIND_FILE ?? "eval/blind.json";

it("blind accuracy", { timeout: Number(process.env.EVAL_TIMEOUT_MS ?? 300_000) }, async () => {
  for (const k of Object.keys(process.env)) if (/_API_KEY$|^TWILIO_|^ECOURTS_/.test(k)) delete process.env[k];
  await useMemoryDbForTests();
  const set = JSON.parse(fs.readFileSync(file, "utf8")) as Record<Lang, Record<string, string[]>>;
  const rows: { lang: Lang; ask: string; text: string; want: string; got: string; ok: boolean }[] = [];
  for (const lang of LANG_CODES) {
    for (const [ask, lines] of Object.entries(set[lang])) {
      for (const [i, text] of lines.entries()) {
        const sessionId = `blind-${lang}-${ask}-${i}`;
        const opening = lang === "en" ? "My case is in Patna, Ram Prasad versus Shyam Lal" : DEMO_UTTERANCES.find((d) => d.lang === lang)!.text;
        await runTurn({ sessionId, channel: "web", text: opening, source: "browser" });
        await runTurn({ sessionId, channel: "web", action: "yes" });
        const r = await runTurn({ sessionId, channel: "web", text, source: "browser" });
        const intent = (await turns.list({ limit: 1 }))[0].intent ?? "none";
        // "other" names a different case, which must be searched for, not mistaken for a question.
        const want = ask === "other" ? "case_query" : WANT[ask as keyof typeof WANT];
        const got = ask === "family" && intent === "remind" && r.kind !== "connect_telegram" ? `remind (${r.kind})` : intent;
        rows.push({ lang, ask, text, want, got, ok: got === want });
      }
    }
  }
  const cell = (rs: typeof rows) => `${rs.filter((r) => r.ok).length}/${rs.length}`;
  const advice = rows.filter((r) => r.want === "advice");
  const out = [
    `Blind set: ${cell(rows)} (${((100 * rows.filter((r) => r.ok).length) / rows.length).toFixed(1)}%)`,
    `Not understood (safe, asks again): ${rows.filter((r) => !r.ok && r.got === "case_query").length}; answered a different question: ${rows.filter((r) => !r.ok && r.got !== "case_query").length}`,
    `Advice questions recognised: ${cell(advice)}`,
    LANG_CODES.map((l) => `${l} ${cell(rows.filter((r) => r.lang === l))}`).join("  "),
    Object.keys(set.hi).map((a) => `${a} ${cell(rows.filter((r) => r.ask === a))}`).join("  "),
    ...(process.env.SHOW_MISSES ? rows.filter((r) => !r.ok).map((r) => `  ${r.lang} ${r.ask}: "${r.text}" -> ${r.got}`) : []),
  ].join("\n");
  fs.mkdirSync("eval/out", { recursive: true });
  fs.writeFileSync("eval/out/blind.txt", out + "\n");
  expect(rows.length).toBeGreaterThan(0);
});
