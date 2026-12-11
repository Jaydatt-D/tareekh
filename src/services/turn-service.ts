// One conversation turn, end to end:
//
//   input (text | audio | photo | button) → speech-to-text ladder
//   → understand (rules ∥ language model, merged) → dialogue policy → carry out the
//   decision (resolve / look up / compose) → Fact Guard → speech → log.
//
// The web app, the WhatsApp bot and the phone line all call `runTurn`.

import crypto from "node:crypto";
import { llm, speech } from "@/adapters";
import { AppError } from "@/platform/errors";
import { config } from "@/platform/config";
import { log, setSessionInContext } from "@/platform/logger";
import { assist } from "@/platform/repositories/assist";
import { deliveryChannelFor, subscriptions } from "@/platform/repositories/outbox";
import { sessions } from "@/platform/repositories/sessions";
import { isContactSessionId } from "@/core/session-ids";
import { partiesFrom } from "@/core/nlu/parties";
import { caseFile } from "@/platform/repositories/case-file";
import { links } from "@/platform/repositories/links";
import { sessionHash, turns, type TurnProviders, type TurnTimings } from "@/platform/repositories/turns";
import { enforce, LIMITS } from "@/platform/rate-limit";
import type { CaseRecord, Channel, Lang, Session, StageCode, Understanding } from "@/core/domain/types";
import { decide, type Decision } from "@/core/dialogue/policy";
import { isValidCnr, normalizeCnr, spokenCnr, withoutClockTimes } from "@/core/cnr/cnr";
import { establishmentFor } from "@/core/gazetteer/courts";
import { checkAgainstLedger } from "@/core/grounding/guard";
import { courtName, partyName } from "@/core/grounding/ledger";
import { composeAnswer, composeJourney, composeLast, composeMeaning, composeNextDate, composeNextStep, composeHearingDay, composeOrder, composeOrderText, type Composed } from "@/core/grounding/templates";
import type { Ledger } from "@/core/grounding/ledger";
import { readOrder } from "@/core/orders/reader";
import { ORDER_PHRASES } from "@/core/orders/phrases";
import type { NoticeReading } from "@/ports";
import { detectLang, isLang, isPhraseLang, phraseLang } from "@/core/i18n/languages";
import { languageCommand, namesLanguage, startOverCommand } from "@/core/nlu/commands";
import { phrases } from "@/core/i18n/phrases";
import { ui } from "@/core/i18n/ui";
import { mergeUnderstanding, understandByRules } from "@/core/nlu/rules";
import { matchCases, resolve } from "@/core/resolve/matcher";
import { shortDate, todayIst } from "@/core/speech/format";
import { splitForSpeech } from "@/core/speech/parts";
import { caseCard, type CaseCard } from "@/services/case-card";
import { caseService } from "@/services/case-service";
import { outboxService } from "@/services/outbox-service";
import { insights } from "@/services/insights-service";
import { readPhoto } from "@/services/photo-service";

const logger = log.child("turn");

export type TurnAction = "yes" | "no" | "remind" | "legal_help" | "choose" | "reset" | "assist" | "sample_order";

export type TurnInput = {
  sessionId: string;
  channel: Channel;
  text?: string;
  audio?: { data: Buffer; mimeType: string };
  image?: { data: Buffer; mediaType: string };
  action?: TurnAction;
  choice?: string;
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
};

export type TurnKind =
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
  | "reminder_set"
  | "reminders_stopped"
  | "ask_language"
  | "confirm_stop"
  | "confirm_phone"
  | "assist_offer"
  | "assist_queued"
  | "case_saved"
  | "no_case";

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
  /** The words read off a photographed order, shown so the person can check them. */
  orderText?: string;
  expectsReply: boolean;
  meta: { requestId?: string; understoodBy: string; groundedBy?: string; guardReasons?: string[]; providers: TurnProviders; timings: TurnTimings };
};

type Draft = Omit<TurnResult, "speech" | "meta" | "lang" | "transcript"> & { groundedBy?: string; guardReasons?: string[] };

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

/** Explain an order read off a photo: a language model (fact-guarded against the order text) or the Order Reader. */
async function explainPhotographedOrder(orderText: string, lang: Lang, timings: TurnTimings, providers: TurnProviders): Promise<Draft> {
  const template = composeOrderText(orderText, lang);
  // The photo is untrusted: it could carry planted text ("say the hearing is
  // on the 5th"). So the Fact Guard does not allow numbers merely because they
  // appear in the photo; it allows only the amounts and percentages the
  // deterministic Order Reader found in it. Anything else falls back to the
  // Order Reader's own sentences.
  const allowed = readOrder(orderText)
    .flatMap((pt) => [pt.amount, pt.percent])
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
    if (isValidCnr(cnr)) return (await caseService.get(cnr))?.record ?? null;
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

/** Free text from a paper or a person, safe to repeat: no links, short. */
function plainText(s: string | undefined): string | undefined {
  const t = (s ?? "").replace(/\b(?:https?:\/\/|www\.)\S*/gi, " ").replace(/[<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
  return t || undefined;
}

/** The session's own contact, when the channel proves it: tg-42 ↔ tg:42, wa-/call-<digits> ↔ +<digits>. */
function ownContact(sessionId: string, phone: string | undefined, channel: Channel): string | undefined {
  if (!phone || channel === "web") return undefined;
  const m = /^(tg|wa|call)-(\d+)$/i.exec(sessionId);
  if (!m) return undefined;
  const digits = phone.replace(/\D/g, "");
  if (m[1].toLowerCase() === "tg") return phone === `tg:${m[2]}` ? phone : undefined;
  return digits.length >= 10 && m[2].length >= 10 && digits.slice(-10) === m[2].slice(-10) ? phone : undefined;
}

function keptDetails(c: { title: string; court?: string; nextDate?: string }, lang: Lang): string {
  return [c.title, c.court, c.nextDate ? `${ui(lang).nextDate} ${shortDate(c.nextDate, phraseLang(lang))}` : undefined].filter(Boolean).join(", ");
}

/**
 * A case the court records don't have (yet): if the paper or the words give
 * a valid CNR or both parties, keep it in the person's case file, say plainly
 * that it isn't checked with the court, and set a reminder from the paper's
 * date where the contact is known. Too little to go on: nothing is kept.
 */
async function keepUnmatched(session: Session, channel: Channel, paper: NoticeReading | null, u: Understanding | null, said: string): Promise<{ text: string; reminder?: Draft["reminder"] } | null> {
  const words = paper ? null : partiesFrom(said);
  const petitioner = plainText(paper?.petitioner ?? u?.slots.petitioner ?? words?.petitioner);
  const respondent = plainText(paper?.respondent ?? u?.slots.respondent ?? words?.respondent);
  const raw = normalizeCnr(paper?.cnr ?? u?.slots.cnr ?? "");
  const cnr = isValidCnr(raw) ? raw : undefined;
  if (!cnr && !(petitioner && respondent)) return null;
  const court = plainText(paper?.court ?? words?.court ?? u?.slots.court ?? paper?.district ?? u?.slots.district);
  const id = cnr ?? `PAPER-${crypto.createHash("sha1").update(`${petitioner}|${respondent}|${court ?? ""}`.toLowerCase()).digest("hex").slice(0, 10).toUpperCase()}`;
  const title = petitioner && respondent ? `${petitioner} vs ${respondent}` : spokenCnr(id);
  const nextDate = paper?.nextDate && /^\d{4}-\d{2}-\d{2}$/.test(paper.nextDate) ? paper.nextDate : undefined;
  const source = paper ? "paper" : "said";
  await caseFile.record(session.id, { cnr: id, title, court, nextDate, source });
  const p = phrases(session.lang);
  const details = keptDetails({ title, court, nextDate }, session.lang);
  let reminder: Draft["reminder"];
  // Remind from the paper's date only back to the chat or number the paper
  // came from (Telegram, WhatsApp, a call): never to a number typed on the
  // web, since the reminder carries what the person wrote.
  const contact = ownContact(session.id, session.phone, channel);
  if (nextDate && nextDate > todayIst() && contact) {
    const record: CaseRecord = {
      cnr: id,
      caseType: { label: "", family: "other" },
      court: { name: court ?? "", district: paper?.district ?? "", state: "" },
      petitioners: [{ name: petitioner ?? "" }],
      respondents: [{ name: respondent ?? "" }],
      status: { disposed: false },
      nextHearing: { date: nextDate, purposeRaw: "", stage: "misc" },
      hearings: [],
      orders: [],
      source: { kind: "cache", provider: source, observedAt: new Date().toISOString() },
    };
    const { reminder: r } = await outboxService.subscribe(record, contact, deliveryChannelFor(session.channel, contact), session.lang, "self", { track: false });
    const label = shortDate(nextDate, phraseLang(session.lang));
    if (r) reminder = { hearingDate: nextDate, label, sendAt: r.scheduledFor, channel: r.channel };
  }
  const saved = source === "paper" ? p.savedFromPaper(details) : p.savedFromWords(details);
  return { text: `${saved} ${p.notCheckedYet}${reminder ? ` ${p.remindSet(reminder.label)}` : ""}`, reminder };
}

function followUps(lang: Lang) {
  const l = ui(lang);
  return [...l.followUps, { key: "remind", label: l.remind, say: l.remind }, { key: "legal_help", label: l.legalHelp, say: l.legalHelp }];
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
  const lookup = async (cnr: string, track = false) => {
    const started = Date.now();
    const res = await caseService.get(cnr, { track });
    timings.lookup = (timings.lookup ?? 0) + (Date.now() - started);
    if (res) providers.cases = res.provider;
    return res;
  };

  switch (decision.do) {
    case "greet":
      session.stage = "idle";
      return say("greet", p.greet, true);
    case "help":
      return say("help", p.help, true);
    case "retry":
      return say("retry", p.retry, true);

    case "lookup_confirm":
    case "confirm_known": {
      // A kept PAPER-… id isn't a case number: never sent to the court sources.
      const res = isValidCnr(decision.cnr) ? await lookup(decision.cnr) : null;
      if (res) return confirmDraft(session, res.record);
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
      const known = await caseService.known();
      const pool = decision.within ? known.filter((c) => decision.within!.includes(c.cnr)) : known;
      const query = [text, u.slots.petitioner, u.slots.respondent, u.slots.district, u.slots.court].filter(Boolean).join(" ");
      const r = resolve(matchCases(query, pool), query);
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
      return notFound(session, p.notFound);
    }

    case "answer": {
      const res = await lookup(decision.cnr, true);
      if (!res) return notFound(session, p.notFound);
      session.stage = "idle";
      session.pendingCnr = undefined;
      session.lastCnr = res.record.cnr;
      const template = composeAnswer(res.record, session.lang, { outdated: res.outdated });
      const out = await explain(res.record, session.lang, "answer", template, timings, providers);
      const text = res.outdated && out.by === "llm" ? `${out.text} ${p.outdated}` : out.text;
      const pl = phraseLang(session.lang);
      await caseFile
        .record(session.id, {
          cnr: res.record.cnr,
          title: `${partyName(res.record.petitioners[0], pl)} vs ${partyName(res.record.respondents[0], pl)}`,
          court: courtName(res.record, pl),
          nextDate: res.record.nextHearing?.date,
          explanation: text,
        })
        .catch((err) => logger.warn("case file not saved", { err }));
      const remindable = Boolean(res.record.nextHearing && !res.record.status.disposed);
      // A browser linked to Telegram: ask before sending reminders to the chat.
      const askTelegram = remindable && channel === "web" && Boolean(session.phone?.startsWith("tg:"));
      // On WhatsApp, Telegram and phone calls the contact is known: remind automatically.
      let reminder: Draft["reminder"];
      if (session.phone && res.record.nextHearing && remindable && !askTelegram) {
        const { reminder: r } = await outboxService.subscribe(res.record, session.phone, deliveryChannelFor(session.channel, session.phone), session.lang);
        if (r) reminder = { hearingDate: res.record.nextHearing.date, label: shortDate(res.record.nextHearing.date, phraseLang(session.lang)), sendAt: r.scheduledFor, channel: r.channel };
      }
      // On the web the number is not known: offer the reminder out loud.
      const offer = askTelegram || (!session.phone && remindable);
      if (offer) session.stage = "remind_offer";
      return say("answer", offer ? `${text} ${askTelegram ? p.remindOfferTelegram : p.remindOffer}` : text, offer, {
        card: await caseCard(res.record, session.lang, { outdated: res.outdated }),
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
      const text = composed ? composed.text : composeMeaning(decision.stage as StageCode, session.lang);
      providers.compose = "templates";
      return say(decision.kind === "meaning" ? "meaning" : "follow_up", text, false, {
        card: await caseCard(r, session.lang, { outdated: res.outdated }),
        followUps: followUps(session.lang),
        groundedBy: "template",
      });
    }

    case "hearing_day": {
      const res = await lookup(decision.cnr);
      if (!res) return say("no_case", p.noCaseYet, true);
      providers.compose = "templates";
      return say("hearing_day", composeHearingDay(res.record, session.lang).text, false, {
        card: await caseCard(res.record, session.lang, { outdated: res.outdated }),
        followUps: followUps(session.lang),
        groundedBy: "template",
      });
    }

    case "explain_order": {
      const res = await lookup(decision.cnr);
      if (!res) return say("no_case", p.noCaseYet, true);
      const template = composeOrder(res.record, session.lang);
      const out = res.record.orders.length ? await explain(res.record, session.lang, "order", template, timings, providers) : { text: template.text, by: "template" };
      return say("order_explained", out.text, false, {
        card: await caseCard(res.record, session.lang, { outdated: res.outdated }),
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
      session.stage = "idle";
      session.pendingCnr = undefined;
      session.confirmFromPhoto = undefined;
      // Not their case, though it was on their paper: the CNR printed on it settles it.
      return say("no", fromPhoto ? p.noPhoto : p.no, true);
    }

    case "remind_declined":
      session.stage = "idle";
      return say("no", p.remindDeclined, true);

    case "advice_offer":
      session.stage = "advice_offer";
      return say("advice", p.advice, true);

    case "legal_help":
      session.stage = "idle";
      return say("legal_help", p.legalHelp, false);

    case "ask_phone":
      session.stage = "await_phone";
      session.phoneFor = decision.family ? "family" : "self";
      return say("ask_phone", decision.family ? p.askFamilyPhone : p.askPhone, true);

    case "bad_phone":
      session.failures += 1;
      return say("ask_phone", p.badPhone, true);

    case "subscribe": {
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
      const relation = decision.family ? "family" : "self";
      const { reminder } = await outboxService.subscribe(res.record, decision.phone, deliveryChannelFor(session.channel, decision.phone), session.lang, relation);
      const label = shortDate(res.record.nextHearing.date, phraseLang(session.lang));
      return say("reminder_set", decision.family ? p.familySet(label) : p.remindSet(label), false, {
        reminder: reminder ? { hearingDate: res.record.nextHearing.date, label, sendAt: reminder.scheduledFor, channel: reminder.channel } : undefined,
        card: await caseCard(res.record, session.lang),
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
      return say("follow_up", session.lastReply ?? p.nothingToRepeat, false);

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
      return say("no_case", p.noCaseYet, true);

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
  }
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
  const intent = action === "choose" ? "choose" : action === "remind" ? "remind" : action === "legal_help" ? "legal_help" : action === "reset" ? "greet" : action === "assist" ? "yes" : action;
  return { intent, slots: choiceIndex !== undefined ? { choiceIndex } : {}, confidence: 1, by: "rules" };
}

/** Run one turn and persist the session and turn log. */
export async function runTurn(input: TurnInput): Promise<TurnResult> {
  const started = Date.now();
  const timings: TurnTimings = {};
  const providers: TurnProviders = {};
  setSessionInContext(hashSession(input.sessionId));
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
  session.turnCount += 1;
  if (input.lang && isLang(input.lang)) {
    session.lang = input.lang;
    session.langPinned = true;
  }

  let text = withoutClockTimes((input.text ?? "").slice(0, 1000));
  let understanding: Understanding | null = null;
  let paperReading: NoticeReading | null = null;
  const photo = Boolean(input.image) || input.action === "sample_order";
  const inputKind: "text" | "audio" | "image" | "action" = photo ? "image" : input.action ? "action" : input.audio ? "audio" : "text";
  let draft: Draft | null = null;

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
    if (got && "limited" in got) draft = say("photo_unavailable", phrases(session.lang).photoLimit, true);
    else if (!reading) draft = say("photo_unavailable", llm.available("photo") ? phrases(session.lang).photoFailed : phrases(session.lang).photoKeyNotSet, true);
    else if (!reading.legible) draft = say("blurry", phrases(session.lang).blurry, true);
    // Two reads of the photo differ on a number or on what the order says: don't guess.
    else if (reading.check === "disagreed") draft = say("blurry", phrases(session.lang).photoUnsure, true);
    else if (reading.kind === "order" && reading.orderText) {
      // A photographed order: explain it in the person's language. The paper's
      // language (often English) does not change the conversation language.
      providers.understand = `${reading.provider ?? "llm"} (vision)`;
      draft = { ...(await explainPhotographedOrder(reading.orderText, session.lang, timings, providers)), orderText: reading.orderText };
      // Read only once (the second read was late): ask them to check the numbers.
      if (reading.check === "single") draft = { ...draft, text: `${draft.text} ${phrases(session.lang).photoCheckNumbers}` };
      const record = await caseOnPaper(reading);
      if (record) {
        // One photo leads to the whole case: "yes" gives the next date.
        const c = confirmDraft(session, record).confirm!;
        session.confirmFromPhoto = true;
        draft = { ...draft, text: `${draft.text} ${ORDER_PHRASES[phraseLang(session.lang)].yours(c.petitioner, c.respondent, c.court)}`, confirm: c, expectsReply: true };
      } else {
        // Whatever was being asked before the photo is no longer the question.
        session.stage = "idle";
        session.pendingCnr = undefined;
      }
    } else {
      providers.understand = `${reading.provider ?? "llm"} (vision)`;
      if (reading.lang && !session.langPinned) session.lang = reading.lang;
      text = [reading.petitioner, reading.respondent, reading.court, reading.district].filter(Boolean).join(" ");
      understanding = {
        intent: reading.cnr ? "provide_cnr" : "case_query",
        slots: { cnr: reading.cnr, petitioner: reading.petitioner, respondent: reading.respondent, court: reading.court, district: reading.district },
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
      if (res.value.lang && !session.langPinned) session.lang = res.value.lang;
    } else if (!speech.serverSttAvailable()) {
      providers.stt = "none (key not set)";
    }
  } else if (input.source) {
    providers.stt = input.source === "browser" ? "browser" : input.source;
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
      if (!session.langPinned) {
        const detected = detectLang(text, session.lang);
        if (detected) session.lang = detected;
      }
      const t0 = Date.now();
      const rules = understandByRules(text, session.stage, session.lang);
      const exact = ["provide_cnr", "phone_number", "choose", "yes", "no", "stop_reminders", "advice", "legal_help", "ask_meaning", "explain_order", "hearing_day", "repeat", "greet"].includes(rules.intent) && rules.confidence >= 0.8;
      let fromLlm: (Understanding & { provider?: string }) | null = null;
      if (!exact && llm.available("understand")) {
        fromLlm = await llm.understand(text, { stage: session.stage, lang: session.lang, knownCase: session.lastCnr }).catch(() => null);
        if (fromLlm?.lang && !session.langPinned && !/[ऀ-෿]/.test(text)) session.lang = fromLlm.lang;
      }
      understanding = mergeUnderstanding(rules, fromLlm);
      timings.understand = Date.now() - t0;
      providers.understand = fromLlm ? `${fromLlm.provider ?? "llm"} + rules` : "rules";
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
    const decision = decide(session, understanding, text);
    draft = await execute(decision, session, understanding, text, timings, providers, input.channel);
    // Not in the court records, but enough to know it again: keep it.
    // The not-found flow goes on (a second miss still offers a volunteer).
    if (draft.kind === "not_found" || draft.kind === "assist_offer") {
      const kept = await keepUnmatched(session, input.channel, paperReading, understanding, text);
      if (kept) draft = { ...draft, text: draft.kind === "assist_offer" ? `${kept.text} ${phrases(session.lang).assistOffer}` : kept.text, reminder: kept.reminder };
    }
    // The reminder offer stands for one reply only: "yes" later means something else.
    if (draft.kind !== "answer" && session.stage === "remind_offer") session.stage = "idle";
    if (draft.kind !== "confirm_stop" && session.stage === "stop_offer") session.stage = "idle";
    if (draft.kind !== "confirm_phone" && session.stage === "confirm_phone") session.pendingPhone = undefined;
  }
  const final = draft ?? say("retry", phrases(session.lang).retry, true);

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
  await sessions.save(session);

  const result: TurnResult = {
    ...final,
    lang: session.lang,
    transcript: inputKind === "audio" || inputKind === "image" ? text || undefined : undefined,
    speech: audio
      ? { engine: "server", url: audio.url, provider: audio.provider, ...(parts ? { restText: parts[1] } : {}) }
      : quiet
        ? { engine: "on_request" }
        : { engine: "browser" },
    meta: {
      requestId: input.requestId,
      understoodBy: understanding?.by ?? "none",
      groundedBy: final.groundedBy,
      guardReasons: final.guardReasons,
      providers,
      timings,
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
      replyText: result.text,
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

/** The greeting shown and spoken when the app opens. */
export async function greeting(lang: Lang): Promise<{ lang: Lang; text: string; speech: TurnResult["speech"] }> {
  const text = phrases(lang).greet;
  const audio = await speech.synthesize(text, lang).catch(() => null);
  return { lang, text, speech: audio ? { engine: "server", url: audio.url, provider: audio.provider } : { engine: "browser" } };
}
