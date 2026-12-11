// Fails CI when Tareekh's explanations of court orders get less accurate.
// Scored on 240 labelled orders (eval/orders-*.json) with eval/score-orders.ts.
//
// wrong: a statement the order does not support. Must stay at zero.
// silent: an order with more in it than was explained, where the reader did
//   not flag it. The reply still ends "these are the main points", but the
//   stronger "the order says more" note should come up; this must not grow.
//
// When a change lowers a count, lower its ceiling here too.

import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { scoreOrders, type Item } from "../eval/score-orders";

const SETS = { "orders-dev": 5, "orders-blind": 7, "orders-blind-3": 9 } as const;

describe("order explanations stay accurate", () => {
  for (const [set, silentMax] of Object.entries(SETS)) {
    it(`${set}: no wrong statements, at most ${silentMax} orders silently incomplete`, () => {
      const { n, out } = scoreOrders(JSON.parse(fs.readFileSync(`eval/${set}.json`, "utf8")) as Item[]);
      expect(n.wrong, out.filter((l) => l.includes("WRONG")).join("\n")).toBe(0);
      expect(n.silent).toBeLessThanOrEqual(silentMax);
    });
  }
});
