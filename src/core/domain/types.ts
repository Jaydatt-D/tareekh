// Domain types shared by every layer. Pure TypeScript: no I/O, no framework.

export const LANG_CODES = ["hi", "en", "bn", "ta", "mr", "te", "gu", "kn", "ml", "pa"] as const;
export type Lang = (typeof LANG_CODES)[number];

/** Languages with hand-written phrases (the full flow works in these without an LLM). */
export const PHRASE_LANGS = LANG_CODES;
export type PhraseLang = Lang;

/** The first five languages, whose text lives inline in phrases.ts, ui.ts and stages.ts. */
export type BaseLang = "hi" | "en" | "bn" | "ta" | "mr";
/** Languages added later; their text lives in the *-more.ts files. */
export type MoreLang = Exclude<Lang, BaseLang>;

export type Channel = "web" | "whatsapp" | "voice" | "telegram";

export type CaseFamily = "civil" | "criminal" | "cheque" | "family" | "motor" | "other";

/** Canonical case stages. Court shorthand ("P.E.", "Def. Ev.", "For Orders") maps onto these. */
export const STAGE_CODES = [
  "filing",
  "notice",
  "appearance",
  "written_statement",
  "reply",
  "issues",
  "plaintiff_evidence",
  "defendant_evidence",
  "evidence",
  "cognizance",
  "bail",
  "charge",
  "plea",
  "prosecution_evidence",
  "accused_statement",
  "defence_evidence",
  "arguments",
  "judgment",
  "orders",
  "mediation",
  "lok_adalat",
  "interim_application",
  "execution",
  "adjourned",
  "disposed",
  "misc",
] as const;
export type StageCode = (typeof STAGE_CODES)[number];

export type LocalNames = Partial<Record<Lang, string>>;

export type Party = {
  name: string;
  advocate?: string;
  /** How a speaker of each language writes and says the name. */
  local?: LocalNames;
};

export type Hearing = {
  /** ISO date, yyyy-mm-dd (India time). */
  date: string;
  /** Purpose exactly as the court wrote it, e.g. "P.E." or "For W.S.". */
  purposeRaw: string;
  stage: StageCode;
  judge?: string;
  /** Business on the date, in the court's own words. */
  business?: string;
  /** Told by the person (their case diary), not in the court record. */
  by?: "you";
  /** The person's own note on this date. */
  note?: string;
  /** Their diary entry, so it can be removed. */
  entryId?: number;
  /** Sent by their lawyer and accepted by them. */
  fromLawyer?: true;
};

export type Order = {
  date: string;
  number?: string;
  kind: "interim" | "final";
  text?: string;
  /** The order's file at its source ("order-3.pdf"), to fetch its words later. */
  file?: string;
};

/** mine: a case the person added themselves (from a paper or typed), private to them. */
export type CaseSourceKind = "live" | "cache" | "sample" | "mine";

export type CaseSource = {
  kind: CaseSourceKind;
  /** Adapter id that produced the record: "ecourts-http", "firecrawl", "sample". */
  provider: string;
  /** When the record was read from its source (ISO timestamp). */
  observedAt: string;
};

export type CaseRecord = {
  cnr: string;
  caseType: { label: string; family: CaseFamily };
  caseNumber?: string;
  filedOn?: string;
  court: {
    name: string;
    /** Short spoken name, e.g. "Patna civil court", in each language. */
    local?: LocalNames;
    district: string;
    districtLocal?: LocalNames;
    state: string;
    courtNumber?: string;
    judge?: string;
  };
  petitioners: Party[];
  respondents: Party[];
  acts?: { act: string; section?: string }[];
  status: { disposed: boolean; decisionDate?: string; nature?: string };
  /** item = the case's number in that day's cause list, when a source gives it. */
  nextHearing?: { date: string; purposeRaw: string; stage: StageCode; item?: number; by?: "you" };
  /** Oldest first. */
  hearings: Hearing[];
  orders: Order[];
  /** Other words people use for this case ("zameen wala case"). */
  aliases?: string[];
  source: CaseSource;
};

/** One case a party-name search found: as much as a read-back needs. */
export type NameHit = { cnr: string; petitioner: string; respondent: string; court: string; district?: string; state?: string; nextDate?: string; disposed: boolean };

export type DialogueStage = "idle" | "confirm" | "choose" | "await_cnr_rest" | "await_phone" | "advice_offer" | "assist_offer" | "remind_offer" | "stop_offer" | "confirm_phone" | "diary_offer" | "diary_ask" | "keep_offer" | "adding" | "lawyer_offer" | "lawyer_phone";

export type Session = {
  id: string;
  channel: Channel;
  lang: Lang;
  /** True when the person picked a language; detection then stops switching it. */
  langPinned: boolean;
  stage: DialogueStage;
  pendingCnr?: string;
  /** The case being confirmed was found on a photographed paper. */
  confirmFromPhoto?: boolean;
  /** The case being confirmed is the one a CNR they gave belongs to. */
  confirmFromCnr?: boolean;
  /** Cases they said "no, not mine" to in this conversation: never offered again. */
  rejected?: string[];
  candidates?: string[];
  /** Cases found in the court records by party name, read back for the person to pick. */
  nameHits?: NameHit[];
  partialCnr?: string;
  lastCnr?: string;
  failures: number;
  /** Not-found results in a row; after two, a volunteer is offered. */
  misses: number;
  phone?: string;
  /** Whose number Tareekh is waiting for at await_phone. */
  phoneFor?: "self" | "family";
  /** A number said for reminders, read back and waiting for a yes. */
  pendingPhone?: string;
  /** A case update the person told us, read back and waiting for a yes. */
  pendingDiary?: { happenedOn: string; stage?: StageCode; nextDate?: string; nextStage?: StageCode; note?: string };
  /** A case the court records don't have, as the person described it, read back and waiting for a yes before it is kept. */
  /** nextDate: read off a photographed paper by both reads, still ahead. */
  /** paper: read off a photographed paper, not told. */
  /**
   * The last paper they photographed, kept for a few hours so a later
   * question ("what should I do?", "when is the date on it?") is answered
   * from it, in chat and voice alike. at: when it was read.
   */
  paper?: { at: string; kind?: string; orderText?: string; cnr?: string; petitioner?: string; respondent?: string; court?: string; district?: string; nextDate?: string };
  /** What they said when they asked for a lawyer: it goes to the volunteer queue. */
  lawyerSaid?: string;
  pendingKeep?: { cnr?: string; petitioner?: string; respondent?: string; court?: string; district?: string; nextDate?: string; paper?: boolean; story?: string };
  /** A case being added as told (no eCourts lookup): what is known, and what was asked last. */
  adding?: { cnr?: string; petitioner?: string; respondent?: string; court?: string; nextDate?: string; story?: string; skipped?: ("parties" | "court" | "date" | "story")[] };
  addingAsk?: "parties" | "respondent" | "court" | "date" | "story";
  /** They asked to look in eCourts ("check on eCourts"): the court record, not their own copy. */
  askedCourt?: boolean;
  /** The last few messages, for the model to follow the conversation (core/dialogue/memory.ts). */
  history?: { who: "person" | "tareekh"; text: string }[];
  /** Last thing Tareekh said, for "say that again". */
  lastReply?: string;
  /** Last description of the case, handed to a volunteer if needed. */
  lastQuery?: string;
  turnCount: number;
  createdAt: string;
  updatedAt: string;
};

export type Intent =
  | "case_query"
  | "hearing_day"
  | "explain_order"
  | "provide_cnr"
  | "yes"
  | "no"
  | "choose"
  | "advice"
  | "remind"
  | "phone_number"
  | "ask_next_date"
  | "ask_last"
  | "ask_next_step"
  | "ask_meaning"
  | "ask_journey"
  | "legal_help"
  | "repeat"
  | "history"
  | "greet"
  | "help"
  | "change_language"
  | "start_over"
  | "stop_reminders"
  | "update_case"
  | "ask_rule"
  /** A fact from the open case's record: judge, lawyers, court number, case number, filing date, parties. */
  | "ask_fact"
  /** "Who are you", "who built you". */
  | "about"
  /** "How do I find my case / my CNR", "I don't have a case number". */
  | "find_case_help"
  /** "What is my case about?", "why is this case happening?" (slots.why). */
  | "case_about"
  /** "Search by name": find a case from party names (wired to a name search when one is set up). */
  | "find_by_name"
  | "other";

/** The facts a person can ask about the open case. */
export const CASE_FACTS = ["judge", "lawyer", "court", "case_number", "filed", "parties"] as const;
export type CaseFact = (typeof CASE_FACTS)[number];

export type Slots = {
  cnr?: string;
  partialCnr?: string;
  petitioner?: string;
  respondent?: string;
  court?: string;
  district?: string;
  caseType?: string;
  phone?: string;
  choiceIndex?: number;
  /** The reminder is for a family member ("mere bete ko bhi"). */
  forFamily?: boolean;
  /** "Why is this case happening?": the reason, not only what the case is. */
  why?: boolean;
  /** The language the person asked Tareekh to speak ("Tamil mein samjhao"). */
  language?: Lang;
  /** The general rule asked about ("tareekh pe tareekh kyon"). */
  rule?: import("@/core/rules/topics").RuleTopic;
  /** Which fact of the open case was asked for ("judge kaun hai"). */
  fact?: CaseFact;
};

export type Understanding = {
  intent: Intent;
  slots: Slots;
  lang?: Lang;
  /** 0..1, how sure the understanding step is about the intent. */
  confidence: number;
  by: "rules" | "llm" | "merged";
};
