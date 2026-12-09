// The Order Reader: finds what a court order actually says, so it can be
// spoken in plain words without an LLM. Orders on eCourts are mostly English
// with stock phrases ("time allowed subject to cost of Rs. 500/- payable to
// the plaintiff", "status quo to be maintained"); some are in Hindi.
//
// It reads sentence by sentence, because the words that turn a meaning around
// ("rejected", "recalled", "set aside") are in the same sentence. The reader
// never guesses: a sentence it does not know is left out, and `more` says that
// something was left out, so nobody takes a partial explanation for the whole.
//
// Pure: no I/O. Amounts and percentages are copied from the order text.

export type OrderPointKind =
  | "time_reply"
  | "time_more"
  | "reply_closed"
  | "last_chance"
  | "cost"
  | "maintenance"
  | "status_quo"
  | "stay"
  | "appear"
  | "evidence_affidavit"
  | "evidence_filer"
  | "evidence_other"
  | "not_guilty"
  | "bail"
  | "bail_refused"
  | "warrant"
  | "warrant_recalled"
  | "notice"
  | "decree_money"
  | "interest"
  | "dismissed"
  | "application_rejected"
  | "reserved"
  | "ex_parte"
  | "mediation"
  | "counselling";

export type Payee = "filer" | "other";
export type OrderPoint = { kind: OrderPointKind; amount?: string; percent?: string; payee?: Payee };
export type OrderReading = { points: OrderPoint[]; more: boolean };

/** A whole Hindi word: JavaScript's \b does not know Devanagari, and "प्रतिवादी" contains "वादी". */
const hi = (words: string) => /(?<![\p{L}\p{M}])/u.source + "(?:" + words + ")" + /(?![\p{L}\p{M}])/u.source;
const FILER = new RegExp(/\b(plaintiff|plff|pltf|petitioner|complainant|applicant|claimant)s?\b/.source + "|" + hi("वादी|याची|परिवादी|आवेदक"), "iu");
const OTHER = new RegExp(/\b(defendant|deft|respondent|accused|opposite party)s?\b/.source + "|" + hi("प्रतिवादी|विपक्षी|अभियुक्त|अनावेदक"), "iu");

/** Which side a piece of text names; undefined when it names both or neither. */
function sideIn(text: string): Payee | undefined {
  const filer = FILER.test(text);
  const other = OTHER.test(text);
  return filer === other ? undefined : filer ? "filer" : "other";
}

const MONEY = /(?:\brs\.?|\binr|₹|रु(?:0|०|\.)?|रुपये)\s*([\d,]+(?:\.\d+)?)|([\d,]+)\s*(?:\/-)?\s*(?:रुपये|रुपए|रूपये)/gi;
const amountsIn = (text: string) => [...text.matchAll(MONEY)].map((m) => (m[1] ?? m[2]).replace(/,$/, ""));
/** A request, not a decision. */
const ASKED = /\b(prays?|prayed|seeks?|seeking|sought|requests?|requested|submits?|submitted|moved|opposes|whether|liable\s+to)\b|निवेदन|प्रार्थना की|(करने|[^ ।]+[एे] जाने) (का|की|के|हेतु)|जा(ए|ये|वे|एँ|एं)ग[ाीे]/i;
/** Something that happened before this order, or to someone else. */
const PAST = /\b(was|were|had|earlier|previously|already|vide\s+(which|order|judgment)|last\s+date|LDOH|co-accused|not\s+issued|could\s+not|served)\b|\sथ[ाीे](?=[\s।,]|$)|पूर्व में|पूर्व पारित|चुक[ाीे]|सह[- ]?अभियुक्त/i;
/** What follows is only a threat: "failing which …", "otherwise warrants shall be issued". */
const THREAT = /\b(failing\s+which|otherwise|or\s+else|in\s+default(\s+of\s+which)?|if\s+(not|he|she|they|the|any)\b|in\s+case\s+(of|the))|अन्यथा|(?:यदि|अगर)\s/i;
/** Any of these patterns. */
const any = (...res: RegExp[]) => new RegExp(res.map((re) => re.source).join("|"), "iu");

/** Who gets the money. Only when the order says "to" them: a name nearby is not enough. */
function payeeIn(text: string): Payee | undefined {
  const en = /\b(?:payable|paid|pay|given|costs?)\s+to\s+(?:the\s+)?(\w+(?:\s+party)?)/i.exec(text);
  if (en) return sideIn(en[1]);
  const deva = /([\p{L}\p{M}]+)\s+को\s+(?:देय|दिया|दे|भुगतान|अदा)/u.exec(text);
  return deva ? sideIn(deva[1]) : undefined;
}

const REFUSED = /\b(rejected|refused|declined|disallowed|dismissed|vacated|not\s+(allowed|granted))\b|खारिज|ख़ारिज|निरस्त|नामंजूर|अस्वीकार/i;
const UNDONE = /\b(recalled|cancelled|canceled|withdrawn|set\s+aside|vacated|returned|unexecuted|stayed)\b|निरस्त|रद्द|वापस|अपास्त/i;
const REPLY = /\b(written statement|WS|reply|rejoinder|replication|objections?|counter)\b|जवाब/i;
const WRITTEN_STATEMENT = /\b(written statement|WS)\b/i;
const TIME = /\b(time|adjournment|opportunity)\b|समय|अवसर/i;
const CLOSED = /\b(closed|forfeited|struck\s+off)\b|समाप्त|बन्द|बंद/i;
const GRANTED = /\b(allowed|granted|given|extended)\b|दिया|प्रदान|स्वीकृत|स्वीकार/i;
const BAIL = /\bbail\b|(जमानत|ज़मानत)(?!ी)/i;
const APPLICATION = /\b(applications?|IA|prayer|(petition|request)\s+(under|for))\b|आवेदन|प्रार्थना[- ]?पत्र|अर्ज[ीि]/i;
const EVIDENCE_DUE = /\b(lead|adduce|produce|file|bring)\s+(?:[\w-]+\s+){0,3}(evidence|witness(es)?)\b/i;

/** about: the sentence may speak of the past, because it changes or extends something old. */
type Rule = { kind: OrderPointKind; re: RegExp; unless?: RegExp; about?: RegExp };

/** Read within one sentence. */
const RULES: Rule[] = [
  { kind: "reserved", re: /\breserved\s+for\s+(judg(e)?ment|orders?)\b|\b(judg(e)?ment|orders?)\s+(is\s+)?reserved\b|(फैसला|फ़ैसला|निर्णय) सुरक्षित/i, unless: /\bde-?reserved\b/i },
  { kind: "reply_closed", re: /\b(right|opportunity|chance)\b.*\b(written statement|WS|reply)\b.*\b(closed|forfeited|struck\s+off)\b|जवाब[^।]*(अवसर|अधिकार)[^।]*(समाप्त|बन्द|बंद)\s+(किया|कर)/i, unless: /\b(set\s+aside|recalled|recall|not\s+closed)\b/i, about: /(समाप्त|बन्द|बंद) किया जाता/ },
  { kind: "last_chance", re: /\b(last|final)\s+(and\s+final\s+)?(opportunity|chance)\b|अंतिम अवसर|आखिरी मौका|आख़िरी मौक़ा/i, unless: REFUSED },
  { kind: "status_quo", re: /\bstatus\s*quo\b|यथास्थिति/i, unless: any(REFUSED, UNDONE, /समाप्त/), about: /\b(continues?|continued|extended)\b|बढ़ाया|बढाया/i },
  { kind: "stay", re: /\binterim\s+order\b.*\b(extended|continued?s?)\b|\b(stay|injunction)\b.*\b(granted|allowed|operative|continues?|continued|extended)\b|\b(is|are|be|stands?)\s+(hereby\s+)?restrained\b|स्थगन आदेश[^।]*(जारी|दिया|बढ़ाया|बढाया|प्रभावी)/i, unless: any(REFUSED, UNDONE, /नहीं/), about: /\b(continues?|continued|extended)\b|बढ़ाया|बढाया/i },
  { kind: "appear", re: /\b(personal appearance|present in person|appear in person|personally present)\b|स्वयं उपस्थित/i, unless: /\b(exempt(ed|ion)?|dispensed|not\s+required)\b/i },
  { kind: "not_guilty", re: /\b(pleaded|pleads?)\s+not\s+guilty\b|\bclaim(ed|s)\s+trial\b|दोष स्वीकार नहीं|(आरोप|अपराध|जुर्म)[^।]*(इन्कार|इनकार)/i, unless: /\d[./-]\d{1,2}[./-]\d{2,4}/ },
  { kind: "bail", re: /\bbail\b.*\b(granted|allowed)\b|\b(admitted\s+to|released\s+on|enlarged\s+on)\s+bail\b|(जमानत|ज़मानत)(?!ी)[^।]*(स्वीकार|मंजूर|मंज़ूर)/i, unless: any(REFUSED, UNDONE) },
  { kind: "bail_refused", re: /\bbail\b.*\b(rejected|refused|declined|dismissed|cancelled|not\s+granted)\b|(जमानत|ज़मानत)(?!ी)[^।]*(खारिज|ख़ारिज|निरस्त|नामंजूर|अस्वीकार)/i },
  { kind: "warrant_recalled", re: /\b(warrants?|NBWs?|BWs?)\b.*\b(recalled|cancelled|canceled|withdrawn)\b|(?:वारंट|वारण्ट|वारन्ट)[^।]*(निरस्त|रद्द|वापस)/i, about: /\b(is|are|stands?|be)\s+(hereby\s+)?(recalled|cancelled|canceled|withdrawn)\b/i },
  { kind: "warrant", re: /\b(issue|issued)\b.*\b(warrants?|NBWs?|BWs?)\b|\b(warrants?|NBWs?|BWs?)\b.*\b(be\s+issued|issued|issue)\b|(?:वारंट|वारण्ट|वारन्ट)[^।]*जारी/i, unless: UNDONE },
  { kind: "notice", re: /\b(issue|issued)\s+(fresh\s+|suit\s+)?(notice|summons)\b|\b(notice|summons)\b.*\b(be\s+issued|issued)\b|\bbe\s+summoned\b|(नोटिस|समन|सम्मन)[^।]*(जारी|तलब)/i, unless: UNDONE },
  { kind: "ex_parte", re: /\bplaced\s+ex[- ]?parte\b|\b(proceed(ed|ings?)?|heard|hearing)\b.*\bex[- ]?parte\b|\bex[- ]?parte\s+(proceedings?|hearing|evidence)\b|एकपक्षीय (कार्यवाही|सुनवाई)/i, unless: any(REFUSED, UNDONE, /\b(injunction|stay|decree)\b/) },
  { kind: "mediation", re: /\b(referred|sent|refer)\b.*\bmediation\b|मध्यस्थता[^।]*(भेजा|भेजे|संदर्भित)/i, unless: /\b(failed|failure|unsuccessful)\b|विफल|असफल/i },
  { kind: "counselling", re: /\b(referred|sent|refer|directed|appear)\b.*\bcounsell?(ing|ors?)\b|परामर्श[^।]*(भेजा|भेजे)/i, unless: /\b(failed|failure|unsuccessful)\b|विफल|असफल/i },
];

const PARTY = "(?:the |both |all )?(?:learned |Ld )?(?:counsels?|advocates?|parties|sides|plaintiffs?|petitioners?|complainants?|applicants?|defendants?|respondents?|accused)(?: (?:for|of) (?:the |both )?\\w+)?";
/** Sentences that tell the litigant nothing, so leaving them out loses nothing. */
const ROUTINE = new RegExp(
  `^(?:heard(?: ${PARTY})?|perused(?: the)?(?: case)? (?:record|file)s?|(?:${PARTY}(?: and |, )?)+ (?:is |are )?present|decree sheet be (?:drawn|prepared)(?: up| accordingly)?|ordered accordingly|file be consigned to (?:the )?record(?: room)?|पुकारा गया|सुना गया)[.।]?$`,
  "i",
);
/** "Put up for W.S. on 12.01.2027": only the date matters, and the case record has that. */
const LISTING = /^(put up|list(ed)?|fix(ed)?|post(ed)?|adjourned|(the )?(case|matter) (is |be )?(put up|adjourned|listed|fixed|posted)|next date|to come up)\b(?!.*\b(deposit|pay|paid|produce|bring|appear|failing)\b)/i;
const DATE = /\b\d{1,2}[./-]\d{1,2}[./-]\d{2,4}\b|\b\d{1,2}(st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\w*|\b(mon|tues|wednes|thurs|fri|satur|sun)day\b|(सोम|मंगल|बुध|गुरु|शुक्र|शनि|रवि)वार/i;
/** A deadline or a threat inside a sentence that was otherwise understood. */
const CONDITION = /\b(within|on or before|failing which|in default|provided that|on the condition)\b|\bby\s+\d|के भीतर|अन्यथा/i;
const DIRECTIVE = /\b(shall|must|(is|are)\s+directed)\b/gi;

function sentencesOf(text: string): string[] {
  return text
    .split(/\n\s*\n/)
    .flatMap((para) =>
      para
        .replace(/\s+/g, " ")
        // Dots that do not end a sentence: "Rs. 500", "Ld. counsel", "W.S.", "C.P.C."
        .replace(/\b(Rs|Ld|Shri|Sh|Smt|Mr|Mrs|Ms|Dr|Adv|Nos?|Sec|vs|dt|Ct|Ex|u\/s)\.\s*/gi, "$1 ")
        // "deft. is found …", but not "for deft. WS not filed."
        .replace(/\b(plff|defts?|pltf|resp|petr|compl|acc)\.\s+(?=[a-z])/g, "$1 ")
        .replace(/\b(?:[A-Za-z]\.\s?){2,}/g, (m, at: number, all: string) => {
          const after = all.slice(at + m.length);
          const end = !after ? "." : /^[A-Z][a-z]/.test(after) ? ". " : " ";
          return m.replace(/[.\s]/g, "") + end;
        })
        .split(/(?<=[.।;?!])\s+/),
    )
    .map((s) => s.trim())
    .filter((s) => /[\p{L}\p{N}]/u.test(s));
}

/**
 * Read an order. `dateKnown`: the next date is told from the case record, so a
 * date in "put up on …" is not something left out.
 */
export function readOrderFully(text: string, opts: { dateKnown?: boolean } = {}): OrderReading {
  const sentences = sentencesOf(text);
  const points: OrderPoint[] = [];
  let more = false;

  // Time is often asked for in one sentence and given in the next.
  const asksTime = (s: string) => TIME.test(s) && REPLY.test(s) && !CLOSED.test(s) && !PAST.test(s);
  const refusesTime = (s: string) => (TIME.test(s) || /\b(prayer|request)\b/i.test(s)) && REFUSED.test(s);
  const givesTime = (s: string) => TIME.test(s) && GRANTED.test(s) && !REFUSED.test(s) && !PAST.test(s);
  const timeGiven = sentences.some(givesTime) && !sentences.some(refusesTime);
  const timePoint = (s: string): OrderPoint => ({ kind: sideIn(s) === "other" || (WRITTEN_STATEMENT.test(s) && sideIn(s) !== "filer") ? "time_reply" : "time_more" });

  for (const [i, whole] of sentences.entries()) {
    const found: OrderPoint[] = [];
    // A threat is not a decision: read only what comes before it.
    const s = whole.split(THREAT)[0];
    const threat = THREAT.test(whole);
    const amounts = amountsIn(whole);
    const now = !PAST.test(s) && !ASKED.test(s);
    const before = sentences.slice(0, i);

    // "Suit decreed for recovery of Rs. 2,40,000/- with interest at 9% per annum"
    if (now && /\b(suit|claim|petition)\b.*\b(decreed|allowed)\b|\bdecreed?\s+for\b|\bawarded\b|\bheld\s+entitled\s+to\b|डिक्री (किया|की) जात/i.test(s) && !REFUSED.test(s) && !/\bcosts?\s+of\b|\bmaintenance\b/i.test(s) && amountsIn(s)[0]) {
      found.push({ kind: "decree_money", amount: amountsIn(s)[0] });
    }
    if (found.length || points.some((p) => p.kind === "decree_money")) {
      const interest = /interest\s+(?:at\s+|@\s*)?(?:the\s+rate\s+of\s+)?(\d+(?:\.\d+)?)\s*%/i.exec(s) ?? /(\d+(?:\.\d+)?)\s*(?:%|प्रतिशत)[^।]*ब्याज/.exec(s);
      if (interest && now) found.push({ kind: "interest", percent: interest[1] });
    }

    for (const rule of RULES) if (rule.re.test(s) && !rule.unless?.test(s) && (now || rule.about?.test(s))) found.push({ kind: rule.kind });

    if (now && REFUSED.test(s) && !BAIL.test(s) && !UNDONE.test(s.replace(/निरस्त|\bvacated\b|\b(suit|complaint|petition|appeal)\s+is\s+dismissed\s+as\s+withdrawn\b/gi, ""))) {
      // An application turned down is not the case turned down.
      const same = /^(the\s+)?same\b/i.test(s) && APPLICATION.test(sentences[i - 1] ?? "");
      if (APPLICATION.test(s) || same) {
        if (!TIME.test(s) && /\b(rejected|refused|declined|disallowed|dismissed)\b|खारिज|ख़ारिज|निरस्त|नामंजूर|अस्वीकार/i.test(s) && !/\bprayer\b|\brequest\b/i.test(s)) {
          // "Application stands dismissed" means the one spoken of just before.
          const bare = same || /^(the\s+|this\s+)?application\s+(is|stands?|be)\b|^(अतः\s+)?प्रार्थना[- ]?पत्र\s+(खारिज|ख़ारिज|निरस्त|अस्वीकार)/i.test(s);
          const last = bare ? before.filter((b) => APPLICATION.test(b)).pop() : undefined;
          found.push({ kind: last && BAIL.test(last) ? "bail_refused" : "application_rejected" });
        }
      } else if (/\b(suit|petition|complaint|case|appeal|claim)\s+(of\s+(the\s+)?\w+\s+)?(is\s+|stands\s+|be\s+)?(hereby\s+|accordingly\s+)?dismissed\b|\bsuit\s+(of|for)\b.*\b(is|stands)\s+(hereby\s+|accordingly\s+)?dismissed\b/i.test(s) && !/\bcounter[- ]?claim\b/i.test(s)) {
        found.push({ kind: "dismissed" });
      } else if (new RegExp(hi("वाद|मुकदमा|मुक़दमा|परिवाद|अपील|दावा|केस") + ".*(खारिज|ख़ारिज)", "u").test(s)) {
        found.push({ kind: "dismissed" });
      }
    }

    if (timeGiven && asksTime(s)) found.push(timePoint(s));
    // "WS not filed. Time sought for the same. Heard. Allowed."
    if (/^((the\s+)?(request|prayer|same)\s+)?(is\s+)?(allowed|granted)\.?$/i.test(s)) {
      const asked = before.map((b, at) => ({ b, at })).filter(({ b }) => !/^heard\b/i.test(b)).pop();
      if (asked && ASKED.test(asked.b) && TIME.test(asked.b)) {
        const topic = REPLY.test(asked.b) ? asked.b : (sentences[asked.at - 1] ?? "") + " " + asked.b;
        if (REPLY.test(topic) && !points.some((p) => p.kind === "time_reply" || p.kind === "time_more")) found.push(timePoint(topic));
      }
    }

    const dueHindi = /साक्ष्य[^।]*(प्रस्तुत|पेश) कर(े|ें)(?![\p{L}\p{M}])/u.test(s);
    if (now && (dueHindi || EVIDENCE_DUE.test(s)) && !/\b(filed|closed|tendered|recorded|wishes)\b/i.test(s)) {
      const side = sideIn(s);
      if (side === "other") found.push({ kind: "evidence_other" });
      if (side === "filer") found.push({ kind: /\baffidavit\b|शपथ/i.test(s) ? "evidence_affidavit" : "evidence_filer" });
    }

    // "subject to cost of Rs. 500/- payable to the plaintiff"
    const cost = /\bcosts?\s+(?:of\s+)?(?:rs|inr|₹)|(?:\brs|₹)\s*[\d,]+(?:\/-)?\s+as\s+costs?\b|हर्जाना|हर्जाने|हर्जा|हर्जे|खर्चा/i.exec(s);
    if (cost) {
      const asked = ASKED.test(s.slice(0, cost.index)) && !GRANTED.test(s);
      const old = /\b(waived|recalled|last\s+date|imposed\s+(earlier|on|upon)|was\s+imposed)\b|(?<!\bbe\s)\b(paid|deposited)\b(?!\s+to)|माफ/i.test(s.slice(cost.index)) || /\b(previous|earlier|unpaid|waiver\s+of)\s+$/i.test(s.slice(0, cost.index));
      const amount = amountsIn(s.slice(cost.index))[0] ?? amountsIn(s)[0];
      if (amount && !asked && !old) found.push({ kind: "cost", amount, payee: payeeIn(s.slice(cost.index)) });
    }

    const monthly = /\bper month\b|\bPM\b|\bmonthly\b|प्रति ?माह|मासिक/i.test(s);
    const aboutMaintenance = /\bmaintenance\b|भरण[- ]?पोषण/i;
    const toPay = /\b(shall|directed\s+to)\s+pay\b/i.test(s) && before.some((b) => aboutMaintenance.test(b));
    if (now && monthly && (aboutMaintenance.test(s) || toPay) && amounts.length === 1 && !REFUSED.test(s) && !/\b(claims?|arrears|getting|receiving)\b/i.test(s)) {
      found.push({ kind: "maintenance", amount: amounts[0] });
    }

    if (threat) more = true;
    const grantOnly = timeGiven && givesTime(s) && sentences.some(asksTime);
    const said = new Set(found.map((p) => p.amount));
    if (found.length || grantOnly) {
      if (amounts.some((a) => !said.has(a)) || CONDITION.test(whole) || DATE.test(whole) || (whole.match(DIRECTIVE)?.length ?? 0) > Math.max(1, found.length)) more = true;
    } else if (LISTING.test(whole)) {
      if (DATE.test(whole) && !opts.dateKnown) more = true;
    } else if (!ROUTINE.test(whole)) {
      more = true;
    }
    for (const p of found) {
      const same = points.find((q) => q.kind === p.kind);
      if (!same) points.push(p);
      else if (same.amount !== p.amount) more = true;
    }
  }

  // Order the points the way a person would want to hear them: the outcome
  // first, then what changed, then what is asked of them.
  const ORDER: OrderPointKind[] = [
    "dismissed", "decree_money", "interest", "reserved", "not_guilty", "bail", "bail_refused", "warrant", "warrant_recalled", "ex_parte",
    "application_rejected", "time_reply", "time_more", "reply_closed", "last_chance", "cost", "maintenance", "status_quo", "stay", "notice",
    "mediation", "counselling", "evidence_affidavit", "evidence_filer", "evidence_other", "appear",
  ];
  points.sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
  return { points, more };
}

export function readOrder(text: string): OrderPoint[] {
  return readOrderFully(text).points;
}
