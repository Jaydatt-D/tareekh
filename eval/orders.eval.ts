// Scores the Order Reader on labelled court orders.
//
//   ORDERS=eval/orders-blind.json npx vitest run --config vitest.eval.config.ts eval/orders.eval.ts
//
// wrong   a statement the order does not support: the worst kind of mistake
// missed  a true statement that was not said
// silent  something was left out and the person was not told so
//
// Both sets were written by an AI that had not seen the reader. orders-dev.json
// was used to write its rules. orders-blind.json was scored once unseen, on
// 8 December 2026: 6 of 67 statements wrong, nothing left out silently (the
// reader before it: 17 of 52 wrong, 33 of 80 orders silently incomplete). Its
// mistakes were then fixed, so a score on it today is no longer blind.
// OUT=file also writes every mistake there.

import fs from "node:fs";
import { it } from "vitest";
import { scoreOrders, type Item } from "./score-orders";

const file = process.env.ORDERS ?? "eval/orders-blind.json";

it("scores the Order Reader", () => {
  const { n, out } = scoreOrders(JSON.parse(fs.readFileSync(file, "utf8")) as Item[]);
  if (process.env.OUT) fs.writeFileSync(process.env.OUT, out.join("\n"));
  if (process.env.SCORE) fs.writeFileSync(process.env.SCORE, JSON.stringify(n) + "\n");
  console.log(n);
});
