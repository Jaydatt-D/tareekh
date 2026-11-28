// The conversation: one function that takes what the person said (or a
// photo, or a button tap) and returns what Tareekh says back. The web app,
// the WhatsApp bot and the phone line all go through here.
//
//   describe case -> read back ("Is that right?") -> yes -> look up -> explain
//   -> remind 2 days before. Advice requests are routed to free legal aid.

import { db, type Channel, type Session } from "@/server/data/db";
import { findStored, knownCases, lookupCase } from "@/server/data/ecourts";
import { summarize } from "@/server/conversation/explain";
import { detectLangFromText, formatDate, phrases, isLang, type Lang } from "@/lib/i18n/languages";
import { readNotice, understand, type Understanding } from "@/server/llm";
import {
  CNR_RE,
  completeCnr,
  findCnr,
  findPhone,
  isAdviceRequest,
  isGreeting,
  isNo,
  isRemindRequest,
  isYes,
  matchCases,
  resolveMatch,
} from "@/server/conversation/match";
import { scheduleReminder } from "@/server/reminders";
import { localNames, type CaseRecord } from "@/server/data/sample-cases";

export type TurnInput = {
  text?: string;
  image?: { data: Buffer; mediaType: string };
  action?: "yes" | "no" | "remind" | "legal_help" | "choose" | "reset";
  choice?: string;
  /** Language chip the user tapped, or the language the STT engine detected. */
  langHint?: Lang;
};

export type TurnKind =
  | "greet"
  | "confirm"
  | "choose"
  | "answer"
  | "retry"
  | "not_found"
  | "partial_cnr"
  | "blurry"
  | "photo_unavailable"
  | "no"
  | "advice"
  | "legal_help"
  | "ask_phone"
  | "reminder_set";

export type Answer = {
  cnr: string;
  title: string;
  court: string;
  caseType: string;
  nextDate?: string;
  nextDateLabel?: string;
  summary: string;
  summaryBy: "llm" | "template";
  sampleData: boolean;
  outdated: boolean;
  latestOrder?: { date: string; text: string };
  needsCheck: string;
};

export type TurnResult = {
  kind: TurnKind;
  lang: Lang;
  text: string;
  options?: { cnr: string; label: string }[];
  answer?: Answer;
  reminder?: { hearingDate: string; sendAt: string; status: string };
  /** Whether Tareekh is waiting for a spoken reply (used by the phone line). */
  expectsReply: boolean;
  understoodBy: "llm" | "rules";
};

export function newSession(id: string, channel: Channel, phone?: string, lang: Lang = "hi"): Session {
  return { id, channel, phone, lang, stage: "idle", failures: 0, updatedAt: new Date().toISOString() };
}

function caseLabel(c: CaseRecord, lang: Lang, distinguishBy: "district" | "names"): string {
  const n = localNames(c, lang);
  return distinguishBy === "district" ? n.district : `${n.petitioner} – ${n.respondent}`;
}

function confirmTurn(session: Session, record: CaseRecord, by: "llm" | "rules"): TurnResult {
  const lang = session.lang;
  const n = localNames(record, lang);
  session.stage = "confirm";
  session.pendingCnr = record.cnr;
  session.candidates = undefined;
  session.failures = 0;
  return {
    kind: "confirm",
    lang,
    text: phrases(lang).confirm(n.petitioner, n.respondent, n.court),
    expectsReply: true,
    understoodBy: by,
  };
}

function chooseTurn(session: Session, records: CaseRecord[], by: "llm" | "rules"): TurnResult {
  const lang = session.lang;
  const sameDistrict = new Set(records.map((r) => r.district)).size < records.length;
  const options = records.map((r) => ({ cnr: r.cnr, label: caseLabel(r, lang, sameDistrict ? "names" : "district") }));
  session.stage = "choose";
  session.candidates = records.map((r) => r.cnr);
  return {
    kind: "choose",
    lang,
    text: phrases(lang).choice(options.map((o) => o.label)),
    options,
    expectsReply: true,
    understoodBy: by,
  };
}

function simple(session: Session, kind: TurnKind, text: string, expectsReply: boolean, by: "llm" | "rules" = "rules"): TurnResult {
  return { kind, lang: session.lang, text, expectsReply, understoodBy: by };
}

async function answerTurn(session: Session, cnr: string, by: "llm" | "rules"): Promise<TurnResult> {
  const lang = session.lang;
  const p = phrases(lang);
  const found = await lookupCase(cnr);
  if (!found) {
    session.stage = "idle";
    return simple(session, "not_found", p.notFound, true, by);
  }
  const { record, outdated } = found;
  const summary = await summarize(record, lang, outdated);
  const n = localNames(record, lang);
  const spoken = outdated ? `${summary.text} ${p.outdated}` : summary.text;

  session.stage = "idle";
  session.pendingCnr = undefined;
  session.lastCnr = record.cnr;
  session.failures = 0;

  db.upsertCase({
    cnr: record.cnr,
    title: `${record.petitioner} vs ${record.respondent}`,
    court: record.court,
    nextDate: record.nextHearing?.date,
    lang,
    phone: session.phone,
    channel: session.channel,
    lastSummary: summary.text,
    source: record.source,
    updatedAt: new Date().toISOString(),
  });

  // On WhatsApp and phone calls we already know the number: remind automatically.
  let reminder: TurnResult["reminder"];
  if (session.phone && record.nextHearing) {
    const r = scheduleReminder({
      cnr: record.cnr,
      phone: session.phone,
      lang,
      court: n.court,
      hearingDate: record.nextHearing.date,
      channel: session.channel === "voice" ? "call" : "whatsapp",
    });
    if (r) reminder = { hearingDate: r.hearingDate, sendAt: r.sendAt, status: r.status };
  }

  return {
    kind: "answer",
    lang,
    text: spoken,
    answer: {
      cnr: record.cnr,
      title: `${n.petitioner} – ${n.respondent}`,
      court: n.court,
      caseType: record.caseType,
      nextDate: record.nextHearing?.date,
      nextDateLabel: record.nextHearing ? formatDate(record.nextHearing.date, lang) : undefined,
      summary: summary.text,
      summaryBy: summary.by,
      sampleData: record.source === "sample",
      outdated,
      latestOrder: record.latestOrder,
      needsCheck: p.needsCheck,
    },
    reminder,
    expectsReply: false,
    understoodBy: by,
  };
}

function remindTurn(session: Session, phoneOverride?: string): TurnResult {
  const lang = session.lang;
  const p = phrases(lang);
  const record = session.lastCnr ? findStored(session.lastCnr) : undefined;
  if (!record?.nextHearing) {
    session.stage = "idle";
    return simple(session, "greet", p.greet, true);
  }
  const phone = phoneOverride ?? session.phone;
  if (!phone) {
    session.stage = "await_phone";
    return simple(session, "ask_phone", p.askPhone, true);
  }
  if (!session.phone) session.phone = phone;
  const n = localNames(record, lang);
  const r = scheduleReminder({
    cnr: record.cnr,
    phone,
    lang,
    court: n.court,
    hearingDate: record.nextHearing.date,
    channel: session.channel === "voice" ? "call" : "whatsapp",
  });
  const existing = db.listCases().find((c) => c.cnr === record.cnr);
  db.upsertCase({
    cnr: record.cnr,
    title: `${record.petitioner} vs ${record.respondent}`,
    court: record.court,
    nextDate: record.nextHearing.date,
    lang,
    phone,
    channel: session.channel,
    lastSummary: existing?.lastSummary ?? "",
    source: record.source,
    updatedAt: new Date().toISOString(),
  });
  session.stage = "idle";
  return {
    kind: "reminder_set",
    lang,
    text: p.remindSet(formatDate(record.nextHearing.date, lang)),
    reminder: r ? { hearingDate: r.hearingDate, sendAt: r.sendAt, status: r.status } : undefined,
    expectsReply: false,
    understoodBy: "rules",
  };
}

/** Find a case from extracted fields (LLM) and/or the raw words (rules). */
async function resolveCase(session: Session, text: string, u: Understanding | null, by: "llm" | "rules"): Promise<TurnResult> {
  const p = phrases(session.lang);
  const cnrFromLlm = u?.cnr && CNR_RE.test(u.cnr.toUpperCase()) ? u.cnr.toUpperCase().match(CNR_RE)![0] : undefined;
  const parsed = cnrFromLlm ? { cnr: cnrFromLlm } : findCnr(text);

  if (parsed.cnr) {
    const found = await lookupCase(parsed.cnr);
    if (found) return confirmTurn(session, found.record, by);
    session.stage = "idle";
    return simple(session, "not_found", p.notFound, true, by);
  }

  const query = [text, u?.petitioner, u?.respondent, u?.district, u?.court].filter(Boolean).join(" ");
  const resolution = resolveMatch(matchCases(query, knownCases()));
  if (resolution.kind === "match") return confirmTurn(session, resolution.record, by);
  if (resolution.kind === "ambiguous") return chooseTurn(session, resolution.records, by);

  if (parsed.partial) {
    session.stage = "await_cnr_rest";
    session.partialCnr = parsed.partial;
    return simple(session, "partial_cnr", p.partialCnr, true, by);
  }
  session.stage = "idle";
  return simple(session, "not_found", p.notFound, true, by);
}

function isNoise(text: string | undefined): boolean {
  if (!text) return true;
  return text.replace(/[^\p{L}\p{N}\p{M}]/gu, "").length < 2;
}

export async function handleTurn(session: Session, input: TurnInput): Promise<TurnResult> {
  if (input.langHint && isLang(input.langHint)) session.lang = input.langHint;
  const p = () => phrases(session.lang);

  // Button taps (the web app) behave exactly like the spoken equivalents.
  switch (input.action) {
    case "reset":
      session.stage = "idle";
      session.pendingCnr = undefined;
      session.candidates = undefined;
      session.failures = 0;
      return simple(session, "greet", p().greet, true);
    case "yes":
      if (session.stage === "advice") return simple(session, "legal_help", p().legalHelp, false);
      if (session.pendingCnr) return answerTurn(session, session.pendingCnr, "rules");
      return simple(session, "greet", p().greet, true);
    case "no":
      session.stage = "idle";
      session.pendingCnr = undefined;
      return simple(session, "no", p().no, true);
    case "remind":
      return remindTurn(session);
    case "legal_help":
      session.stage = "idle";
      return simple(session, "legal_help", p().legalHelp, false);
    case "choose": {
      const record = input.choice ? findStored(input.choice) : undefined;
      if (record) return confirmTurn(session, record, "rules");
      break;
    }
  }

  // A photo of a court notice.
  if (input.image) {
    const u = await readNotice(input.image.data.toString("base64"), input.image.mediaType);
    if (!u) {
      return simple(session, "photo_unavailable", p().photoKeyNotSet, true);
    }
    if (!u.legible) return simple(session, "blurry", p().blurry, true, "llm");
    if (isLang(u.language) && !input.langHint) session.lang = u.language;
    return resolveCase(session, "", u, "llm");
  }

  const text = (input.text ?? "").trim();
  if (isNoise(text)) {
    session.failures += 1;
    return simple(session, "retry", session.failures >= 2 ? p().retryPhoto : p().retry, true);
  }

  // Reply in the language the person spoke.
  const detected = detectLangFromText(text, session.lang);
  if (!input.langHint && detected) session.lang = detected;

  if (session.stage === "idle" && isGreeting(text)) {
    session.failures = 0;
    return simple(session, "greet", p().greet, true);
  }

  const u = await understand(text, session.stage);
  const by: "llm" | "rules" = u ? "llm" : "rules";
  if (u && isLang(u.language) && !input.langHint) {
    // Trust the script for Indic text; trust the LLM for Latin-script Hinglish vs English.
    if (!/[ऀ-෿]/.test(text) || u.language !== "en") session.lang = u.language;
  }
  const intent = u?.intent;

  // Stage-specific replies first.
  if (session.stage === "await_phone") {
    const phone = (u?.phone && findPhone(u.phone)) || findPhone(text);
    if (phone) return remindTurn(session, phone);
    if (!(intent === "case_query" || isAdviceRequest(text))) {
      session.failures += 1;
      return simple(session, "ask_phone", p().badPhone, true, by);
    }
  }

  if (session.stage === "await_cnr_rest" && session.partialCnr) {
    const parsed = completeCnr(session.partialCnr, text);
    if (parsed.cnr) {
      session.partialCnr = undefined;
      const found = await lookupCase(parsed.cnr);
      if (found) return confirmTurn(session, found.record, by);
      session.stage = "idle";
      return simple(session, "not_found", p().notFound, true, by);
    }
  }

  if (session.stage === "confirm" && session.pendingCnr) {
    if (intent === "yes" || (!intent && isYes(text))) return answerTurn(session, session.pendingCnr, by);
    if (intent === "no" || (!intent && isNo(text))) {
      // "No, it's Purnia" carries the correction with it.
      const correction = await resolveCase(session, text, u, by);
      if (correction.kind === "confirm" && session.pendingCnr) return correction;
      session.stage = "idle";
      session.pendingCnr = undefined;
      return simple(session, "no", p().no, true, by);
    }
  }

  if (session.stage === "choose" && session.candidates?.length) {
    const candidates = session.candidates.map(findStored).filter((c): c is CaseRecord => Boolean(c));
    // "1" / "2" (WhatsApp shows the options numbered), or "pehla" / "doosra".
    const ordinal = /^\s*(1|ek|pehla|पहला|first|one)\s*$/i.test(text) ? 0 : /^\s*(2|do|doosra|दूसरा|second|two)\s*$/i.test(text) ? 1 : -1;
    if (ordinal >= 0 && candidates[ordinal]) return confirmTurn(session, candidates[ordinal], by);
    const query = [text, u?.district, u?.petitioner, u?.respondent].filter(Boolean).join(" ");
    const res = resolveMatch(matchCases(query, candidates));
    if (res.kind === "match") return confirmTurn(session, res.record, by);
  }

  if (session.stage === "advice") {
    if (intent === "yes" || (!intent && isYes(text))) {
      session.stage = "idle";
      return simple(session, "legal_help", p().legalHelp, false, by);
    }
    if (intent === "no" || (!intent && isNo(text))) {
      session.stage = "idle";
      return simple(session, "no", p().no, true, by);
    }
  }

  // Anything that asks for advice goes to free legal aid, never an opinion.
  if (intent === "advice" || isAdviceRequest(text)) {
    session.stage = "advice";
    return simple(session, "advice", p().advice, true, by);
  }

  if ((intent === "remind" || isRemindRequest(text)) && session.lastCnr) {
    return remindTurn(session);
  }

  return resolveCase(session, text, u, by);
}

/** Load the session, run one turn, save the session. */
export async function converse(
  sessionId: string,
  channel: Channel,
  input: TurnInput,
  phone?: string,
): Promise<TurnResult> {
  const session = db.getSession(sessionId, () => newSession(sessionId, channel, phone, input.langHint ?? "hi"));
  if (phone && !session.phone) session.phone = phone;
  const result = await handleTurn(session, input);
  db.saveSession(session);
  return result;
}
