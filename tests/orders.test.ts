// "Explain my order": the Order Reader, its spoken sentences in every
// language, and the whole flow from "aadesh samjhao" to a grounded answer.

import { beforeEach, describe, expect, it } from "vitest";
import { LANG_CODES } from "@/core/domain/types";
import { readOrder } from "@/core/orders/reader";
import { ORDER_PHRASES } from "@/core/orders/phrases";
import { composeOrderText } from "@/core/grounding/templates";
import { understandByRules } from "@/core/nlu/rules";
import { useMemoryDbForTests } from "@/platform/db";
import { runTurn } from "@/services/turn-service";

const PATNA_ORDER =
  "Heard. Learned counsel for the defendant prays for time to file written statement and reply to the petition under Order XXXIX Rules 1 and 2 CPC. Time allowed subject to cost of Rs. 500/- payable to the plaintiff. Status quo regarding the suit land to be maintained by both parties till the next date.";

describe("Order Reader", () => {
  it("reads time, cost (with who is paid) and status quo", () => {
    expect(readOrder(PATNA_ORDER)).toEqual([{ kind: "time_reply" }, { kind: "cost", amount: "500", payee: "filer" }, { kind: "status_quo" }]);
  });

  it("reads a money decree with interest", () => {
    expect(readOrder("Suit decreed for recovery of Rs. 2,40,000/- with interest at 9% per annum from the date of filing.")).toEqual([
      { kind: "decree_money", amount: "2,40,000" },
      { kind: "interest", percent: "9" },
    ]);
  });

  it("reads a criminal order: plea and evidence on affidavit", () => {
    const pts = readOrder("Accused pleaded not guilty and claimed trial. Complainant to lead evidence on affidavit on the next date.").map((p) => p.kind);
    expect(pts).toEqual(["not_guilty", "evidence_affidavit"]);
  });

  it("does not report bail when bail was refused", () => {
    const kinds = readOrder("Bail application rejected. NBW issued against the accused.").map((p) => p.kind);
    expect(kinds).toContain("warrant");
    expect(kinds).not.toContain("bail");
  });

  it("does not report a stay when the stay was vacated", () => {
    expect(readOrder("Interim stay vacated. Put up for arguments.").map((p) => p.kind)).not.toContain("stay");
  });

  it("reads common Hindi order phrases", () => {
    const kinds = readOrder("यथास्थिति बनाए रखें। अभियुक्त की जमानत स्वीकार की गई।").map((p) => p.kind);
    expect(kinds).toEqual(expect.arrayContaining(["status_quo", "bail"]));
  });

  it("finds nothing in an order with no recognised point, and says so instead of guessing", () => {
    expect(readOrder("Put up on the next date.")).toEqual([]);
    const out = composeOrderText("Put up on the next date.", "hi");
    expect(out.recognised).toBe(false);
    expect(out.text).toContain("15100");
  });
});

describe("order sentences", () => {
  it("exist in every language, carry the amount, and never add another number", () => {
    for (const lang of LANG_CODES) {
      const out = composeOrderText(PATNA_ORDER, lang, "x");
      expect(out.recognised).toBe(true);
      expect(out.text, lang).toContain("500");
      const numbers = out.text.match(/\d+/g) ?? [];
      expect(numbers.every((n) => PATNA_ORDER.includes(n)), `${lang}: ${numbers}`).toBe(true);
    }
  });

  it("each language's button sentence is understood as 'explain the order'", () => {
    for (const lang of LANG_CODES) {
      expect(understandByRules(ORDER_PHRASES[lang].say, "idle", lang).intent, `${lang}: ${ORDER_PHRASES[lang].say}`).toBe("explain_order");
    }
  });
});

describe("explain my order (no keys)", () => {
  beforeEach(() => {
    for (const k of Object.keys(process.env)) if (/_API_KEY$|^TWILIO_|^ECOURTS_/.test(k)) delete process.env[k];
    useMemoryDbForTests();
  });

  it("after finding the case, 'aadesh samjhao' explains the latest order in Hindi", async () => {
    const s = `order-${Date.now()}`;
    await runTurn({ sessionId: s, channel: "web", text: "Ram Prasad versus Shyam Lal, Patna", source: "browser" });
    await runTurn({ sessionId: s, channel: "web", text: "haan", source: "browser" });
    const t = await runTurn({ sessionId: s, channel: "web", text: "order ka matlab samjhao", source: "browser" });
    expect(t.kind).toBe("order_explained");
    expect(t.text).toContain("₹500");
    expect(t.text).toContain("जैसी है वैसी");
    expect(t.card?.latestOrder?.plain).toBeTruthy();
    expect(t.meta.groundedBy).toBe("template");
  });

  it("before any case, asks for the case first", async () => {
    const t = await runTurn({ sessionId: `order-none-${Date.now()}`, channel: "web", text: "aadesh samjhao", source: "browser" });
    expect(t.kind).toBe("no_case");
  });

  it("a case with no order on record says so", async () => {
    const s = `order-empty-${Date.now()}`;
    await runTurn({ sessionId: s, channel: "web", text: "Murugan versus Selvi, Chennai", source: "browser" });
    await runTurn({ sessionId: s, channel: "web", text: "haan", source: "browser" });
    const t = await runTurn({ sessionId: s, channel: "web", text: "explain the order", source: "browser" });
    expect(t.kind).toBe("order_explained");
    expect(t.text).toBe(ORDER_PHRASES[t.lang].none);
  });
});
