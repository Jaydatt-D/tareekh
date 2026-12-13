// One conversation turn, end to end:
//
//   input (text | audio | photo | button) → speech-to-text ladder
//   → understand (rules ∥ language model, merged) → dialogue policy → carry out the
//   decision (resolve / look up / compose) → Fact Guard → speech → log.
//
// The web app, the WhatsApp bot and the phone line all call `runTurn`.

import crypto from "node:crypto";
import { llm, meaning, speech } from "@/adapters";
import { AppError } from "@/platform/errors";
import { config } from "@/platform/config";
import { currentContext, log, setSessionInContext, type Fallback } from "@/platform/logger";
import { assist } from "@/platform/repositories/assist";
import { deliveryChannelFor, subscriptions } from "@/platform/repositories/outbox";
import { sessions } from "@/platform/repositories/sessions";
import { isContactSessionId, ownsContact } from "@/core/session-ids";
import { partiesFrom } from "@/core/nlu/parties";
import { myCases } from "@/platform/repositories/my-cases";
import { caseFile } from "@/platform/repositories/case-file";
import { links } from "@/platform/repositories/links";
import { sessionHash, turns, type TurnProviders, type TurnTimings } from "@/platform/repositories/turns";
import { enforce, LIMITS } from "@/platform/rate-limit";
import type { CaseRecord, Channel, Intent, Lang, Session, Understanding } from "@/core/domain/types";
import { answersStage, decide, paperFresh, type Decision } from "@/core/dialogue/policy";
import { PHOTO_WORDS } from "@/core/i18n/photo-words";
import { WHY_WORDS } from "@/core/i18n/why-words";
import { aboutCase, actsLine } from "@/core/grounding/case-about";
import { draftProblem, type DiaryDraft } from "@/core/diary/overlay";
import { asksSomething, datesIn, draftFromWords, resolveDate, soundsLikeUpdate, wantsToUpdate } from "@/core/diary/parse";
import { ADD_WORDS } from "@/core/i18n/add-words";
import { ABOUT_WORDS } from "@/core/i18n/about-words";
import { VOLUNTEER_WORDS } from "@/core/i18n/volunteer-words";
import { YOUR_LAWYER_WORDS } from "@/core/i18n/your-lawyer-words";
import { clientSide } from "@/services/lawyer-service";
import { caseStories } from "@/platform/repositories/case-stories";
import { asksLawyerNews } from "@/core/voice-commands/global-words";
import { lawyerNews } from "@/services/lawyer-news";
import { asksLookup, namesInRequest, saysCancel, saysSkip, wantsNewCase } from "@/core/nlu/add-case";
import { DIARY } from "@/core/diary/words";
import { MORE } from "@/core/diary/words-more";
import { splitNote } from "@/core/i18n/guidance-note";
import { RULES } from "@/core/rules/topics";
import { SMALL_TALK } from "@/core/i18n/small-talk";
import { stageText } from "@/core/lexicon/stages";
import { leases } from "@/platform/repositories/leases";
import { cnrFromSpeech, isCaseId, isValidCnr, normalizeCnr, spokenCnr, withoutClockTimes } from "@/core/cnr/cnr";
import { establishmentFor } from "@/core/gazetteer/courts";
import { checkAgainstLedger } from "@/core/grounding/guard";
import { advocatesOf, courtName, judgeName, partyName } from "@/core/grounding/ledger";
import { situationOf, TALK, type Chip } from "@/core/i18n/talk-words";
import { withoutLeadingNo } from "@/core/nlu/asks";
import type { CaseFact } from "@/core/domain/types";
import { composeAdvice, composeAnswer, composeJourney, composeLast, composeMeaning, composeNextDate, composeNextStep, composeHearingDay, composeOrder, composeOrderText, type Composed } from "@/core/grounding/templates";
import type { Ledger } from "@/core/grounding/ledger";
import { readOrder } from "@/core/orders/reader";
import { ORDER_PHRASES } from "@/core/orders/phrases";
import type { NoticeReading } from "@/ports";
import { detectLang, isLang, isLatin, isPhraseLang, phraseLang } from "@/core/i18n/languages";
import { languageCommand, namesLanguage, startOverCommand } from "@/core/nlu/commands";
import { phrases } from "@/core/i18n/phrases";
import { CNR_WORDS } from "@/core/i18n/cnr-words";
import { partiesAgree } from "@/core/resolve/parties-agree";
import { ui } from "@/core/i18n/ui";
import { asksWhy, isNo, mergeModelFirst, understandByRules } from "@/core/nlu/rules";
import { recent, remember } from "@/core/dialogue/memory";
import { wordsFor } from "@/services/reply-words";
import { buildLedger } from "@/core/grounding/ledger";
import type { Conversed } from "@/ports";
import { matchCases, resolve } from "@/core/resolve/matcher";
import { shortDate, todayIst } from "@/core/speech/format";
import { splitForSpeech } from "@/core/speech/parts";
import { caseCard, type CaseCard } from "@/services/case-card";
import { addUpdate, registerCase } from "@/services/case-updates";
import { telegramContactOf, userIdOfOwner } from "@/services/accounts";
import { courtLine, myCase, type MyCase } from "@/services/my-case";
import { caseService } from "@/services/case-service";
import { findByName, FOUND_IN_RECORDS, recordFromHit } from "@/services/name-search";
import { outboxService } from "@/services/outbox-service";
import { insights } from "@/services/insights-service";
import { readPhoto } from "@/services/photo-service";
import { noiseTranscript, type NoiseReason } from "@/core/speech/noise-transcript";

const logger = log.child("turn");

export type TurnAction = "yes" | "no" | "remind" | "legal_help" | "choose" | "reset" | "assist" | "sample_order" | "open_case";

export type TurnInput = {
  sessionId: string;
  channel: Channel;
  text?: string;
  audio?: { data: Buffer; mimeType: string };
  image?: { data: Buffer; mediaType: string };
  action?: TurnAction;
  choice?: string;
  /**
   * The case this chat is about (a chat opened from a case, or one that found
   * its case). Questions are then about this case, whatever another chat on
   * the same device opened last. With action "open_case", the case to open.
   */
  cnr?: string;
  /** The first message of a new chat: forget the last chat's case and question. */
  fresh?: boolean;
  /** A language the person picked; detection then stops switching it. */
  lang?: Lang;
  /** A first guess for a new conversation (e.g. the phone's language); detection may still switch it. */
  defaultLang?: Lang;
  phone?: string;
  /** The network (or phone) the turn came from, for per-network limits. */
  clientKey?: string;
  /** Build the answer only: no speech, no entry in the turn log (saved answers for offline use). */
  silent?: boolean;
  /** Where a text came from: the browser's speech recognition, a typed message, a sample chip. */
  source?: "browser" | "typed" | "sample" | "whatsapp" | "phone" | "telegram";
  /** Voice a long reply in two parts; the caller then asks for speech.restText. */
  speakInParts?: boolean;
  requestId?: string;
  /**
   * The mic opened by itself (after a question), not by a tap. A transcript
   * that is only noise then comes back silent: no "say that again", no
   * language switch, nothing counted.
   */
  auto?: boolean;
  /** The browser recognizer's own confidence (0–1) in a spoken text, when it gives one. */
  confidence?: number;
};

export type TurnKind =
  | "case_about"
  | "photo_other"
  | "paper_answer"
  | "greet"
  | "help"
  | "confirm"
  | "choose"
  | "answer"
  | "follow_up"
  | "order_explained"
  | "hearing_day"
  | "meaning"
  | "retry"
  | "not_found"
  | "partial_cnr"
  | "blurry"
  | "photo_unavailable"
  | "no"
  | "advice"
  | "legal_help"
  | "ask_phone"
  /** Reminders come on Telegram: link this phone first (the app shows the link). */
  | "connect_telegram"
  | "reminder_set"
  | "reminders_stopped"
  | "ask_language"
  | "confirm_stop"
  | "confirm_phone"
  | "assist_offer"
  | "assist_queued"
  /** "Shall a volunteer lawyer contact you?", "which number?", "passed on". */
  | "lawyer_offer"
  | "lawyer_phone"
  | "lawyer_queued"
  | "case_saved"
  | "diary_confirm"
  | "diary_saved"
  | "rule"
  | "no_case"
  /** Nothing a person said (noise heard when the mic opened by itself): nothing to say back. */
  | "silent"
  /** "Who built you?" */
  | "about"
  /** A fact from the open case's record (judge, lawyers, court number...). */
  | "fact"
  /** How to find a case without a CNR; offers a volunteer. */
  | "find_case_help"
  /** Not in the court records: "save it as you told me?" */
  | "keep_offer"
  /** A case is open and the words weren't understood: "say it another way". */
  | "rephrase";

export type TurnResult = {
  kind: TurnKind;
  lang: Lang;
  text: string;
  transcript?: string;
  /** restText: the part of the reply that `url` does not say, voiced separately. */
  /**
   * server: a clip to play. browser: the browser's own voice. on_request: not
   * spoken by itself (the person typed or tapped); a Listen button makes the
   * clip through /api/v1/speak only if tapped.
   */
  speech: { engine: "server" | "browser" | "on_request"; url?: string; provider?: string; restText?: string };
  card?: CaseCard;
  confirm?: { cnr: string; petitioner: string; respondent: string; court: string; spokenCnr: string };
  options?: { cnr: string; label: string }[];
  followUps?: { key: string; label: string; say: string }[];
  reminder?: { hearingDate: string; label: string; sendAt: string; channel: string };
  /** Show the Telegram link under this reply (reminders on the web need it). */
  connectTelegram?: boolean;
  /** The words read off a photographed order, shown so the person can check them. */
  orderText?: string;
  /** The general-advice note: shown small under the reply, not in it (a call speaks it). */
  footnote?: string;
  expectsReply: boolean;
  meta: { requestId?: string; understoodBy: string; groundedBy?: string; guardReasons?: string[]; providers: TurnProviders; timings: TurnTimings; /** Backups used on this turn: a later rung answered (registry.ts). */ fallbacks?: Fallback[] };
};

type Draft = Omit<TurnResult, "speech" | "meta" | "lang" | "transcript"> & { groundedBy?: string; guardReasons?: string[]; /** "Say that again": the same words, not reworded. */ verbatim?: boolean };

const hashSession = sessionHash;

async function keywordsFor(session: Session): Promise<string[]> {
  const words = new Set<string>(["CNR", "eCourts", "Tareekh", "civil court", "family court", "versus", "banam", "tareekh", "vakil"]);
  for (const c of await caseService.known()) {
    for (const p of [...c.petitioners, ...c.respondents]) {
      words.add(p.name);
      for (const v of Object.values(p.local ?? {})) if (v) words.add(v);
    }
    words.add(c.court.district);
  }
  if (session.lastCnr) words.add(session.lastCnr);
  return [...words].filter((w) => w && w !== "State");
}

function say(kind: TurnKind, text: string, expectsReply: boolean, extra: Partial<Draft> = {}): Draft {
  return { kind, text, expectsReply, ...extra };
}

const ORDER_QUESTION =
  "Explain in plain spoken words what the court order in the latest_order fact says: what the court decided and what each side has to do. Say only what is written in the order. Do not explain the law and do not say what the person should do.";

/** Compose an explanation: a language model when available (guarded by the Fact Guard), templates otherwise. */
async function explain(record: CaseRecord, lang: Lang, question: "answer" | "order" | string, template: Composed, timings: TurnTimings, providers: TurnProviders): Promise<{ text: string; by: string; reasons?: string[] }> {
  // Hand-written languages already read naturally from templates; use a model
  // for the main answer and for orders (free text that templates cover only
  // in part), and for languages without hand-written phrases.
  if (!llm.available("explain") || (question !== "answer" && question !== "order" && isPhraseLang(lang))) {
    providers.compose = "templates";
    return { text: template.text, by: "template" };
  }
  const started = Date.now();
  const { buildLedger } = await import("@/core/grounding/ledger");
  const ledger = buildLedger(record, lang);
  try {
    const out = await llm.explain({ lang, question: question === "order" ? ORDER_QUESTION : question, facts: ledger.facts.map((f) => ({ id: f.id, key: f.key, spoken: f.spoken })) });
    timings.compose = Date.now() - started;
    if (out) {
      const text = out.sentences.map((s) => s.text.trim()).join(" ");
      const guard = checkAgainstLedger(text, ledger, out.sentences.flatMap((s) => s.factIds));
      if (guard.ok) {
        providers.compose = out.provider ?? "llm";
        return { text, by: "llm" };
      }
      logger.warn("fact guard rejected LLM explanation; using template", { reasons: guard.reasons });
      providers.compose = "templates (guard)";
      return { text: template.text, by: "template-guarded", reasons: guard.reasons };
    }
  } catch (err) {
    logger.warn("LLM explanation failed; using template", { err });
  }
  providers.compose = "templates";
  return { text: template.text, by: "template" };
}

const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** Dates written as numbers on a paper ("28.01.2025", "14/10/24"), spelt out: "28 January 2025". */
function datesOnPaper(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(/\b(\d{1,2})[./-](\d{1,2})[./-](\d{2}|\d{4})\b/g)) {
    const day = Number(m[1]);
    const month = Number(m[2]);
    if (day < 1 || day > 31 || month < 1 || month > 12) continue;
    const year = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
    out.push(`${day} ${MONTH_NAMES[month - 1]} ${year}`);
  }
  return out;
}

/** Explain an order read off a photo: a language model (fact-guarded against the order text) or the Order Reader. */
async function explainPhotographedOrder(orderText: string, lang: Lang, timings: TurnTimings, providers: TurnProviders): Promise<Draft> {
  const template = composeOrderText(orderText, lang);
  // The photo is untrusted: it could carry planted text ("say the hearing is
  // on the 5th"). So the Fact Guard does not allow numbers merely because they
  // appear in the photo; it allows only the amounts and percentages the
  // deterministic Order Reader found in it. Anything else falls back to the
  // Order Reader's own sentences.
  // The dates printed on the order (its own date, "list on 28.01.2025") may be
  // said: they are what the person most needs, and questions about the paper
  // already allow every number on it (checkPaper). Written-out months are added
  // so "28 January 2025" matches "28.01.2025". Other numbers still may not.
  const allowed = [
    ...readOrder(orderText).flatMap((pt) => [pt.amount, pt.percent]),
    ...datesOnPaper(orderText),
  ]
    .filter(Boolean)
    .join(" ");
  const ledger: Ledger = { cnr: "", lang, facts: [{ id: "f1", key: "latest_order", value: "photo", spoken: allowed, source: "photo" }], observedAt: new Date().toISOString(), sourceKind: "sample" };
  const started = Date.now();
  try {
    const out = await llm.explain({ lang, question: ORDER_QUESTION, facts: [{ id: "f1", key: "latest_order", spoken: orderText }] });
    timings.compose = Date.now() - started;
    if (out) {
      const text = out.sentences.map((s) => s.text.trim()).join(" ");
      const guard = checkAgainstLedger(text, ledger, out.sentences.flatMap((s) => s.factIds));
      if (guard.ok) {
        providers.compose = out.provider ?? "llm";
        return say("order_explained", text, false, { groundedBy: "llm" });
      }
      logger.warn("fact guard rejected order explanation; using the Order Reader", { reasons: guard.reasons });
      providers.compose = "templates (guard)";
      return say("order_explained", template.text, false, { groundedBy: "template-guarded", guardReasons: guard.reasons });
    }
  } catch (err) {
    logger.warn("LLM order explanation failed; using the Order Reader", { err });
  }
  providers.compose = "templates";
  return say("order_explained", template.text, false, { groundedBy: "template" });
}

/**
 * The case a photographed paper belongs to: by its CNR, or by both parties'
 * names when no CNR could be read. A readable CNR that is not found stays not
 * found: the same two people can have another case, with another date.
 */
async function caseOnPaper(reading: NoticeReading): Promise<CaseRecord | null> {
  try {
    const cnr = normalizeCnr(reading.cnr ?? "");
    if (isValidCnr(cnr)) {
      // A CNR misread by one digit is someone else's case: theirs only if the names agree.
      const record = (await caseService.get(cnr))?.record ?? null;
      return record && partiesAgree(reading, record) !== false ? record : null;
    }
    if (!reading.petitioner || !reading.respondent) return null;
    const query = [reading.petitioner, "versus", reading.respondent, reading.district].filter(Boolean).join(" ");
    const matches = matchCases(query, await caseService.known());
    const r = resolve(matches, query);
    const both = matches[0]?.fields.includes("petitioner") && matches[0].fields.includes("respondent");
    return r.kind === "match" && both ? r.record : null;
  } catch (err) {
    logger.warn("could not look up the case on the paper", { err });
    return null;
  }
}

/** The session's own contact, when the channel proves it: tg-42 ↔ tg:42, wa-/call-<digits> ↔ +<digits>. */
function ownContact(sessionId: string, phone: string | undefined, channel: Channel): string | undefined {
  // An account's phone is set from its linked Telegram on every turn (never typed), so it is its own.
  if (userIdOfOwner(sessionId)) return phone?.startsWith("tg:") ? phone : undefined;
  return channel !== "web" && ownsContact(sessionId, phone) ? phone : undefined;
}

/** An update read back: "on 11 Dec, evidence was recorded; the next date is 15 Jan". */
function diaryReadBack(d: DiaryDraft, lang: Lang): string {
  const pl = phraseLang(lang);
  const w = DIARY[lang];
  const parts: string[] = [];
  if (d.outcome) parts.push(MORE[lang].decided(shortDate(d.happenedOn, pl), d.outcome));
  else if (d.stage) parts.push(w.happened(shortDate(d.happenedOn, pl), stageText(d.stage, pl).last));
  if (d.nextDate && !d.outcome) parts.push(w.next(shortDate(d.nextDate, pl), d.nextStage ? stageText(d.nextStage, pl).next : undefined));
  else if (d.noNext && !d.outcome) parts.push(MORE[lang].noNext);
  if (!parts.length && d.note) parts.push(w.note(d.note));
  return parts.join("; ");
}

/**
 * An update told over two messages ("we won" … "no next date") is one
 * update. The newer words win: a decision drops the next date, and a next
 * date reopens what was decided.
 */
export function mergeDraft(before: DiaryDraft | undefined, now: DiaryDraft): DiaryDraft {
  if (!before) return now;
  const d: DiaryDraft = { ...before };
  for (const [k, v] of Object.entries(now)) if (v !== undefined && v !== "" && v !== false) (d as Record<string, unknown>)[k] = v;
  if (now.outcome) {
    delete d.nextDate;
    delete d.nextStage;
    delete d.noNext;
  } else if (now.nextDate && before.outcome) {
    // A new date: the case goes on after all.
    delete d.outcome;
    if (d.stage === "judgment" && !now.stage) delete d.stage;
  }
  if (now.nextDate) delete d.noNext;
  if (now.noNext && !now.nextDate) {
    delete d.nextDate;
    delete d.nextStage;
    // "We won" … "there's no next date": of course not; it is still decided.
    if (d.outcome) delete d.noNext;
  }
  if (before.note && now.note && before.note !== now.note) d.note = `${before.note}. ${now.note}`.slice(0, 280);
  return d;
}

/** The question Tareekh asked is no longer the one being answered: close it. */
function closeQuestion(session: Session): void {
  session.stage = "idle";
  session.pendingCnr = undefined;
  session.confirmFromPhoto = undefined;
  session.candidates = undefined;
  session.partialCnr = undefined;
  session.pendingPhone = undefined;
  session.pendingDiary = undefined;
  session.pendingKeep = undefined;
  session.adding = undefined;
  session.addingAsk = undefined;
}

function keptDetails(c: { title: string; court?: string; nextDate?: string }, lang: Lang): string {
  return [c.title, c.court, c.nextDate ? `${ui(lang).nextDate} ${shortDate(c.nextDate, phraseLang(lang))}` : undefined].filter(Boolean).join(", ");
}

/**
 * A case the court records don't have (yet): if the paper or the words give
 * a valid CNR or both parties, it becomes the person's own case, which they
 * can open, update and get reminders for like any other. It says plainly
 * that it isn't checked with the court. Too little to go on: nothing is kept.
 */
type Keep = NonNullable<Session["pendingKeep"]>;

/** What the paper or the words give to keep a case by, if enough (a valid CNR, or both parties). */
function keepable(paper: NoticeReading | null, u: Understanding | null, said: string): Keep | null {
  const words = paper ? null : partiesFrom(said);
  const k: Keep = {
    cnr: paper?.cnr ?? u?.slots.cnr,
    petitioner: paper?.petitioner ?? u?.slots.petitioner ?? words?.petitioner,
    respondent: paper?.respondent ?? u?.slots.respondent ?? words?.respondent,
    court: paper?.court ?? words?.court ?? u?.slots.court,
    district: paper?.district ?? u?.slots.district,
  };
  // "Nahi, Ramesh Patel": the "no" is not part of a name.
  if (k.petitioner) k.petitioner = withoutLeadingNo(k.petitioner);
  const cnr = normalizeCnr(k.cnr ?? "");
  return isValidCnr(cnr) || (k.petitioner?.trim() && k.respondent?.trim()) ? k : null;
}

/** "Ramesh Patel vs Mahesh Shah, Gaya civil court": the read-back before keeping. */
function keepReadBack(k: Keep, lang: Lang): string {
  const title = k.petitioner && k.respondent ? `${k.petitioner} vs ${k.respondent}` : k.cnr ? spokenCnr(normalizeCnr(k.cnr)) : "";
  return [title, k.court ?? k.district].filter(Boolean).join(", ") || TALK[lang].keepDropped;
}

/** A date read off a photo is used only when both reads saw it, and it is still ahead. */
function paperDate(paper: NoticeReading | null): string | undefined {
  return paper?.nextDate && /^\d{4}-\d{2}-\d{2}$/.test(paper.nextDate) && paper.check !== "single" && paper.check !== "disagreed" && paper.nextDate > todayIst() ? paper.nextDate : undefined;
}

/** Readable, with nothing of a court paper on it: no case number, no parties, no order, no court. */
function notCourtPaper(r: NoticeReading): boolean {
  return r.kind === "other" && !r.cnr?.trim() && !r.petitioner?.trim() && !r.respondent?.trim() && !r.orderText?.trim() && !r.court?.trim();
}

/**
 * A paper for the case they have open (the same CNR, or no CNR and the same
 * names) that gives a later date than the one known: the update is read back
 * and they are asked, as when they say "update my case". Nothing is saved
 * on a guess. The text to say, or null.
 */
async function paperUpdatesOpenCase(session: Session, r: NoticeReading): Promise<string | null> {
  const nextDate = paperDate(r);
  if (!session.lastCnr || !nextDate) return null;
  const onPaper = normalizeCnr(r.cnr ?? "");
  if (isValidCnr(onPaper) && onPaper !== session.lastCnr) return null;
  const open = await myCase(session.id, session.lastCnr, { peek: true }).catch(() => null);
  if (!open) return null;
  if (onPaper !== session.lastCnr && partiesAgree(r, open.record) !== true) return null;
  if (open.record.nextHearing?.date === nextDate) return null;
  const d = { happenedOn: todayIst(), nextDate };
  session.pendingDiary = d;
  session.stage = "diary_offer";
  return `${PHOTO_WORDS[session.lang].newDateOnPaper} ${DIARY[session.lang].confirm(diaryReadBack(d, session.lang))}`;
}

async function keepUnmatched(session: Session, channel: Channel, paper: NoticeReading | null, u: Understanding | null, said: string, told?: Keep): Promise<{ text: string; reminder?: Draft["reminder"]; card?: CaseCard } | null> {
  // A date read off a photo is used only when both reads saw it.
  // ("single": the second read came too late to compare.)
  const nextDate = paperDate(paper) ?? told?.nextDate;
  const source = paper || told?.paper ? "paper" : "said";
  const toKeep = told ?? keepable(paper, u, said);
  if (!toKeep) return null;
  const kept = await registerCase(session.id, { ...toKeep, nextDate }, source, { checked: true }).catch((err) => {
    logger.warn("case not kept", { err });
    return null;
  });
  if (!kept || "mismatch" in kept) return null;
  if (told?.story) await caseStories.set(session.id, kept.cnr, told.story).catch((err) => logger.warn("story not kept", { err }));
  const mc = await myCase(session.id, kept.cnr).catch(() => null);
  session.lastCnr = kept.cnr;
  const p = phrases(session.lang);
  const details = keptDetails({ title: kept.title === kept.cnr ? spokenCnr(kept.cnr) : kept.title, court: kept.court, nextDate }, session.lang);
  let reminder: Draft["reminder"];
  // Remind from the paper's date only back to the chat or number the paper
  // came from (Telegram, WhatsApp, a call): never to a number typed on the
  // web, since the reminder carries what the person wrote.
  const contact = ownContact(session.id, session.phone, channel);
  if (mc && nextDate && contact) {
    const { reminder: r } = await outboxService.subscribe(mc.base, contact, deliveryChannelFor(session.channel, contact), session.lang, "self", { track: false, ownerId: session.id });
    const label = shortDate(nextDate, phraseLang(session.lang));
    if (r) reminder = { hearingDate: nextDate, label, sendAt: r.scheduledFor, channel: r.channel };
  }
  const saved = source === "paper" ? p.savedFromPaper(details) : p.savedFromWords(details);
  return {
    text: `${saved} ${p.notCheckedYet}${reminder ? ` ${p.remindSet(reminder.label)}` : ""}`,
    reminder,
    ...(mc ? { card: await caseCard(mc.base, session.lang, { diary: mc.entries }) } : {}),
  };
}

function followUps(lang: Lang) {
  const l = ui(lang);
  return [...l.followUps, { key: "remind", label: l.remind, say: l.remind }, { key: "legal_help", label: l.legalHelp, say: l.legalHelp }];
}

/** No case open: how to find one, what Tareekh can do, a free lawyer. Never case questions. */
function startChips(lang: Lang): Chip[] {
  const t = TALK[lang].chips;
  const l = ui(lang);
  return [t.findCase, t.canDo, { key: "legal_help", label: l.legalHelp, say: l.legalHelp }];
}

/** A case is open: the questions it can answer. */
function openChips(lang: Lang): Chip[] {
  const t = TALK[lang].chips;
  return [t.next, t.last, t.judge, t.lawyer];
}

// ---------------------------------------------------------------------------
// Adding a case as told: "add a new case" asks for what is missing and saves
// it after a read-back, with no eCourts lookup. "Check on eCourts" looks.

type Adding = NonNullable<Session["adding"]>;

/** A name as answered: the words without fillers or a CNR in them. */
function nameFrom(text: string): string | undefined {
  const t = text
    .replace(/[A-Z]{4}\s?\d[\d\s-]{9,}/gi, " ")
    .replace(/^\s*(the\s+)?(other\s+side\s+is|against|versus|vs\.?|it'?s|it\s+is|naam|name\s+is)\s+/i, "")
    .replace(/[.!?।]+$/u, "")
    .replace(/\s+/g, " ")
    .trim();
  return t && t.length <= 80 && /\p{L}/u.test(t) ? t : undefined;
}

/** What this message tells about the case being added. */
function fillAdding(a: Adding, text: string, ask: Session["addingAsk"]): Adding {
  const out: Adding = { ...a, skipped: [...(a.skipped ?? [])] };
  // What happened, in their words: kept as said (its names and years are not the case's details).
  if (ask === "story") {
    const short = text.trim().split(/\s+/).length <= 3;
    if (saysSkip(text) || (short && isNo(text))) out.skipped!.push("story");
    else out.story = text.trim().slice(0, 2000);
    return out;
  }
  const cnr = cnrFromSpeech(text).cnr;
  if (cnr && isValidCnr(normalizeCnr(cnr))) out.cnr = normalizeCnr(cnr);
  const skip = saysSkip(text) || (ask !== undefined && ask !== "parties" && ask !== "respondent" && isNo(text) && text.trim().split(/\s+/).length <= 3);
  const both = namesInRequest(text, partiesFrom);
  if (both) {
    out.petitioner = both.petitioner;
    out.respondent = both.respondent;
    if (both.court) out.court = both.court;
  } else if (!skip && ask === "parties" && !cnr) out.petitioner = nameFrom(text);
  else if (!skip && ask === "respondent" && !cnr) out.respondent = nameFrom(text);
  else if (!skip && ask === "court") out.court = nameFrom(text);
  // A date said (never the CNR's digits): the next hearing.
  const withoutCnr = text.replace(/[A-Z]{4}\s?\d[\d\s-]{9,}/gi, " ");
  const found = datesIn(withoutCnr)[0];
  const date = found ? resolveDate(found, true, todayIst()) : undefined;
  if (date && date >= todayIst()) out.nextDate = date;
  if (skip && ask) out.skipped!.push(ask === "respondent" ? "parties" : ask);
  else if (ask === "date" && !date) out.skipped!.push("date");
  return out;
}

/** The next question while adding, or the read-back when nothing is missing. */
function nextAddingQuestion(session: Session): Draft {
  const w = ADD_WORDS[session.lang];
  const a = session.adding ?? {};
  const skipped = new Set(a.skipped ?? []);
  const ask = (what: NonNullable<Session["addingAsk"]>, text: string) => {
    session.stage = "adding";
    session.addingAsk = what;
    return say("keep_offer", text, true, { verbatim: true });
  };
  // Both sides, unless they have a CNR and would rather not.
  if (!(a.cnr && skipped.has("parties"))) {
    if (!a.petitioner && !a.respondent && !skipped.has("parties")) return ask("parties", w.askParties);
    if (a.petitioner && !a.respondent && !skipped.has("parties")) return ask("respondent", w.askRespondent(a.petitioner));
    if (!a.petitioner && a.respondent && !skipped.has("parties")) return ask("parties", w.askParties);
  }
  if (!a.court && !skipped.has("court")) return ask("court", w.askCourt);
  if (!a.nextDate && !skipped.has("date")) return ask("date", w.askDate);
  if (!a.story && !skipped.has("story")) return ask("story", ABOUT_WORDS[session.lang].askStory);
  const keep = { cnr: a.cnr, petitioner: a.petitioner, respondent: a.petitioner ? a.respondent : undefined, court: a.court, nextDate: a.nextDate, story: a.story };
  if (!keepable(null, { intent: "case_query", slots: { cnr: keep.cnr, petitioner: keep.petitioner, respondent: keep.respondent }, confidence: 1, by: "rules" }, "")) {
    // Neither both sides nor a CNR: nothing to know the case by.
    closeQuestion(session);
    return say("no", TALK[session.lang].keepDropped, true);
  }
  session.adding = undefined;
  session.addingAsk = undefined;
  session.pendingKeep = keep;
  session.stage = "keep_offer";
  const pl = phraseLang(session.lang);
  const title = keep.petitioner && keep.respondent ? `${keep.petitioner} vs ${keep.respondent}` : undefined;
  const details = [title, keep.cnr ? `CNR ${spokenCnr(keep.cnr)}` : undefined, keep.court, keep.nextDate ? `${ui(session.lang).nextDate} ${shortDate(keep.nextDate, pl)}` : undefined].filter(Boolean).join(", ");
  return say("keep_offer", w.readBack(details), true, { verbatim: true, followUps: yesNoChips(session.lang) });
}

/**
 * Adding a case in the chat. Starts on "add a new case"; answers its own
 * questions; "check on eCourts" turns it into a lookup. Null: not about adding.
 */
function addingTurn(session: Session, text: string): { draft: Draft } | { understanding: Understanding } | null {
  const lookup = asksLookup(text);
  const open = session.stage === "adding" || (session.stage === "keep_offer" && session.pendingKeep && !session.pendingKeep.paper);
  if (lookup && (open || wantsNewCase(text))) {
    const known = { ...(session.adding ?? {}), ...(session.pendingKeep ?? {}) };
    const told = fillAdding(known, text, undefined);
    closeQuestion(session);
    session.askedCourt = true;
    if (told.cnr) return { understanding: { intent: "provide_cnr", slots: { cnr: told.cnr }, confidence: 0.95, by: "rules" } };
    if (told.petitioner && told.respondent) return { understanding: { intent: "case_query", slots: { petitioner: told.petitioner, respondent: told.respondent, court: told.court }, confidence: 0.9, by: "rules" } };
    return null;
  }
  if (session.stage === "adding") {
    const ask = session.addingAsk;
    if (saysCancel(text) || ((ask === "parties" || ask === "respondent") && isNo(text) && text.trim().split(/\s+/).length <= 2)) {
      closeQuestion(session);
      return { draft: say("no", TALK[session.lang].keepDropped, true) };
    }
    session.adding = fillAdding(session.adding ?? {}, text, ask);
    return { draft: nextAddingQuestion(session) };
  }
  if (wantsNewCase(text)) {
    closeQuestion(session);
    session.adding = fillAdding({}, text, undefined);
    return { draft: nextAddingQuestion(session) };
  }
  return null;
}

function yesNoChips(lang: Lang): Chip[] {
  const l = ui(lang);
  return [
    { key: "yes", label: l.yes, say: l.yes },
    { key: "no", label: l.no, say: l.no },
  ];
}

/** A fact from the case record, in the reply language. Only what the record says. */
export function composeFact(record: CaseRecord, fact: CaseFact, lang: Lang): string {
  const f = TALK[lang].fact;
  const pl = phraseLang(lang);
  const court = courtName(record, pl);
  switch (fact) {
    case "judge": {
      const judge = judgeName(record, pl);
      return judge ? f.judge(judge, court) : f.judgeUnknown(court);
    }
    case "lawyer": {
      const list = advocatesOf(record, pl);
      return list.length ? f.lawyers(list.map((a) => f.lawyerFor(a.party, a.advocate)).join("; ")) : f.lawyerUnknown;
    }
    case "court":
      return record.court.courtNumber ? f.court(court, record.court.courtNumber) : f.courtNoNumber(court);
    case "case_number":
      return f.caseNumber(spokenCnr(record.cnr), record.caseNumber);
    case "filed":
      return record.filedOn ? f.filed(shortDate(record.filedOn, pl)) : f.filedUnknown;
    case "parties":
      return f.parties(partyName(record.petitioners[0], pl), partyName(record.respondents[0], pl));
  }
}

function confirmDraft(session: Session, record: CaseRecord): Draft {
  const pl = phraseLang(session.lang);
  const p = phrases(session.lang);
  const petitioner = partyName(record.petitioners[0], pl);
  const respondent = partyName(record.respondents[0], pl);
  const court = courtName(record, pl);
  session.stage = "confirm";
  session.pendingCnr = record.cnr;
  session.confirmFromPhoto = undefined;
  session.candidates = undefined;
  session.nameHits = undefined;
  session.failures = 0;
  session.misses = 0;
  return say("confirm", p.confirm(petitioner, respondent, court), true, {
    confirm: { cnr: record.cnr, petitioner, respondent, court, spokenCnr: spokenCnr(record.cnr) },
  });
}

function notFound(session: Session, text: string): Draft {
  session.misses += 1;
  session.stage = session.misses >= 2 ? "assist_offer" : "idle";
  const p = phrases(session.lang);
  return session.misses >= 2 ? say("assist_offer", `${text} ${p.assistOffer}`, true) : say("not_found", text, true);
}

async function execute(decision: Decision, session: Session, u: Understanding, text: string, timings: TurnTimings, providers: TurnProviders, channel: Channel): Promise<Draft> {
  const p = phrases(session.lang);
  // The case as this person knows it: the court record (or the case they
  // added), with their own updates applied. Every reply below uses it.
  const lookup = async (cnr: string, track = false) => {
    const started = Date.now();
    const res = await myCase(session.id, cnr, { track, court: session.askedCourt });
    timings.lookup = (timings.lookup ?? 0) + (Date.now() - started);
    if (res) providers.cases = res.provider;
    return res;
  };
  const cardFor = (res: MyCase) => caseCard(res.base, session.lang, { outdated: res.outdated, diary: res.entries });

  switch (decision.do) {
    case "greet":
      session.stage = "idle";
      return say("greet", p.greet, true);
    case "help":
      // What Tareekh can do, with a way to start.
      return say("help", TALK[session.lang].canDo, true, { followUps: session.lastCnr ? openChips(session.lang) : startChips(session.lang) });

    case "about":
      return say("about", TALK[session.lang].about, true, { followUps: [TALK[session.lang].chips.canDo, TALK[session.lang].chips.findCase] });

    case "find_case_help":
      // Where the CNR is printed, a photo, names; then "shall a volunteer look?"
      session.stage = "assist_offer";
      session.lastQuery = session.lastQuery ?? text;
      return say("find_case_help", TALK[session.lang].findCase, true, { followUps: yesNoChips(session.lang) });

    case "find_by_name": {
      // The hook for a party-name search (eCourts). Until one is wired in:
      // the cases Tareekh knows, searched by the names said.
      if (partiesFrom(text) || u.slots.petitioner || u.slots.respondent) return execute({ do: "resolve", query: text }, session, u, text, timings, providers, channel);
      return say("no_case", TALK[session.lang].noCase, true, { followUps: startChips(session.lang) });
    }

    case "fact": {
      const res = await lookup(decision.cnr);
      if (!res) return say("no_case", TALK[session.lang].noCase, true, { followUps: startChips(session.lang) });
      providers.compose = "templates";
      // "Who is my lawyer?": the lawyer they linked in Tareekh comes first;
      // the court record's list only when it names someone.
      let said = composeFact(res.record, decision.fact, session.lang);
      if (decision.fact === "lawyer") {
        const mine = await linkedLawyers(session.id, decision.cnr);
        if (mine) {
          const listed = advocatesOf(res.record, phraseLang(session.lang)).length > 0;
          said = YOUR_LAWYER_WORDS[session.lang].yours(mine) + (listed ? ` ${said}` : "");
        }
      }
      return say("fact", said, false, {
        card: await cardFor(res),
        followUps: openChips(session.lang).filter((c) => c.key !== decision.fact),
        groundedBy: "template",
      });
    }

    case "keep_save": {
      const told = session.pendingKeep;
      session.pendingKeep = undefined;
      session.stage = "idle";
      const kept = told ? await keepUnmatched(session, channel, null, null, "", told) : null;
      if (!kept) return say("no", TALK[session.lang].keepDropped, true);
      session.misses = 0;
      return say("case_saved", kept.text, false, { reminder: kept.reminder, ...(kept.card ? { card: kept.card } : {}) });
    }

    case "keep_dropped":
      session.pendingKeep = undefined;
      // Twice not found: a volunteer can look for it.
      if (session.misses >= 2) {
        session.stage = "assist_offer";
        return say("assist_offer", `${TALK[session.lang].keepDropped} ${p.assistOffer}`, true, { followUps: yesNoChips(session.lang) });
      }
      session.stage = "idle";
      return say("no", TALK[session.lang].keepDropped, true, { followUps: startChips(session.lang) });
    case "retry":
      return say("retry", p.retry, true);

    case "lookup_confirm":
    case "confirm_known": {
      // A kept PAPER-… id isn't a case number: never sent to the court sources (myCase checks).
      const res = await lookup(decision.cnr);
      // Their own case needs no "is this yours?": it is.
      if (res?.own) return execute({ do: "answer", cnr: res.record.cnr }, session, u, text, timings, providers, channel);
      if (res) {
        const asked = confirmDraft(session, res.record);
        // "No" to this one means the number they gave is not theirs: said so, not searched around it.
        if (decision.do === "lookup_confirm") session.confirmFromCnr = true;
        return asked;
      }
      // One the person added from a paper or a description: what is known.
      const kept = await caseFile.get(session.id, decision.cnr).catch(() => undefined);
      if (kept && kept.source !== "court") {
        session.stage = "idle";
        session.candidates = undefined;
        return say("case_saved", `${p.savedRecap(keptDetails(kept, session.lang))} ${p.notCheckedYet}`, false);
      }
      // The court can still be named from the CNR prefix, even if the case is not found.
      const est = establishmentFor(decision.cnr);
      const extra = est ? ` (${est.local[phraseLang(session.lang)] ?? est.name})` : "";
      return notFound(session, p.notFoundCnr(`${spokenCnr(decision.cnr)}${extra}`));
    }

    case "resolve": {
      session.lastQuery = text;
      // A case they already said is not theirs is never offered again.
      const notRejected = (cnr: string) => !session.rejected?.includes(cnr);
      const known = (await caseService.known()).filter((c) => notRejected(c.cnr));
      // Picking from cases found by name in the court records: those are not in `known`.
      const fromSearch = decision.within ? (session.nameHits ?? []).filter((h) => decision.within!.includes(h.cnr)).map(recordFromHit) : [];
      const pool = decision.within ? [...known.filter((c) => decision.within!.includes(c.cnr)), ...fromSearch] : known;
      // "Nahi, Ramesh Patel versus Mahesh Shah": the "no" is not a name.
      const said = withoutLeadingNo(text);
      const query = [said, u.slots.petitioner, u.slots.respondent, u.slots.district, u.slots.court].filter(Boolean).join(" ");
      // Both sides named: a case is theirs only if a name matches, never on the district alone.
      const namesSaid = Boolean(partiesFrom(said) || (u.slots.petitioner && u.slots.respondent));
      let r = resolve(matchCases(query, pool), query, { namesSaid });
      // Nothing in the open list: they may mean another case altogether.
      if (decision.within && r.kind !== "match" && r.kind !== "ambiguous") r = resolve(matchCases(query, known), query, { namesSaid });
      if (r.kind === "match") return confirmDraft(session, r.record);
      if (r.kind === "ambiguous") {
        const pl = phraseLang(session.lang);
        const options = r.records.map((c) => ({
          cnr: c.cnr,
          label: r.differBy === "district" ? c.court.districtLocal?.[pl] ?? c.court.district : `${partyName(c.petitioners[0], pl)} – ${partyName(c.respondents[0], pl)}`,
        }));
        session.stage = "choose";
        session.candidates = r.records.map((c) => c.cnr);
        return say("choose", p.choice(options.map((o) => o.label)), true, { options });
      }
      // A case is open and this wasn't a search (no names, no number, no
      // place): not understood. Ask again, with what can be asked.
      const searched = namesSaid || u.slots.petitioner || u.slots.respondent || u.slots.cnr || u.slots.district || u.slots.court;
      if (session.lastCnr && !searched && !decision.within) {
        return say("rephrase", TALK[session.lang].rephrase, true, { followUps: openChips(session.lang) });
      }
      // Not among the cases Tareekh knows: ask the court records by name (when that source is set).
      const hits = decision.within ? [] : (await findByName(u.slots, said).catch(() => [])).filter((h) => notRejected(h.cnr));
      if (hits.length === 1) return execute({ do: "confirm_known", cnr: hits[0].cnr }, session, u, text, timings, providers, channel);
      if (hits.length > 1) {
        const pl = phraseLang(session.lang);
        const options = hits.map((h) => ({ cnr: h.cnr, label: `${partyName({ name: h.petitioner }, pl)} – ${partyName({ name: h.respondent }, pl)}${h.district ? `, ${h.district}` : ""}` }));
        session.stage = "choose";
        session.candidates = hits.map((h) => h.cnr);
        session.nameHits = hits;
        return say("choose", `${FOUND_IN_RECORDS[session.lang]} ${p.choice(options.map((o) => o.label))}`, true, { options });
      }
      return notFound(session, p.notFound);
    }

    case "answer": {
      const res = await lookup(decision.cnr, true);
      if (!res) return notFound(session, p.notFound);
      session.stage = "idle";
      session.pendingCnr = undefined;
      session.lastCnr = res.record.cnr;
      // They asked eCourts and took its record: it replaces the copy they told.
      if (session.askedCourt && !res.own) await myCases.remove(session.id, res.record.cnr).catch(() => undefined);
      session.askedCourt = undefined;
      const template = composeAnswer(res.record, session.lang, { outdated: res.outdated });
      const out = await explain(res.record, session.lang, "answer", template, timings, providers);
      const text = [res.outdated && out.by === "llm" ? `${out.text} ${p.outdated}` : out.text, courtLine(res, session.lang)].filter(Boolean).join(" ");
      const pl = phraseLang(session.lang);
      await caseFile
        .record(session.id, {
          cnr: res.record.cnr,
          title: `${partyName(res.record.petitioners[0], pl)} vs ${partyName(res.record.respondents[0], pl)}`,
          court: courtName(res.record, pl) || undefined,
          nextDate: res.record.status.disposed ? undefined : res.record.nextHearing?.date,
          explanation: text,
          source: res.own === "paper" ? "paper" : res.own ? "said" : "court",
        })
        .catch((err) => logger.warn("case file not saved", { err }));
      const remindable = Boolean(res.record.nextHearing && !res.record.status.disposed);
      // A browser linked to Telegram: ask before sending reminders to the chat.
      const askTelegram = remindable && channel === "web" && Boolean(session.phone?.startsWith("tg:"));
      // On WhatsApp, Telegram and phone calls the contact is known: remind
      // automatically. A number once typed on the web is not proof: ask.
      let reminder: Draft["reminder"];
      const proven = channel === "web" ? undefined : session.phone;
      if (proven && res.record.nextHearing && remindable && !askTelegram) {
        const { reminder: r } = await outboxService.subscribe(res.base, proven, deliveryChannelFor(session.channel, proven), session.lang, "self", { ownerId: session.id });
        if (r) reminder = { hearingDate: res.record.nextHearing.date, label: shortDate(res.record.nextHearing.date, phraseLang(session.lang)), sendAt: r.scheduledFor, channel: r.channel };
      }
      // On the web the number is not known: offer the reminder out loud.
      const offer = askTelegram || (!proven && remindable);
      if (offer) session.stage = "remind_offer";
      // Reminders come on Telegram: the offer names it, linked or not.
      return say("answer", offer ? `${text} ${p.remindOfferTelegram}` : text, offer, {
        card: await cardFor(res),
        followUps: followUps(session.lang),
        reminder,
        groundedBy: out.by,
        guardReasons: out.reasons,
      });
    }

    case "follow_up": {
      const res = await lookup(decision.cnr);
      if (!res) return say("no_case", p.noCaseYet, true);
      const r = res.record;
      const composed =
        decision.kind === "next_date"
          ? composeNextDate(r, session.lang)
          : decision.kind === "last"
            ? composeLast(r, session.lang)
            : decision.kind === "next_step"
              ? composeNextStep(r, session.lang)
              : decision.kind === "journey"
                ? composeJourney(r, session.lang, undefined, await insights.typical(r) ?? null)
                : null;
      const line = courtLine(res, session.lang);
      const base = composed ? composed.text : decision.stage ? composeMeaning(decision.stage, session.lang) : SMALL_TALK[session.lang].termUnknown;
      // Where the next date comes up and the court record shows another, say that too.
      const text = decision.kind === "next_date" || decision.kind === "next_step" ? [base, line].filter(Boolean).join(" ") : base;
      providers.compose = "templates";
      return say(decision.kind === "meaning" ? "meaning" : "follow_up", text, false, {
        card: await cardFor(res),
        followUps: followUps(session.lang),
        groundedBy: "template",
      });
    }

    case "case_about": {
      // What the case is, from the record (as the case page says it); why,
      // in their own words when they wrote them, else where the reason is written.
      const res = await lookup(decision.cnr);
      if (!res) return say("no_case", p.noCaseYet, true);
      const story = await caseStories.get(session.id, decision.cnr).catch(() => undefined);
      const w = WHY_WORDS[session.lang];
      const lines = aboutCase(res.record, session.lang, { own: Boolean(res.own) });
      if (story?.trim()) lines.push(w.yourWords(story.trim().slice(0, 600)));
      else if (decision.why) lines.push(w.notInRecord);
      providers.compose = "templates";
      return say("case_about", lines.join(" "), false, {
        card: await cardFor(res),
        followUps: followUps(session.lang),
        groundedBy: "template",
      });
    }

    case "hearing_day": {
      const res = await lookup(decision.cnr);
      if (!res) return say("no_case", p.noCaseYet, true);
      providers.compose = "templates";
      return say("hearing_day", composeHearingDay(res.record, session.lang).text, false, {
        card: await cardFor(res),
        followUps: followUps(session.lang),
        groundedBy: "template",
      });
    }

    case "explain_order": {
      const res = await lookup(decision.cnr);
      if (!res) return say("no_case", p.noCaseYet, true);
      // A live record lists orders without their words; fetch the latest one's text when a source has it.
      const record = await caseService.withLatestOrderText(res.record);
      const template = composeOrder(record, session.lang);
      // Only an order with its words in the record goes to the model: with
      // no text there is nothing to explain, and nothing to check it against.
      const out = record.orders.at(-1)?.text ? await explain(record, session.lang, "order", template, timings, providers) : { text: template.text, by: "template" };
      return say("order_explained", out.text, false, {
        card: await cardFor(res),
        followUps: followUps(session.lang),
        groundedBy: out.by,
        guardReasons: "reasons" in out ? out.reasons : undefined,
      });
    }

    case "meaning":
      return say("meaning", composeMeaning(decision.stage, session.lang), false);

    case "ask_rest_of_cnr":
      session.stage = "await_cnr_rest";
      session.partialCnr = decision.partial;
      return say("partial_cnr", p.partialCnr, true);

    case "say_no": {
      const fromPhoto = session.confirmFromPhoto;
      const fromCnr = session.confirmFromCnr;
      session.stage = "idle";
      session.pendingCnr = undefined;
      session.confirmFromPhoto = undefined;
      session.confirmFromCnr = undefined;
      session.askedCourt = undefined;
      // Not their case, though it was on their paper: the CNR printed on it settles it.
      // Not the case of the number they gave: a digit may be wrong, or theirs is new.
      return say("no", fromPhoto ? p.noPhoto : fromCnr ? CNR_WORDS[session.lang].notThisOne : p.no, true);
    }

    case "remind_declined":
      session.stage = "idle";
      return say("no", p.remindDeclined, true);

    case "guidance":
    case "advice_offer": {
      // "What should I do?": practical advice. The model's own advice is used
      // when it answered (with the note); otherwise the template advice for
      // the open case's stage, or the advice that holds for every case.
      session.stage = "idle";
      const res = session.lastCnr ? await lookup(session.lastCnr).catch(() => null) : null;
      providers.compose = "templates";
      // No case open: advice for the situation they describe ("my landlord is
      // evicting me"), when the words tell; and no questions about a case.
      const situation = res ? undefined : situationOf(text);
      const advice = composeAdvice(res?.record, session.lang);
      return say("advice", situation ? `${TALK[session.lang].situation[situation]} ${advice}` : advice, false, {
        ...(res ? { card: await cardFor(res) } : {}),
        followUps: res ? followUps(session.lang) : startChips(session.lang),
        groundedBy: "template",
      });
    }

    case "legal_help":
      // Free legal aid, and a volunteer lawyer from the queue if they want one.
      session.stage = "lawyer_offer";
      session.lawyerSaid = text;
      return say("lawyer_offer", `${p.legalHelp} ${VOLUNTEER_WORDS[session.lang].offer}`, true, { followUps: yesNoChips(session.lang) });

    case "lawyer_bad_phone":
      session.failures += 1;
      session.stage = "lawyer_phone";
      return say("lawyer_phone", VOLUNTEER_WORDS[session.lang].badPhone, true);

    case "lawyer_queue": {
      // How the lawyer reaches them: this Telegram chat or their account's, else a number they give.
      const contact = decision.phone ?? ownContact(session.id, session.phone, channel) ?? (channel === "telegram" && session.phone?.startsWith("tg:") ? session.phone : undefined);
      if (!contact) {
        session.stage = "lawyer_phone";
        return say("lawyer_phone", VOLUNTEER_WORDS[session.lang].askPhone, true);
      }
      await assist.create({
        sessionId: session.id,
        kind: "legal_aid",
        lang: session.lang,
        contact,
        details: { said: session.lawyerSaid ?? session.lastQuery ?? text, channel: session.channel, ...(session.lastCnr ? { cnr: session.lastCnr } : {}) },
      });
      session.stage = "idle";
      session.lawyerSaid = undefined;
      return say("lawyer_queued", VOLUNTEER_WORDS[session.lang].queued, false);
    }

    case "ask_phone":
      // The web has no phone line or WhatsApp: reminders come on Telegram, once this phone is linked.
      if (channel === "web") {
        session.stage = "idle";
        return say("connect_telegram", p.connectTelegram, false, { connectTelegram: true });
      }
      // On Telegram, reminders go to this chat; a family member's phone number can't get them.
      if (channel === "telegram") {
        session.stage = "idle";
        return say("connect_telegram", p.familyOnTelegram, false);
      }
      session.stage = "await_phone";
      session.phoneFor = decision.family ? "family" : "self";
      return say("ask_phone", decision.family ? p.askFamilyPhone : p.askPhone, true);

    case "bad_phone":
      session.failures += 1;
      return say("ask_phone", p.badPhone, true);

    case "subscribe": {
      // A number typed on the web can't get reminders (no WhatsApp or calls): Telegram instead.
      if ((channel === "web" || channel === "telegram") && !decision.phone.startsWith("tg:")) {
        session.stage = "idle";
        session.pendingPhone = undefined;
        if (channel === "telegram") return say("connect_telegram", p.familyOnTelegram, false);
        return say("connect_telegram", p.connectTelegram, false, { connectTelegram: true });
      }
      // A number heard or typed is read back first: one misheard digit would
      // send someone's court dates to a stranger. Not their own WhatsApp or
      // call number, nor one they already confirmed.
      const known = decision.phone === session.phone || decision.phone === ownContact(session.id, session.phone, channel);
      if (!decision.confirmed && !known) {
        session.pendingPhone = decision.phone;
        session.phoneFor = decision.family ? "family" : "self";
        session.stage = "confirm_phone";
        return say("confirm_phone", p.phoneReadBack(spokenPhone(decision.phone)), true);
      }
      session.pendingPhone = undefined;
      const res = await lookup(decision.cnr, true);
      session.stage = "idle";
      session.phoneFor = undefined;
      // A family member's number is theirs, not the person's own.
      if (!decision.family) session.phone = decision.phone;
      if (!res?.record.nextHearing || res.record.status.disposed) return say("reminder_set", p.remindNoDate, false);
      // A case they added carries their own words: reminders only to the chat or number this message came from.
      if (res.own && decision.phone !== ownContact(session.id, session.phone, channel)) return say("reminder_set", MORE[session.lang].ownRemind, false);
      const relation = decision.family ? "family" : "self";
      const { reminder, record: planned } = await outboxService.subscribe(res.base, decision.phone, deliveryChannelFor(session.channel, decision.phone), session.lang, relation, { ownerId: session.id });
      // The dates it was planned from: the person's own only if this number is provably theirs.
      if (!planned.nextHearing || planned.status.disposed) return say("reminder_set", p.remindNoDate, false);
      const label = shortDate(planned.nextHearing.date, phraseLang(session.lang));
      return say("reminder_set", decision.family ? p.familySet(label) : p.remindSet(label), false, {
        reminder: reminder ? { hearingDate: planned.nextHearing.date, label, sendAt: reminder.scheduledFor, channel: reminder.channel } : undefined,
        card: await cardFor(res),
      });
    }

    case "assist_offer":
      session.stage = "assist_offer";
      return say("assist_offer", p.assistOffer, true);

    case "assist_create":
      await assist.create({
        sessionId: session.id,
        kind: "find_case",
        lang: session.lang,
        contact: session.phone,
        details: { said: session.lastQuery ?? text, channel: session.channel, slots: u.slots },
      });
      session.stage = "idle";
      session.misses = 0;
      return say("assist_queued", p.assistQueued, false);

    case "repeat":
      return say("follow_up", session.lastReply ?? p.nothingToRepeat, false, { verbatim: true });

    case "history": {
      // The person's case file, newest first; picking one is the usual choose path.
      const filed = await caseFile.list(session.id, 5);
      if (!filed.length) return say("no_case", p.historyEmpty, true);
      const pl = phraseLang(session.lang);
      session.stage = "choose";
      session.candidates = filed.map((c) => c.cnr);
      const options = filed.map((c) => ({
        cnr: c.cnr,
        label: [c.title, c.court, c.nextDate ? `${ui(session.lang).nextDate} ${shortDate(c.nextDate, pl)}` : undefined].filter(Boolean).join(" · "),
      }));
      return say("choose", p.historyList(filed.length), true, { options });
    }

    case "no_case_yet":
      return say("no_case", TALK[session.lang].noCase, true, { followUps: startChips(session.lang) });

    case "explain_paper": {
      const paper = paperFresh(session);
      if (!paper?.orderText) return say("no_case", TALK[session.lang].noCase, true, { followUps: startChips(session.lang) });
      return { ...(await explainPhotographedOrder(paper.orderText, session.lang, timings, providers)), orderText: paper.orderText };
    }

    case "paper_answer": {
      // A question about the paper they sent, with no case open: the model
      // answers from the paper (its facts are in the ledger it is given, and
      // the Fact Guard checks the words); without it, the paper read back.
      const paper = paperFresh(session);
      // The case printed on it is one the court records know: what it is about, from the record.
      const printed = paper?.cnr && isValidCnr(normalizeCnr(paper.cnr)) ? await caseService.peek(normalizeCnr(paper.cnr)).catch(() => null) : null;
      if (printed && partiesAgree(paper!, printed) !== false && u.intent === "case_about") {
        const lines = aboutCase(printed, session.lang);
        if (asksWhy(text)) lines.push(WHY_WORDS[session.lang].notInRecord);
        return say("case_about", lines.join(" "), session.stage === "confirm", { groundedBy: "template" });
      }
      const told = paper ? keepReadBack({ cnr: paper.cnr, petitioner: paper.petitioner, respondent: paper.respondent, court: paper.court, district: paper.district }, session.lang) : "";
      return say("paper_answer", PHOTO_WORDS[session.lang].paperSays(told), true, { followUps: startChips(session.lang) });
    }

    case "ask_language":
      // "Bhasha badal do" without saying which: ask. A bare "Tamil" next switches.
      session.stage = "idle";
      return say("ask_language", p.askLanguage, true);

    case "confirm_stop":
    case "stop_reminders": {
      // Only the chat or number this message came from, never a number just
      // typed on the web: no one can stop someone else's reminders.
      const contact = ownContact(session.id, session.phone, channel);
      if (!contact || !(await subscriptions.hasAny(contact))) {
        session.stage = "idle";
        return say("reminders_stopped", p.noReminders, false);
      }
      if (decision.do === "confirm_stop") {
        session.stage = "stop_offer";
        return say("confirm_stop", p.stopConfirm, true);
      }
      await subscriptions.removeContact(contact);
      session.stage = "idle";
      return say("reminders_stopped", p.remindStopped, false);
    }

    case "stop_kept":
      session.stage = "idle";
      return say("no", p.stopKept, true);

    case "diary_draft": {
      // "Aaj gawahi ho gayi, agli tareekh 15 January mili": read it back and
      // ask before keeping it. Nothing is saved on a guess.
      const w = DIARY[session.lang];
      // "Update my case": nothing told yet, so ask for it rather than note those words.
      const said = wantsToUpdate(text) && !soundsLikeUpdate(text) ? null : draftFromWords(text);
      // Still telling the same update (asked for it, or adding to the read-back): one update.
      const adding = session.stage === "diary_ask" || session.stage === "diary_offer";
      const d = said ? mergeDraft(adding ? session.pendingDiary : undefined, said) : null;
      const problem = d ? draftProblem(d) : "empty";
      if (!d || problem === "empty" || problem === "bad_date") {
        // Asked for: what they say next is read as the update.
        session.stage = session.lastCnr ? "diary_ask" : "idle";
        return say("diary_confirm", w.unclear, true);
      }
      if (problem === "past_next" || problem === "future_day") {
        session.stage = "idle";
        return say("diary_confirm", problem === "past_next" ? w.pastNext : w.futureDay, true);
      }
      session.pendingDiary = d;
      session.stage = "diary_offer";
      // Yes / No as buttons too, for anyone who would rather tap.
      const l = ui(session.lang);
      return say("diary_confirm", w.confirm(diaryReadBack(d, session.lang)), true, {
        followUps: [
          { key: "yes", label: l.yes, say: l.yes },
          { key: "no", label: l.no, say: l.no },
        ],
      });
    }

    case "diary_save": {
      const d = session.pendingDiary;
      session.pendingDiary = undefined;
      session.stage = "idle";
      if (!d) return say("no", DIARY[session.lang].dropped, false);
      // Saved, then the case worked out again: reminders follow it from now on.
      const { mc: res } = await addUpdate(session.id, decision.cnr, d, "said");
      providers.compose = "templates";
      if (!res) return say("diary_saved", DIARY[session.lang].saved, false);
      const m = MORE[session.lang];
      const next = !res.record.status.disposed ? res.record.nextHearing : undefined;
      const savedLine = res.view.decidedBy ? m.savedDecided : d.nextDate && next?.date === d.nextDate ? m.savedNext(shortDate(d.nextDate, phraseLang(session.lang))) : DIARY[session.lang].saved;
      const court = courtLine(res, session.lang);
      return say("diary_saved", [savedLine, court].filter(Boolean).join(" "), false, {
        card: await cardFor(res),
        followUps: followUps(session.lang),
      });
    }

    case "diary_dropped":
      session.pendingDiary = undefined;
      session.stage = "idle";
      return say("no", DIARY[session.lang].dropped, true);

    case "rule":
      // Hand-written in every language; the model only chose the topic.
      providers.compose = "templates";
      return say("rule", RULES[session.lang][decision.topic].a, false);

    case "anything_else":
      return say("help", SMALL_TALK[session.lang].anythingElse, true);

    case "meaning_unknown":
      // A word the app has no meaning for: the model's own answer, when it gave one (reply-words.ts).
      return say("help", SMALL_TALK[session.lang].termUnknown, false);
  }
}

/**
 * What the model is given about their case when it answers a message the
 * rules didn't know: the open case's record (as the ledger says it), what it
 * is about and the law it is under, every hearing and order on record (the
 * court's, and the updates they or their lawyer added), their own account of
 * it, and the paper they just photographed. No case open: the cases they
 * have looked up, so "my case" can be matched. These are the only case facts
 * it may use, and the Fact Guard checks its words against them.
 */
/** The lawyers linked to one of the person's own cases in Tareekh, by name. */
async function linkedLawyers(owner: string, cnr: string): Promise<string | undefined> {
  if (!(await caseFile.get(owner, cnr).catch(() => undefined))) return undefined;
  const links = await clientSide.lawyers(cnr).catch(() => []);
  const names = [...new Set(links.map((l) => l.lawyerName).filter(Boolean))];
  return names.length ? names.join(", ") : undefined;
}

async function openCaseFacts(session: Session): Promise<{ key: string; spoken: string }[] | undefined> {
  const paper = paperFacts(session);
  if (!session.lastCnr) {
    const saved = await caseFile.list(session.id, 5).catch(() => []);
    const pl = phraseLang(session.lang);
    const theirs = saved.length
      ? [{ key: "their_saved_cases (none open now)", spoken: saved.map((c) => [c.title, c.court, c.nextDate ? `next date ${shortDate(c.nextDate, pl)}` : undefined].filter(Boolean).join(", ")).join("; ") }]
      : [];
    const all = [...theirs, ...paper];
    return all.length ? all : undefined;
  }
  // The saved copy: this runs twice a turn, and the reply itself already
  // looked the case up (and saved it) when it needed a fresh copy.
  const found = await myCase(session.id, session.lastCnr, { peek: true }).catch(() => null);
  const facts: { key: string; spoken: string }[] = found ? buildLedger(found.record, session.lang).facts.map((f) => ({ key: f.key, spoken: f.spoken })) : [];
  if (found) {
    const r = found.record;
    const pl = phraseLang(session.lang);
    facts.push({ key: "about", spoken: aboutCase(r, session.lang, { own: Boolean(found.own) }).join(" ") });
    const acts = actsLine(r);
    if (acts) facts.push({ key: "acts", spoken: acts });
    if (r.status.disposed && r.status.nature) facts.push({ key: "decision", spoken: r.status.nature });
    // Every hearing, newest first (the last 12): "what happened in October?"
    const hearings = r.hearings.slice(-12).reverse().map((h) => {
      const who = h.fromLawyer ? " (from their lawyer)" : h.by === "you" ? " (told by them)" : "";
      return `${shortDate(h.date, pl)}: ${stageText(h.stage, pl).last}${h.business ? ` (${h.business.slice(0, 120)})` : ""}${h.note ? `; note: ${h.note.slice(0, 160)}` : ""}${who}`;
    });
    if (hearings.length) facts.push({ key: "hearing_history", spoken: hearings.join(" | ") });
    // Earlier orders (the latest is in the ledger), newest first.
    const orders = r.orders.slice(0, -1).slice(-6).reverse().map((o) => `${shortDate(o.date, pl)}${o.kind === "final" ? " (final)" : ""}${o.text ? `: ${o.text.slice(0, 300)}` : ""}`);
    if (orders.length) facts.push({ key: "earlier_orders", spoken: orders.join(" | ") });
    const mine = await linkedLawyers(session.id, session.lastCnr);
    if (mine) facts.push({ key: "their_lawyer (linked in Tareekh; this is the lawyer they mean by 'my lawyer')", spoken: mine });
    const story = await caseStories.get(session.id, session.lastCnr).catch(() => undefined);
    if (story?.trim()) facts.push({ key: "their_own_words", spoken: story.trim().slice(0, 600) });
  }
  const all = [...facts, ...paper];
  return all.length ? all : undefined;
}

/**
 * The paper they photographed in the last few hours, as facts the model may
 * use (and the Fact Guard allows): what it is, the names, court, CNR, the
 * date on it, and an order's words.
 */
function paperFacts(session: Session): { key: string; spoken: string }[] {
  const p = paperFresh(session);
  if (!p) return [];
  const pl = phraseLang(session.lang);
  const out: { key: string; spoken: string }[] = [];
  if (p.kind) out.push({ key: "paper_kind", spoken: `the photographed paper is a ${p.kind}` });
  if (p.petitioner || p.respondent) out.push({ key: "paper_parties", spoken: [p.petitioner, p.respondent].filter(Boolean).join(" vs ") });
  if (p.court || p.district) out.push({ key: "paper_court", spoken: [p.court, p.district].filter(Boolean).join(", ") });
  if (p.cnr) out.push({ key: "paper_cnr", spoken: spokenCnr(normalizeCnr(p.cnr)) });
  if (p.nextDate) out.push({ key: "paper_next_date", spoken: shortDate(p.nextDate, pl) });
  if (p.orderText) out.push({ key: "paper_order_text", spoken: p.orderText.slice(0, 900) });
  return out;
}

/**
 * The rules recognised the message, so the app answers it itself and no model
 * is called (it saves the daily model allowance): a known question or command
 * (confidence 0.75 and up), a CNR or part of one, or both sides' names. Only a
 * message the rules don't know (their fallback guess, or a weak cue) goes to
 * the model.
 */
export function rulesMatched(rules: Understanding, text: string, session: Session): boolean {
  // The model reads every message first, so a canned reply never answers
  // what was not asked. Only exact input skips it: a CNR, a phone number, a
  // pick from a list, or a plain yes or no to the question just asked.
  const exact =
    (rules.intent === "provide_cnr" && Boolean(rules.slots.cnr || rules.slots.partialCnr)) ||
    (rules.intent === "phone_number" && Boolean(rules.slots.phone)) ||
    (rules.intent === "choose" && rules.slots.choiceIndex !== undefined) ||
    ((rules.intent === "yes" || rules.intent === "no") && session.stage !== "idle" && text.trim().split(/\s+/).length <= 3);
  if (!exact) return false;
  // "ab ye reminder nahi chahiye": a keyword with a "not" around it may mean
  // the opposite; the model reads it.
  if (NEGATED.test(text) && !["no", "stop_reminders", "provide_cnr", "phone_number", "choose"].includes(rules.intent)) return false;
  // "Can I present witnesses in the next hearing?": the rules spot "next
  // hearing" anywhere in a sentence, but the question is the person's own,
  // not "when is my next date". Only a plain, short ask counts as known;
  // anything longer or asked about themselves goes to the model.
  if (SPOTTED.includes(rules.intent) && (OWN_QUESTION.test(text) || wordCount(text) > 12)) return false;
  // Recognised, but the app has no answer of its own ("affidavit ka matlab"
  // with no meaning written for it): the model answers.
  const d = decide(structuredClone(session), rules, text).do;
  // Asked with no case open, right after a photo: the paper may answer it, and the model reads the paper.
  if (d === "no_case_yet" && paperFresh(session)) return false;
  return d !== "meaning_unknown" && !(d === "anything_else" && rules.intent !== "other");
}
/** Intents the rules find by a keyword anywhere in the message. */
const SPOTTED: Intent[] = ["ask_next_date", "ask_last", "ask_next_step", "ask_journey", "hearing_day", "explain_order", "case_about", "ask_fact", "repeat"];
/** The person asks about something of their own ("can I", "what if", "I meant"), not for a fact of the record. */
const OWN_QUESTION = /\b(can|could|may|might|shall|should|must|will|would|do|did|am)\s+(i|we)\b|\b(can|could|may|should|will|would)\s+(the\s+)?(witness(es)?|lawyer|judge|police|other side)\b|\bwhat (if|about)\b|\bi meant\b|\bhow (can|do|should) (i|we)\b|\bkya (main|mai|mein|hum|mujhe|humein)\b|\b(sakt[aei]|sakoon|sakunga|sakungi)\b|क्या (मैं|मै|हम|मुझे)|सकत[ाीे]/i;
const wordCount = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;
const NEGATED = /\b(nahi|nahin|nahii|mat|don'?t|do not|not|never|no longer|na)\b|नहीं|नही|मत|না|இல்லை|வேண்டாம்|नको|వద్దు|ਨਹੀਂ|નથી|ಬೇಡ|വേണ്ട/i;

/** Fixed sentences the model may draw on for tone: never text to repeat. */
function examplesFor(lang: Lang): string[] {
  const p = phrases(lang);
  return [p.greet, p.legalHelp, p.no, p.retry, SMALL_TALK[lang].anythingElse];
}

/** "98765 43210": the last ten digits in two groups, clear when spoken. */
function spokenPhone(phone: string): string {
  const d = phone.replace(/\D/g, "").slice(-10);
  return d.length === 10 ? `${d.slice(0, 5)} ${d.slice(5)}` : phone;
}

/** "Tamil mein bolo", "नया केस": begin again, in the language asked for (kept). */
function startAfresh(session: Session, switchTo?: Lang): void {
  if (switchTo) {
    session.lang = switchTo;
    session.langPinned = true;
  }
  session.failures = 0;
  session.stage = "idle";
  session.pendingCnr = undefined;
  session.candidates = undefined;
}

function actionUnderstanding(action: Exclude<TurnAction, "sample_order">, choiceIndex: number | undefined): Understanding {
  const intent = action === "choose" ? "choose" : action === "remind" ? "remind" : action === "legal_help" ? "legal_help" : action === "reset" ? "greet" : action === "assist" ? "yes" : action === "open_case" ? "yes" : action;
  return { intent, slots: choiceIndex !== undefined ? { choiceIndex } : {}, confidence: 1, by: "rules" };
}

/** Run one turn and persist the session and turn log. */
/**
 * One turn per conversation at a time. Telegram answers its webhook at once
 * and runs the turn after, so two quick messages ran together and the later
 * save overwrote the earlier one's question. A short wait, then go ahead
 * anyway: a stuck lock must never silence the bot.
 */
export async function runTurn(input: TurnInput): Promise<TurnResult> {
  const convId = await links.conversationFor(input.sessionId);
  const name = `turn:${convId}`;
  const holder = crypto.randomUUID();
  const until = Date.now() + 8_000;
  let held = false;
  for (;;) {
    held = await leases.acquire(name, holder, 30_000).catch(() => true);
    if (held || Date.now() > until) break;
    await new Promise((res) => setTimeout(res, 150));
  }
  try {
    return await runTurnNow(input);
  } finally {
    if (held) await leases.release(name, holder).catch(() => undefined);
  }
}

async function runTurnNow(input: TurnInput): Promise<TurnResult> {
  const started = Date.now();
  const timings: TurnTimings = {};
  const providers: TurnProviders = {};
  setSessionInContext(hashSession(input.sessionId));
  const ctx = currentContext();
  if (ctx) ctx.fallbacks = [];
  enforce(`turn:${input.sessionId}`, LIMITS.turnPerSession);
  // A browser never reaches a Telegram, WhatsApp or call conversation by
  // naming it; only a link made with a one-time code joins them.
  if (input.channel === "web" && isContactSessionId(input.sessionId)) throw new AppError("INVALID_INPUT");

  // A browser linked to a Telegram chat shares the chat's conversation.
  const convId = await links.conversationFor(input.sessionId);
  const session = await sessions.getOrCreate(convId, input.channel, input.lang ?? input.defaultLang ?? "hi", input.phone);
  // A Telegram conversation always keeps the chat as its contact, even when
  // cleanup removed its memory and a linked browser starts it again.
  // Only the webhook itself, or a browser linked by a one-time code, reaches it.
  if (!session.phone && convId.startsWith("tg-") && (input.channel === "telegram" || convId !== input.sessionId)) session.phone = `tg:${convId.slice(3)}`;
  // An account's contact is its own linked Telegram chat, as the server has it now (none once unlinked).
  if (userIdOfOwner(convId)) session.phone = await telegramContactOf(convId);
  session.turnCount += 1;
  if (input.lang && isLang(input.lang)) {
    session.lang = input.lang;
    session.langPinned = true;
  }

  // Which case this chat is about. A new chat starts with none; a chat about
  // a case keeps to it; "open_case" opens one as if they had said yes to it.
  const chatCnr = input.cnr ? normalizeCnr(input.cnr) : undefined;
  // A different chat, or a different case: what was said about the other one
  // goes too, so the model never sees it and its numbers are not "allowed".
  const forget = () => {
    session.stage = "idle";
    session.pendingCnr = undefined;
    session.candidates = undefined;
    session.history = [];
    session.paper = undefined;
  };
  if (input.fresh) {
    forget();
    session.lastCnr = undefined;
  }
  if (chatCnr && isCaseId(chatCnr) && chatCnr !== session.lastCnr) {
    forget();
    session.lastCnr = chatCnr;
  }
  if (input.action === "open_case" && chatCnr && isCaseId(chatCnr)) {
    session.stage = "confirm";
    session.pendingCnr = chatCnr;
  }
  let text = withoutClockTimes((input.text ?? "").slice(0, 1000));
  let understanding: Understanding | null = null;
  let paperReading: NoticeReading | null = null;
  // Said before the reply when the CNR on a paper is someone else's case.
  let paperNote: string | undefined;
  const photo = Boolean(input.image) || input.action === "sample_order";
  const inputKind: "text" | "audio" | "image" | "action" = photo ? "image" : input.action ? "action" : input.audio ? "audio" : "text";
  let draft: Draft | null = null;
  /** The language and confidence speech-to-text gave, applied once the words are known to be a person's. */
  let heardLang: Lang | undefined;
  let heardConfidence: number | undefined;
  /** The model's own reply from call 1, used when the app adds no new facts (see reply-words). */
  let drafted: { reply?: string; guidance: boolean } | null = null;

  // 1. Turn the input into words.
  if (input.action === "reset") {
    session.stage = "idle";
    session.pendingCnr = undefined;
    session.candidates = undefined;
    session.failures = 0;
    session.misses = 0;
  }
  if (input.action && !photo) {
    const idx = input.action === "choose" && input.choice ? session.candidates?.indexOf(input.choice) : undefined;
    understanding = actionUnderstanding(input.action as Exclude<TurnAction, "sample_order">, idx !== undefined && idx >= 0 ? idx : undefined);
    if (input.action === "assist" && session.stage !== "assist_offer") session.stage = "assist_offer";
  } else if (photo) {
    const t0 = Date.now();
    const got = await readPhoto(input.image, { session: input.sessionId, client: input.clientKey });
    const reading = got && "reading" in got ? got.reading : null;
    paperReading = reading;
    timings.understand = Date.now() - t0;
    // Remembered for questions about it later, in chat or voice ("what should I do?").
    if (reading?.legible && reading.check !== "disagreed") {
      const keepText = (v?: string) => (v?.trim() ? v.trim() : undefined);
      session.paper = {
        at: new Date().toISOString(),
        kind: reading.kind,
        orderText: keepText(reading.orderText)?.slice(0, 4000),
        cnr: keepText(reading.cnr),
        petitioner: keepText(reading.petitioner),
        respondent: keepText(reading.respondent),
        court: keepText(reading.court),
        district: keepText(reading.district),
        nextDate: paperDate(reading),
      };
    }
    if (got && "limited" in got) draft = say("photo_unavailable", phrases(session.lang).photoLimit, true);
    else if (!reading) draft = say("photo_unavailable", llm.available("photo") ? phrases(session.lang).photoFailed : phrases(session.lang).photoKeyNotSet, true);
    else if (!reading.legible) draft = say("blurry", phrases(session.lang).blurry, true);
    // Two reads of the photo differ on a number or on what the order says: don't guess.
    else if (reading.check === "disagreed") draft = say("blurry", phrases(session.lang).photoUnsure, true);
    // Readable, but nothing of a court paper on it (a selfie, a receipt): say so, don't search.
    else if (notCourtPaper(reading)) draft = say("photo_other", PHOTO_WORDS[session.lang].notCourt, true, { followUps: startChips(session.lang) });
    else if (reading.kind === "order" && reading.orderText) {
      // A photographed order: explain it in the person's language. The paper's
      // language (often English) does not change the conversation language.
      providers.understand = `${reading.provider ?? "llm"} (vision)`;
      draft = { ...(await explainPhotographedOrder(reading.orderText, session.lang, timings, providers)), orderText: reading.orderText };
      // Read only once (the second read was late): ask them to check the numbers.
      if (reading.check === "single") draft = { ...draft, text: `${draft.text} ${phrases(session.lang).photoCheckNumbers}` };
      // An order in the case they have open, with a new date: offer to note it, as "update my case" does.
      const update = await paperUpdatesOpenCase(session, reading);
      const record = update ? null : await caseOnPaper(reading);
      if (update) {
        draft = { ...draft, text: `${draft.text} ${update}`, expectsReply: true, followUps: yesNoChips(session.lang) };
      } else if (record) {
        // One photo leads to the whole case: "yes" gives the next date.
        const c = confirmDraft(session, record).confirm!;
        session.confirmFromPhoto = true;
        draft = { ...draft, text: `${draft.text} ${ORDER_PHRASES[phraseLang(session.lang)].yours(c.petitioner, c.respondent, c.court)}`, confirm: c, expectsReply: true };
      } else {
        // Whatever was being asked before the photo is no longer the question.
        session.stage = "idle";
        session.pendingCnr = undefined;
        // Not a case we know: offer to add it from the paper (an order is a
        // case paper too). A CNR whose court record has other names is left out.
        let paper: NoticeReading = reading;
        const onPaper = normalizeCnr(reading.cnr ?? "");
        if (isValidCnr(onPaper)) {
          const other = (await caseService.get(onPaper).catch(() => null))?.record;
          if (other && partiesAgree(reading, other) === false) paper = { ...reading, cnr: undefined };
        }
        const keep = keepable(paper, null, "");
        if (keep) {
          session.pendingKeep = { ...keep, nextDate: paperDate(paper), paper: true };
          session.stage = "keep_offer";
          draft = { ...draft, text: `${draft.text} ${PHOTO_WORDS[session.lang].keepOffer(keepReadBack(keep, session.lang))}`, expectsReply: true, followUps: yesNoChips(session.lang) };
        } else {
          // Explained, but nothing to find or keep the case by: say how to follow it.
          draft = { ...draft, text: `${draft.text} ${PHOTO_WORDS[session.lang].orderNoCase}`, followUps: startChips(session.lang) };
        }
      }
    } else {
      providers.understand = `${reading.provider ?? "llm"} (vision)`;
      // The paper's language only starts a conversation; it never replaces
      // the one already spoken (an English summons for a Hindi speaker).
      if (reading.lang && reading.lang !== "en" && !session.langPinned && session.turnCount <= 1) session.lang = reading.lang;
      text = [reading.petitioner, reading.respondent, reading.court, reading.district].filter(Boolean).join(" ");
      // A notice for the case they have open, with a new date: offer to note it.
      const update = await paperUpdatesOpenCase(session, reading);
      if (update) draft = say("diary_confirm", update, true, { followUps: yesNoChips(session.lang) });
      // The CNR on the paper is used only if its court record has the paper's
      // names: one misread digit is someone else's real case.
      let cnrRead = reading.cnr ?? undefined;
      const onPaper = normalizeCnr(cnrRead ?? "");
      if (!draft && isValidCnr(onPaper) && (reading.petitioner || reading.respondent)) {
        const record = (await caseService.get(onPaper).catch(() => null))?.record;
        if (record && partiesAgree(reading, record) === false) {
          const pl = phraseLang(session.lang);
          paperNote = CNR_WORDS[session.lang].paperOtherCase(spokenCnr(onPaper), `${partyName(record.petitioners[0], pl)} – ${partyName(record.respondents[0], pl)}`);
          cnrRead = undefined;
          paperReading = { ...reading, cnr: undefined };
          // Their paper is their case: offer to add it as printed, rather than
          // look for other cases by these names and offer one of those.
          const keep = keepable(paperReading, null, "");
          if (keep) {
            session.pendingCnr = undefined;
            session.pendingKeep = { ...keep, nextDate: paperDate(paperReading), paper: true };
            session.stage = "keep_offer";
            draft = say("keep_offer", PHOTO_WORDS[session.lang].keepOffer(keepReadBack(keep, session.lang)), true, { followUps: yesNoChips(session.lang) });
          }
        }
      }
      if (!draft) understanding = {
        intent: cnrRead ? "provide_cnr" : "case_query",
        slots: { cnr: cnrRead, petitioner: reading.petitioner, respondent: reading.respondent, court: reading.court, district: reading.district },
        confidence: 0.9,
        by: "llm",
      };
    }
  } else if (input.audio) {
    const t0 = Date.now();
    if (input.audio.data.length > 3 * 1024 * 1024) throw new AppError("PAYLOAD_TOO_LARGE");
    const res = await speech.transcribe(input.audio, { lang: session.turnCount > 1 || session.langPinned ? session.lang : undefined, keywords: await keywordsFor(session) });
    timings.stt = Date.now() - t0;
    if (res) {
      text = res.value.text;
      providers.stt = res.provider;
      heardLang = res.value.lang;
      heardConfidence = res.value.confidence;
    } else if (!speech.serverSttAvailable()) {
      providers.stt = "none (key not set)";
    }
  } else if (input.source) {
    providers.stt = input.source === "browser" ? "browser" : input.source;
    if (input.source === "browser") heardConfidence = input.confidence;
  }

  // The mic opened by itself and heard only the room: say nothing, change nothing.
  const spoken = inputKind === "audio" || input.source === "browser";
  const noise = input.auto && spoken && !draft && !understanding ? noiseTranscript(text, heardConfidence) : null;
  if (noise) return quietTurn(session, text, noise, input, providers, timings, started);
  // What speech-to-text heard the language as counts only once it is a person speaking.
  if (heardLang && !session.langPinned) session.lang = heardLang;

  // "Has my lawyer sent anything?": answered from what their lawyers sent.
  if (!draft && !understanding && text.trim() && session.stage !== "adding" && asksLawyerNews(text)) {
    draft = say("follow_up", await lawyerNews(session.id, session.lang), false, { verbatim: true });
    providers.understand = "rules";
  }
  // Adding a case as told, before anything looks it up.
  if (!draft && !understanding && text.trim()) {
    const added = addingTurn(session, text);
    if (added && "draft" in added) {
      draft = added.draft;
      providers.understand = "rules";
    } else if (added) {
      understanding = added.understanding;
      providers.understand = "rules";
    }
  }

  // 2. Understand.
  if (!draft && !understanding) {
    if (text.replace(/[^\p{L}\p{N}\p{M}]/gu, "").length < 2) {
      session.failures += 1;
      draft = say("retry", session.failures >= 2 ? phrases(session.lang).retryPhoto : phrases(session.lang).retry, true);
    } else if (languageCommand(text) || startOverCommand(text)) {
      // Spoken commands: "Tamil mein bolo" switches (and keeps) the language;
      // "नया केस" starts over. Either way, greet afresh.
      startAfresh(session, languageCommand(text) ?? undefined);
      understanding = actionUnderstanding("reset", undefined);
      providers.understand = "rules";
    } else {
      session.failures = 0;
      // A CNR, "ok" or "yes" says nothing about the language: a Hindi
      // speaker who pastes a case number is still answered in Hindi. A short
      // "haan" or "ji" does say something, so it may switch to Hindi, never
      // to English.
      // Nor do two names ("Ram versus Shyam"): names are written the same in
      // every language, so the conversation's language stands.
      const tooShort = isLatin(text) && (text.trim().split(/\s+/).length < 3 || (Boolean(partiesFrom(text)) && recent(session).length > 0));
      if (!session.langPinned) {
        const detected = detectLang(text, session.lang);
        if (detected && !(tooShort && detected === "en")) session.lang = detected;
      }
      const t0 = Date.now();
      const rules = understandByRules(text, session.stage, session.lang);
      // What the rules know, they answer: no model call. A message they don't
      // know goes to the model (with the recent chat and the open case), which
      // understands it and drafts the reply. The rules answer alone when the
      // model is down, slow or out of its daily allowance.
      let fromLlm: (Conversed & { provider?: string }) | null = null;
      // Silent turns (the offline pack replays answers to cache them) keep
      // the app's own words: they would spend the daily model allowance.
      if (llm.available("understand") && !input.silent && !rulesMatched(rules, text, session)) {
        fromLlm = await llm
          .converse({ text, stage: session.stage, lang: session.lang, langPinned: session.langPinned, history: recent(session), facts: await openCaseFacts(session), examples: examplesFor(session.lang) })
          .catch(() => null);
        if (fromLlm?.lang && !session.langPinned && !/[ऀ-෿]/.test(text) && !tooShort) session.lang = fromLlm.lang;
        if (fromLlm) drafted = { reply: fromLlm.reply, guidance: fromLlm.guidance };
      }
      understanding = mergeModelFirst(rules, fromLlm);
      // No model answered and the rules only guessed a case search: the
      // meaning match may know better ("tum kya kar sakte ho" is a help question).
      let byMeaning = false;
      if (!fromLlm && rules.intent === "case_query" && rules.confidence < 0.5 && !input.silent && meaning.available()) {
        const m = await meaning.match(text).catch(() => null);
        if (m) {
          understanding = { ...rules, intent: m.intent, confidence: m.score, by: "rules" };
          byMeaning = true;
          const fb = ctx?.fallbacks?.find((f) => f.capability === "llm" && f.provider === null);
          if (fb) fb.provider = "meaning";
        }
      }
      // The model heard an update in a question ("agli tareekh kab hai?"):
      // a question is answered from the record, never saved as an update.
      if (understanding.intent === "update_case" && rules.intent !== "update_case" && asksSomething(text)) understanding = { ...understanding, intent: rules.intent };
      timings.understand = Date.now() - t0;
      providers.understand = fromLlm ? `${fromLlm.provider ?? "llm"} + rules` : byMeaning ? "meaning match + rules" : "rules";
      // Said loosely, understood by the model: "Tamil mein samjhao na",
      // "chhodo ye sab, dusra case". Same as the spoken commands above.
      // The model guesses a language when none was said ("bhasha badal do" →
      // English): only one named in their words counts, and not the one in use
      // ("mujhe Hindi nahi aati" names Hindi but does not ask for it): else ask.
      const asked = understanding.slots.language && understanding.slots.language !== session.lang && namesLanguage(text, understanding.slots.language) ? understanding.slots.language : undefined;
      if ((understanding.intent === "change_language" && asked && isLang(asked)) || understanding.intent === "start_over") {
        startAfresh(session, understanding.intent === "change_language" ? asked : undefined);
        understanding = actionUnderstanding("reset", undefined);
      }
    }
  }

  // 3. Decide and act.
  if (!draft && understanding) {
    // "No, not mine" to the case being confirmed: remembered, so it is not offered again.
    if (session.stage === "confirm" && session.pendingCnr && understanding.intent === "no") {
      session.rejected = [...(session.rejected ?? []).filter((c) => c !== session.pendingCnr), session.pendingCnr].slice(-10);
    }
    let decision = decide(session, understanding, text);
    // No case open, but they just sent a paper: answer from the paper.
    // (Or a question the rules don't know, which the model answers from the paper.)
    if (!photo && !session.lastCnr && paperFresh(session) && (decision.do === "no_case_yet" || (decision.do === "anything_else" && Boolean(drafted?.reply)))) decision = { do: "paper_answer" };
    if (decision.do !== "repeat" && !answersStage(session.stage, decision)) closeQuestion(session);
    draft = await execute(decision, session, understanding, text, timings, providers, input.channel);
    // Not in the court records, but enough to know it again: read it back
    // and ask before keeping it, whether it was said, typed or photographed
    // (a misheard name or a misread letter would be saved as their case).
    // A "no" goes on as the not-found flow (a second miss offers a volunteer).
    if (draft.kind === "not_found" || draft.kind === "assist_offer") {
      const told = paperReading ? keepable(paperReading, null, "") : keepable(null, understanding, text);
      if (told) {
        session.pendingKeep = paperReading ? { ...told, nextDate: paperDate(paperReading), paper: true } : told;
        session.stage = "keep_offer";
        draft = say("keep_offer", (paperReading ? PHOTO_WORDS : TALK)[session.lang].keepOffer(keepReadBack(told, session.lang)), true, { followUps: yesNoChips(session.lang) });
      }
    }
    // The reminder offer stands for one reply only: "yes" later means something else.
    if (draft.kind !== "answer" && session.stage === "remind_offer") session.stage = "idle";
    if (draft.kind !== "confirm_stop" && session.stage === "stop_offer") session.stage = "idle";
    if (draft.kind !== "confirm_phone" && session.stage === "confirm_phone") session.pendingPhone = undefined;
  }
  // The paper's CNR was someone else's case: said first, then the rest of the reply.
  if (paperNote && draft) draft = { ...draft, text: `${paperNote} ${draft.text}` };
  // "This was on your photo" only matters while "is this your case?" is open:
  // a later "no" (to legal help, say) is a plain no.
  if (session.stage !== "confirm") session.confirmFromPhoto = undefined;
  const fixed = draft ?? say("retry", phrases(session.lang).retry, true);
  // The words: the model says what the app decided (reply-words.ts).
  const tw = Date.now();
  const words = input.silent || fixed.verbatim ? { text: fixed.text, by: "template" as const } : await wordsFor(fixed, {
    lang: session.lang,
    langPinned: session.langPinned,
    // A photo's text was read off the paper, not said: it is not the person's words.
    message: photo ? "" : text,
    history: recent(session),
    drafted,
    facts: await openCaseFacts(session),
    // Reading a photo is not conversation time: its reply may still be worded.
    spentMs: photo ? 0 : (timings.understand ?? 0),
  });
  if (words.by === "model") {
    timings.compose = Date.now() - tw;
    providers.compose = providers.compose ?? "llm";
  }
  // The general-advice note goes under the reply, small, not in it. A call
  // has no screen: it is spoken there, as part of the reply.
  const parted = input.channel === "voice" ? { text: words.text } : splitNote(words.text);
  const final: Draft = { ...fixed, text: parted.text, ...(parted.note ? { footnote: parted.note } : {}), ...(words.guardReasons ? { guardReasons: words.guardReasons } : {}) };

  // 4. Speak, but on the web and Telegram only when spoken to: a typed
  // message or a tap gets text (and a Listen button), so no paid clip is made
  // for it. A clip already stored (a fixed phrase) is free and still plays on
  // the web. WhatsApp keeps its voice notes; a call speaks for itself.
  const t0 = Date.now();
  const rule = input.channel === "web" ? config.voiceReplies.web : input.channel === "telegram" ? config.voiceReplies.telegram : "always";
  const spokenTo = inputKind === "audio" || input.source === "browser";
  const speakNow = !input.silent && input.channel !== "voice" && (rule === "always" || (rule === "when_spoken" && spokenTo));
  // On a call, the phone service speaks the reply itself (with its own closing
  // line); synthesizing it here too would double the wait.
  const parts = speakNow && input.speakInParts && speech.serverTtsAvailable() ? splitForSpeech(final.text) : null;
  // Started now, not awaited: the caller picks it up with the same words.
  if (parts) void speech.synthesize(parts[1], session.lang).catch(() => null);
  const audio = speakNow
    ? await speech.synthesize(parts?.[0] ?? final.text, session.lang).catch((err) => {
        logger.warn("tts failed", { err });
        return null;
      })
    : !input.silent && input.channel === "web"
      ? await speech.cached(final.text, session.lang).catch(() => null)
      : null;
  const quiet = !speakNow && !audio && !input.silent && (input.channel === "web" || input.channel === "telegram");
  if (audio) {
    timings.tts = Date.now() - t0;
    providers.tts = audio.provider;
  }
  timings.total = Date.now() - started;

  session.lastReply = final.text;
  if (!input.silent) {
    remember(session, "person", text);
    remember(session, "tareekh", final.text);
  }
  await sessions.save(session);

  const result: TurnResult = {
    ...final,
    lang: session.lang,
    transcript: inputKind === "audio" || inputKind === "image" ? text || undefined : undefined,
    // A photo's answer is read aloud on the web in the browser's own voice (free):
    // whoever sends a photo of a paper may not read it well.
    speech: audio
      ? { engine: "server", url: audio.url, provider: audio.provider, ...(parts ? { restText: parts[1] } : {}) }
      : quiet && !(inputKind === "image" && input.channel === "web")
        ? { engine: "on_request" }
        : { engine: "browser" },
    meta: {
      requestId: input.requestId,
      understoodBy: understanding?.by ?? "none",
      groundedBy: final.groundedBy,
      guardReasons: final.guardReasons,
      providers,
      timings,
      ...(ctx?.fallbacks?.length ? { fallbacks: ctx.fallbacks } : {}),
    },
  };
  delete (result as Partial<Draft>).groundedBy;
  delete (result as Partial<Draft>).guardReasons;

  if (!input.silent) try {
    await turns.add({
      sessionId: hashSession(session.id),
      channel: input.channel,
      inputKind,
      transcript: text || (input.action ? `[${input.action}]` : undefined),
      lang: session.lang,
      intent: understanding?.intent,
      understoodBy: understanding?.by,
      replyKind: result.kind,
      replyText: result.footnote ? `${result.text}\n* ${result.footnote}` : result.text,
      cnr: result.card?.cnr ?? result.confirm?.cnr ?? session.pendingCnr,
      groundedBy: result.meta.groundedBy,
      providers,
      timings,
      requestId: input.requestId,
    });
  } catch (err) {
    logger.warn("could not log turn", { err });
  }
  logger.info("turn", { kind: result.kind, lang: result.lang, intent: understanding?.intent, by: understanding?.by, ms: timings.total, channel: input.channel });
  return result;
}

/**
 * A turn the mic opened by itself that heard no one: nothing is said, saved
 * or counted. The session isn't written, so its failures, language and
 * question stay as they were.
 */
function quietTurn(session: Session, text: string, reason: NoiseReason, input: TurnInput, providers: TurnProviders, timings: TurnTimings, started: number): TurnResult {
  timings.total = Date.now() - started;
  logger.info("turn dropped as noise", { reason, channel: input.channel, ms: timings.total });
  return {
    kind: "silent",
    lang: session.lang,
    text: "",
    transcript: text || undefined,
    speech: { engine: "browser" },
    expectsReply: false,
    meta: { requestId: input.requestId, understoodBy: "none", providers, timings },
  };
}

/** The greeting shown and spoken when the app opens. */
export async function greeting(lang: Lang): Promise<{ lang: Lang; text: string; speech: TurnResult["speech"] }> {
  const text = phrases(lang).greet;
  const audio = await speech.synthesize(text, lang).catch(() => null);
  return { lang, text, speech: audio ? { engine: "server", url: audio.url, provider: audio.provider } : { engine: "browser" } };
}
