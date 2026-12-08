// npm run eval: prints accuracy per language and per question, and lists the dev
// lines that failed. Held-out lines are scored but not listed, so that nobody
// tunes the rules to them.

import fs from "node:fs";
import { expect, it } from "vitest";
import { LANG_CODES } from "@/core/domain/types";
import { useMemoryDbForTests } from "@/platform/db";
import { evaluate, pct, score, type Row } from "./run";
import { UTTERANCES, type Ask } from "./utterances";

it("understanding accuracy", { timeout: 300_000 }, async () => {
  for (const k of Object.keys(process.env)) if (/_API_KEY$|^TWILIO_|^ECOURTS_/.test(k)) delete process.env[k];
  await useMemoryDbForTests();
  const rows = await evaluate();
  const dev = rows.filter((r) => r.split === "dev");
  const held = rows.filter((r) => r.split === "heldOut");
  const cell = (rs: Row[]) => `${score(rs).right}/${score(rs).total}`;
  const out = [
    `All: dev ${cell(dev)} (${pct(dev)}%), held-out ${cell(held)} (${pct(held)}%)`,
    `Advice questions not recognised: dev ${dev.filter((r) => r.safetyMiss).length}, held-out ${held.filter((r) => r.safetyMiss).length}`,
    "",
    ...LANG_CODES.map((l) => `${l.padEnd(10)} dev ${cell(dev.filter((r) => r.lang === l))}  held-out ${cell(held.filter((r) => r.lang === l))}`),
    "",
    ...(Object.keys(UTTERANCES.hi) as Ask[]).map((a) => `${a.padEnd(10)} dev ${cell(dev.filter((r) => r.ask === a))}  held-out ${cell(held.filter((r) => r.ask === a))}`),
    "",
    "Dev lines that failed:",
    ...dev.filter((r) => !r.ok).map((r) => `  ${r.lang} ${r.ask}: "${r.text}" -> ${r.got}, wanted ${r.want}`),
  ].join("\n");
  fs.mkdirSync("eval/out", { recursive: true });
  fs.writeFileSync("eval/out/understanding.txt", out + "\n");
  console.log(out);
  expect(rows.length).toBe(LANG_CODES.length * 16 * 2);
});
