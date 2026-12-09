// Which sentences trigger "the order says more" when nothing was left out.
//   ORDERS=eval/orders-dev.json OUT=file npx vitest run --config vitest.eval.config.ts eval/needless.eval.ts
import fs from "node:fs";
import { it } from "vitest";
import { readOrderFully } from "@/core/orders/reader";

it("lists needless notes", () => {
  const items = JSON.parse(fs.readFileSync(process.env.ORDERS ?? "eval/orders-dev.json", "utf8")) as { id: number; text: string; true: string[]; other: boolean }[];
  const out: string[] = [];
  for (const it of items) {
    const r = readOrderFully(it.text, { dateKnown: true });
    if (!it.other && r.more) for (const l of r.left) out.push(`#${it.id} [${l.why}] ${l.sentence}`);
  }
  fs.writeFileSync(process.env.OUT!, out.join("\n"));
});
