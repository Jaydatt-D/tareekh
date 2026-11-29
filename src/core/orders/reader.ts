// The Order Reader: finds what a court order actually says, so it can be
// spoken in plain words without an LLM. Orders on eCourts are mostly English
// with stock phrases ("time allowed subject to cost of Rs. 500/- payable to
// the plaintiff", "status quo to be maintained"); some are in Hindi. Each
// pattern below is one such phrase. Anything not recognised is left out:
// the reader never guesses, and an order with no recognised point is
// reported as "can't put this in simple words" instead.
//
// Pure: no I/O. Amounts and percentages are copied from the order text.

export type OrderPointKind =
  | "time_reply"
  | "last_chance"
  | "cost"
  | "status_quo"
  | "stay"
  | "appear"
  | "evidence_affidavit"
  | "not_guilty"
  | "bail"
  | "warrant"
  | "decree_money"
  | "interest"
  | "dismissed"
  | "reserved"
  | "ex_parte"
  | "counselling";

export type Payee = "filer" | "other";
export type OrderPoint = { kind: OrderPointKind; amount?: string; percent?: string; payee?: Payee };

const FILER = /(plaintiff|petitioner|complainant|applicant|claimant|वादी|याची|परिवादी)/i;
const OTHER = /(defendant|respondent|accused|opposite party|प्रतिवादी|विपक्षी|अभियुक्त)/i;

/** "Rs. 2,40,000/-" → "2,40,000"; "₹500" → "500". */
function amountAfter(text: string, from: number): string | undefined {
  const m = /(?:rs\.?|inr|₹|रु\.?|रुपये)\s*([\d,]+(?:\.\d+)?)/i.exec(text.slice(from, from + 80));
  return m?.[1]?.replace(/,$/, "");
}

function payeeNear(text: string, from: number): Payee | undefined {
  const window = text.slice(from, from + 120);
  const to = /(payable|to be paid|paid|देय)\s+(to\s+)?(the\s+)?(\w+)/i.exec(window);
  const who = to?.[4] ?? window;
  if (FILER.test(who)) return "filer";
  if (OTHER.test(who)) return "other";
  return undefined;
}

type Rule = { kind: OrderPointKind; re: RegExp; unless?: RegExp };

const RULES: Rule[] = [
  { kind: "dismissed", re: /\b(suit|petition|complaint|case|appeal|application)\s+(is\s+|stands\s+)?dismissed\b|खारिज|ख़ारिज/i },
  { kind: "reserved", re: /\breserved\s+for\s+(judg(e)?ment|orders?)\b|फैसला सुरक्षित|निर्णय सुरक्षित/i },
  { kind: "time_reply", re: /\b(time|adjournment)\b[^.]{0,80}\b(written statement|w\.?\s?s\.?|reply|objections?|counter)\b|\b(written statement|reply)\b[^.]{0,80}\btime\b[^.]{0,40}\b(allowed|granted|given)\b|जवाब[^।.]{0,40}समय/i },
  { kind: "last_chance", re: /\blast\s+(and\s+final\s+)?(opportunity|chance)\b|अंतिम अवसर|आखिरी मौका/i },
  { kind: "status_quo", re: /\bstatus\s*quo\b|यथास्थिति/i },
  { kind: "stay", re: /\b(interim|ad[- ]interim)?\s*(stay|injunction)\b[^.]{0,40}\b(granted|allowed|operative|continue[sd]?|extended)\b|स्थगन/i, unless: /\b(rejected|refused|vacated|dismissed)\b/i },
  { kind: "appear", re: /\b(personal appearance|present in person|appear in person|personally present)\b|स्वयं उपस्थित/i },
  { kind: "evidence_affidavit", re: /\b(lead|adduce|file)\s+(his|her|its|their)?\s*evidence\b|\bevidence\s+(by|on)\s+affidavit\b|\baffidavit\s+in\s+evidence\b/i },
  { kind: "not_guilty", re: /\bpleaded\s+not\s+guilty\b|\bclaimed\s+trial\b|दोष स्वीकार नहीं/i },
  { kind: "bail", re: /\bbail\s+(is\s+)?(granted|allowed)\b|\badmitted\s+to\s+bail\b|\breleased\s+on\s+bail\b|जमानत (स्वीकार|मंजूर)/i, unless: /\bbail\b[^.]{0,30}\b(rejected|refused|dismissed|cancelled)\b/i },
  { kind: "warrant", re: /\b(bailable|non[- ]bailable)\s+warrants?\b|\bN\.?B\.?W\.?\b|\bwarrant\s+(of\s+arrest\s+)?(is\s+)?issued\b|वारंट/i },
  { kind: "ex_parte", re: /\bex[- ]?parte\b|एकपक्षीय/i },
  { kind: "counselling", re: /\b(counsell?ing|counsell?or|referred\s+to\s+mediation|mediation\s+cent(re|er))\b|परामर्श/i },
];

export function readOrder(text: string): OrderPoint[] {
  const t = text.replace(/\s+/g, " ").trim();
  if (!t) return [];
  const points: OrderPoint[] = [];
  const seen = new Set<OrderPointKind>();
  const push = (p: OrderPoint) => {
    if (!seen.has(p.kind)) {
      seen.add(p.kind);
      points.push(p);
    }
  };

  // A money decree: "decreed for (recovery of) Rs. 2,40,000/- with interest at 9% per annum".
  const decree = /\b(suit|claim|petition)\s+(is\s+)?(decreed|allowed)\b|\bdecree[d]?\s+for\b|\baward(ed)?\b[^.]{0,30}(rs\.?|₹)/i.exec(t);
  if (decree) {
    const amount = amountAfter(t, decree.index);
    if (amount) push({ kind: "decree_money", amount });
    const interest = /interest\s+(at\s+(the\s+rate\s+of\s+)?)?(\d+(?:\.\d+)?)\s*%/i.exec(t.slice(decree.index));
    if (interest) push({ kind: "interest", percent: interest[3] });
  }

  for (const rule of RULES) {
    const m = rule.re.exec(t);
    if (!m) continue;
    if (rule.unless && rule.unless.test(t.slice(Math.max(0, m.index - 40), m.index + m[0].length + 40))) continue;
    push({ kind: rule.kind });
  }

  // Costs: "subject to (a) cost of Rs. 500/- payable to the plaintiff".
  const cost = /\b(subject to|on|with)?\s*(a\s+)?costs?\s+(of\s+)?(rs\.?|inr|₹)|हर्जाना|खर्चा/i.exec(t);
  if (cost) {
    const amount = amountAfter(t, cost.index);
    if (amount) push({ kind: "cost", amount, payee: payeeNear(t, cost.index) });
  }

  // Order the points the way a person would want to hear them: the outcome
  // first, then what changed, then what is asked of them.
  const ORDER: OrderPointKind[] = ["dismissed", "decree_money", "interest", "reserved", "not_guilty", "bail", "warrant", "ex_parte", "time_reply", "last_chance", "cost", "status_quo", "stay", "counselling", "evidence_affidavit", "appear"];
  return points.sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
}
