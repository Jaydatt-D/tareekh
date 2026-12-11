// The Order Reader's scorer, shared by eval/orders.eval.ts (prints the score)
// and tests/accuracy-gate.test.ts (fails CI if answers get less accurate).
// See eval/orders.eval.ts for what each count means.

import { readOrderFully, type OrderPoint } from "@/core/orders/reader";

export type Item = { id: number; text: string; true: string[]; other: boolean };
const label = (p: OrderPoint) => (p.kind === "cost" ? `cost:${p.amount}:${p.payee ?? "unstated"}` : [p.kind, p.amount ?? p.percent].filter(Boolean).join(":"));

/** A vaguer but true statement is not wrong. */
function supported(said: string, truth: string[]): boolean {
  if (truth.includes(said)) return true;
  if (said === "time_more") return truth.includes("time_reply");
  if (said === "evidence_filer") return truth.includes("evidence_affidavit");
  const cost = /^cost:(.*):unstated$/.exec(said);
  return Boolean(cost && truth.some((t) => t.startsWith(`cost:${cost[1]}:`)));
}

const covered = (t: string, said: string[]) =>
  said.some((s) => supported(s, [t])) || (t === "time_more" && said.includes("time_reply")) || (t === "evidence_filer" && said.includes("evidence_affidavit"));

export function scoreOrders(items: Item[]) {
  const n = { orders: items.length, said: 0, wrong: 0, ordersWithWrong: 0, truths: 0, missed: 0, incomplete: 0, silent: 0, needlessNote: 0, nothing: 0 };
  const out: string[] = [];
  for (const it of items) {
    const { points, more } = readOrderFully(it.text, { dateKnown: true });
    const said = points.map(label);
    const wrong = said.filter((s) => !supported(s, it.true));
    const missed = it.true.filter((t) => !covered(t, said));
    // With no points at all the app says it cannot explain the order.
    const told = more || !points.length;
    const incomplete = missed.length > 0 || it.other;
    n.said += said.length;
    n.wrong += wrong.length;
    n.ordersWithWrong += wrong.length ? 1 : 0;
    n.truths += it.true.length;
    n.missed += missed.length;
    n.incomplete += incomplete ? 1 : 0;
    n.silent += incomplete && !told ? 1 : 0;
    n.needlessNote += !incomplete && more ? 1 : 0;
    n.nothing += points.length ? 0 : 1;
    if (wrong.length || missed.length || (incomplete && !told)) out.push(`#${it.id} ${wrong.length ? `WRONG ${wrong} ` : ""}${missed.length ? `missed ${missed} ` : ""}${incomplete && !told ? "SILENT " : ""}\n   ${it.text}\n   said: ${said} | true: ${it.true} | other: ${it.other}`);
  }
  return { n, out };
}
