// The dialogue policy: given where the conversation is and what the person
// meant, decide what Tareekh does next. Pure: no I/O, so every branch is
// unit-tested. The turn service carries the decision out (looks up the case,
// composes the reply, speaks it).

import type { CaseFact, Session, StageCode, Understanding } from "@/core/domain/types";
import { completeCnr } from "@/core/cnr/cnr";
import { answersUpdate } from "@/core/diary/parse";
import { asksWhy, termAsked } from "@/core/nlu/rules";
import { asksAboutDate, asksFindCase } from "@/core/nlu/asks";
import type { RuleTopic } from "@/core/rules/topics";

export type FollowUp = "next_date" | "last" | "next_step" | "journey" | "meaning";

/** How long a photographed paper is remembered for questions about it. */
export const PAPER_HOURS = 6;

/** The paper they photographed in the last few hours, if any. */
export function paperFresh(session: Session, now = Date.now()): Session["paper"] | undefined {
  const p = session.paper;
  return p && now - Date.parse(p.at) < PAPER_HOURS * 3_600_000 ? p : undefined;
}

export type Decision =
  | { do: "greet" }
  | { do: "help" }
  | { do: "retry" }
  | { do: "lookup_confirm"; cnr: string }
  | { do: "confirm_known"; cnr: string }
  | { do: "resolve"; query: string; within?: string[] }
  | { do: "answer"; cnr: string }
  | { do: "follow_up"; cnr: string; kind: FollowUp; stage?: StageCode }
  | { do: "meaning"; stage: StageCode }
  | { do: "explain_order"; cnr: string }
  | { do: "hearing_day"; cnr: string }
  | { do: "ask_rest_of_cnr"; partial: string }
  | { do: "say_no" }
  | { do: "remind_declined" }
  | { do: "advice_offer" }
  /** "What should I do?": practical advice, from the model or the templates (with the note). */
  | { do: "guidance" }
  | { do: "legal_help" }
  | { do: "ask_phone"; family?: boolean }
  | { do: "bad_phone" }
  | { do: "subscribe"; cnr: string; phone: string; family?: boolean; confirmed?: boolean }
  | { do: "assist_offer" }
  | { do: "assist_create" }
  /** A volunteer lawyer for them: queued now, or once a number to call is known. */
  | { do: "lawyer_queue"; phone?: string }
  | { do: "lawyer_bad_phone" }
  | { do: "repeat" }
  | { do: "history" }
  | { do: "no_case_yet" }
  /** "What is my case about / why": from the record, and their own words. */
  | { do: "case_about"; cnr: string; why: boolean }
  /** "Explain my order" right after a photographed order: that order. */
  | { do: "explain_paper" }
  /** A question with no case open, about the paper they just sent. */
  | { do: "paper_answer" }
  | { do: "stop_reminders" }
  | { do: "confirm_stop" }
  | { do: "stop_kept" }
  | { do: "ask_language" }
  /** Read back a case update the person told us, and ask before saving it. */
  | { do: "diary_draft"; cnr: string }
  | { do: "diary_save"; cnr: string }
  | { do: "diary_dropped" }
  /** A general rule, answered with hand-written words. */
  | { do: "rule"; topic: RuleTopic }
  /** "Ok", "thank you": nothing to look up. */
  | { do: "anything_else" }
  /** A legal word Tareekh has no plain meaning for. */
  | { do: "meaning_unknown" }
  /** A fact from the open case's record: the judge, lawyers, court number... */
  | { do: "fact"; cnr: string; fact: CaseFact }
  /** "Who are you", "who built you". */
  | { do: "about" }
  /** "How do I find my case / my CNR": where the CNR is printed, a photo, names, a volunteer. */
  | { do: "find_case_help" }
  /**
   * "Search by name": the hook for a party-name search (eCourts). Until one
   * is wired in, the turn service searches the cases it knows by name.
   */
  | { do: "find_by_name"; query: string }
  /** "Save the case as you told me?": answered yes. */
  | { do: "keep_save" }
  | { do: "keep_dropped" };

const FOLLOW_UPS: Partial<Record<Understanding["intent"], FollowUp>> = {
  ask_next_date: "next_date",
  ask_last: "last",
  ask_next_step: "next_step",
  ask_journey: "journey",
  ask_meaning: "meaning",
};

/** Has the person said something beyond a bare yes/no (a correction, names)? */
function carriesDetails(u: Understanding, text: string): boolean {
  const s = u.slots;
  return Boolean(s.cnr || s.petitioner || s.respondent || s.district) || text.trim().split(/\s+/).length > 3;
}

function remind(session: Session, u: Understanding): Decision {
  if (!session.lastCnr) return { do: "no_case_yet" };
  // For a family member: their number, said now or asked for next. Never
  // fall back to the person's own saved number.
  if (u.slots.forFamily) return u.slots.phone ? { do: "subscribe", cnr: session.lastCnr, phone: u.slots.phone, family: true } : { do: "ask_phone", family: true };
  if (u.slots.phone) return { do: "subscribe", cnr: session.lastCnr, phone: u.slots.phone };
  if (session.phone) return { do: "subscribe", cnr: session.lastCnr, phone: session.phone };
  return { do: "ask_phone" };
}

export function decide(session: Session, u: Understanding, text: string): Decision {
  const { stage } = session;

  // 1. Answers to the question Tareekh just asked.
  if (stage === "await_phone") {
    if (u.slots.phone && session.lastCnr) return { do: "subscribe", cnr: session.lastCnr, phone: u.slots.phone, family: session.phoneFor === "family" };
    // "Nahi, rehne do": no reminder after all.
    if (u.intent === "no") return { do: "remind_declined" };
    // Digits that are not a whole number yet ask again; any other clear
    // request means the person moved on: handled below as usual.
    if (u.intent === "phone_number" || u.intent === "other" || (u.intent === "case_query" && /\d{3,}/.test(text.replace(/\s/g, "")) && !u.slots.petitioner && !u.slots.respondent)) {
      return { do: "bad_phone" };
    }
  }

  // "Reminders will go to 98765 43210. Right?"
  if (stage === "confirm_phone" && session.pendingPhone && session.lastCnr) {
    const family = session.phoneFor === "family";
    if (u.slots.phone && u.slots.phone !== session.pendingPhone) return { do: "subscribe", cnr: session.lastCnr, phone: u.slots.phone, family };
    if (u.intent === "yes") return { do: "subscribe", cnr: session.lastCnr, phone: session.pendingPhone, family, confirmed: true };
    if (u.intent === "no") return { do: "ask_phone", family };
  }

  // Only a reply that is the rest of the number continues it: "pichhli baar
  // kya hua bata do" is a question (its "do" is not a 2).
  if (stage === "await_cnr_rest" && session.partialCnr && (u.intent === "provide_cnr" || u.intent === "case_query" || u.intent === "other" || u.intent === "phone_number")) {
    const parsed = completeCnr(session.partialCnr, text);
    if (parsed.cnr) return { do: "lookup_confirm", cnr: parsed.cnr };
    if (parsed.partial && parsed.partial.length > session.partialCnr.length) return { do: "ask_rest_of_cnr", partial: parsed.partial };
  }

  if (stage === "confirm" && session.pendingCnr) {
    if (u.intent === "yes") return { do: "answer", cnr: session.pendingCnr };
    if (u.intent === "no") return carriesDetails(u, text) ? { do: "resolve", query: text } : { do: "say_no" };
  }

  if (stage === "choose" && session.candidates?.length) {
    if (u.intent === "choose" && u.slots.choiceIndex !== undefined && session.candidates[u.slots.choiceIndex]) {
      return { do: "confirm_known", cnr: session.candidates[u.slots.choiceIndex] };
    }
    if (u.intent === "case_query") return { do: "resolve", query: text, within: session.candidates };
  }

  if (stage === "advice_offer") {
    if (u.intent === "yes") return { do: "legal_help" };
    if (u.intent === "no") return { do: "say_no" };
  }

  if (stage === "remind_offer" && session.lastCnr) {
    if (u.intent === "yes") return remind(session, u);
    if (u.intent === "no") return { do: "remind_declined" };
  }

  if (stage === "stop_offer") {
    if (u.intent === "yes" || u.intent === "stop_reminders") return { do: "stop_reminders" };
    if (u.intent === "no") return { do: "stop_kept" };
  }

  // "Tell me what happened and the next date": the reply is the update, unless it asks something.
  if (stage === "diary_ask" && session.lastCnr) {
    if (u.intent === "no") return { do: "diary_dropped" };
    if (u.intent === "update_case" || answersUpdate(text)) return { do: "diary_draft", cnr: session.lastCnr };
  }

  // "I'll note: evidence today, next date 15 January. Save it?"
  if (stage === "diary_offer" && session.pendingDiary && session.lastCnr) {
    if (u.intent === "yes") return { do: "diary_save", cnr: session.lastCnr };
    if (u.intent === "no") return { do: "diary_dropped" };
    if (u.intent === "update_case") return { do: "diary_draft", cnr: session.lastCnr };
  }

  // "Shall I ask a volunteer lawyer to contact you?"
  if (stage === "lawyer_offer") {
    if (u.intent === "yes") return { do: "lawyer_queue" };
    if (u.intent === "no") return { do: "say_no" };
  }
  // "Which number can the lawyer call?"
  if (stage === "lawyer_phone") {
    if (u.slots.phone) return { do: "lawyer_queue", phone: u.slots.phone };
    if (u.intent === "no") return { do: "say_no" };
    if (u.intent === "phone_number" || /\d{4}/.test(text)) return { do: "lawyer_bad_phone" };
  }

  if (stage === "assist_offer") {
    if (u.intent === "yes") return { do: "assist_create" };
    if (u.intent === "no") return { do: "say_no" };
  }

  // "I couldn't find it. Save it as you told me?"
  if (stage === "keep_offer" && session.pendingKeep) {
    if (u.intent === "yes") return { do: "keep_save" };
    if (u.intent === "no") return carriesDetails(u, text) && (u.slots.petitioner || u.slots.respondent || u.slots.cnr) ? { do: "resolve", query: text } : { do: "keep_dropped" };
  }

  // 2. Things that can be said at any point.
  switch (u.intent) {
    case "history":
      return { do: "history" };
    case "legal_help":
      return { do: "legal_help" };
    case "advice":
      return { do: "guidance" };
    case "provide_cnr":
      if (u.slots.cnr) return { do: "lookup_confirm", cnr: u.slots.cnr };
      if (u.slots.partialCnr) return { do: "ask_rest_of_cnr", partial: u.slots.partialCnr };
      break;
    case "remind":
      return remind(session, u);
    case "stop_reminders":
      // A strict rule heard it ("reminder band karo"): stop. Only the model
      // heard it: ask first, as stopping deletes them and a voice note can be misheard.
      return u.by === "rules" ? { do: "stop_reminders" } : { do: "confirm_stop" };
    case "change_language":
      // Handled before the policy when a language was named; here it wasn't.
      return { do: "ask_language" };
    case "start_over":
      return { do: "greet" };
    case "phone_number":
      if (session.lastCnr && u.slots.phone) return { do: "subscribe", cnr: session.lastCnr, phone: u.slots.phone };
      break;
    case "hearing_day":
      return session.lastCnr ? { do: "hearing_day", cnr: session.lastCnr } : { do: "no_case_yet" };
    case "case_about":
      return session.lastCnr ? { do: "case_about", cnr: session.lastCnr, why: Boolean(u.slots.why) || asksWhy(text) } : { do: "no_case_yet" };
    case "explain_order":
      // The order they just photographed, unless they have since opened another
      // case: with no case open, the case on the paper, or the one kept from it.
      if (paperFresh(session)?.orderText && (!session.lastCnr || session.paper?.cnr === session.lastCnr || (!session.paper?.cnr && session.lastCnr.startsWith("PAPER-")))) return { do: "explain_paper" };
      return session.lastCnr ? { do: "explain_order", cnr: session.lastCnr } : { do: "no_case_yet" };
    case "repeat":
      return { do: "repeat" };
    case "update_case":
      return session.lastCnr ? { do: "diary_draft", cnr: session.lastCnr } : { do: "no_case_yet" };
    case "ask_rule":
      if (u.slots.rule) return { do: "rule", topic: u.slots.rule };
      break;
    case "other":
      // "Ok", "thank you", or the model found nothing to act on: no search,
      // unless names or a number were said.
      if (!carriesDetails(u, text) || (!u.slots.petitioner && !u.slots.respondent && !u.slots.cnr && !u.slots.district)) return { do: "anything_else" };
      break;
    case "greet":
      return { do: "greet" };
    case "help":
      return { do: "help" };
    case "about":
      return { do: "about" };
    case "find_case_help":
      // "How do I find my next date?" with a case open: tell them the date.
      if (session.lastCnr && asksAboutDate(text)) return { do: "follow_up", cnr: session.lastCnr, kind: "next_date" };
      return { do: "find_case_help" };
    case "find_by_name":
      return { do: "find_by_name", query: text };
    case "ask_fact":
      if (u.slots.fact) return session.lastCnr ? { do: "fact", cnr: session.lastCnr, fact: u.slots.fact } : { do: "no_case_yet" };
      break;
    case "yes":
    case "no":
      // A yes/no with nothing pending: start over gently.
      return { do: "greet" };
  }

  const follow = FOLLOW_UPS[u.intent];
  if (follow) {
    if (follow === "meaning") {
      const stageAsked = termAsked(text);
      if (stageAsked) return session.lastCnr ? { do: "follow_up", cnr: session.lastCnr, kind: "meaning", stage: stageAsked } : { do: "meaning", stage: stageAsked };
      // "Affidavit ka matlab": a word with no plain meaning written for it.
      return { do: "meaning_unknown" };
    }
    if (session.lastCnr) return { do: "follow_up", cnr: session.lastCnr, kind: follow };
    // "How do I find my next hearing date?" with no case: how to find the case.
    if (asksFindCase(text)) return { do: "find_case_help" };
    // A follow-up before any case: if it carries names, try to find the case.
    if (carriesDetails(u, text) && (u.slots.petitioner || u.slots.respondent)) return { do: "resolve", query: text };
    return { do: "no_case_yet" };
  }

  return { do: "resolve", query: text };
}

/**
 * Does this decision answer the question Tareekh asked last? If not, that
 * question is closed before acting: a "theek hai" two turns later must not
 * confirm a case, create a volunteer request or complete a CNR.
 */
export function answersStage(stage: Session["stage"], d: Decision): boolean {
  switch (stage) {
    case "idle":
      return true;
    case "confirm":
      return d.do === "answer" || d.do === "resolve" || d.do === "say_no";
    case "choose":
      return d.do === "confirm_known" || d.do === "resolve";
    case "await_cnr_rest":
      return d.do === "lookup_confirm" || d.do === "ask_rest_of_cnr";
    case "await_phone":
    case "confirm_phone":
    case "remind_offer":
      return d.do === "subscribe" || d.do === "ask_phone" || d.do === "bad_phone" || d.do === "remind_declined" || d.do === "no_case_yet";
    case "advice_offer":
      return d.do === "legal_help" || d.do === "say_no";
    case "stop_offer":
      return d.do === "stop_reminders" || d.do === "stop_kept";
    case "assist_offer":
      return d.do === "assist_create" || d.do === "say_no";
    case "lawyer_offer":
    case "lawyer_phone":
      return d.do === "lawyer_queue" || d.do === "lawyer_bad_phone" || d.do === "say_no";
    case "diary_offer":
      return d.do === "diary_save" || d.do === "diary_dropped" || d.do === "diary_draft";
    case "diary_ask":
      return d.do === "diary_draft" || d.do === "diary_dropped";
    case "keep_offer":
      return d.do === "keep_save" || d.do === "keep_dropped";
    case "adding":
      // Answered before deciding (turn-service addingTurn); anything else leaves it.
      return false;
  }
}
