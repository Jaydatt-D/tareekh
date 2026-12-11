// The dialogue policy: given where the conversation is and what the person
// meant, decide what Tareekh does next. Pure: no I/O, so every branch is
// unit-tested. The turn service carries the decision out (looks up the case,
// composes the reply, speaks it).

import type { Session, StageCode, Understanding } from "@/core/domain/types";
import { completeCnr } from "@/core/cnr/cnr";
import { termAsked } from "@/core/nlu/rules";

export type FollowUp = "next_date" | "last" | "next_step" | "journey" | "meaning";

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
  | { do: "legal_help" }
  | { do: "ask_phone"; family?: boolean }
  | { do: "bad_phone" }
  | { do: "subscribe"; cnr: string; phone: string; family?: boolean; confirmed?: boolean }
  | { do: "assist_offer" }
  | { do: "assist_create" }
  | { do: "repeat" }
  | { do: "history" }
  | { do: "no_case_yet" }
  | { do: "stop_reminders" }
  | { do: "confirm_stop" }
  | { do: "stop_kept" }
  | { do: "ask_language" };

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
    if (u.intent === "case_query" || u.intent === "provide_cnr" || u.intent === "advice") {
      // The person moved on; fall through to the general handling below.
    } else {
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

  if (stage === "await_cnr_rest" && session.partialCnr && u.intent !== "advice" && u.intent !== "legal_help") {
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

  if (stage === "assist_offer") {
    if (u.intent === "yes") return { do: "assist_create" };
    if (u.intent === "no") return { do: "say_no" };
  }

  // 2. Things that can be said at any point.
  switch (u.intent) {
    case "history":
      return { do: "history" };
    case "legal_help":
      return { do: "legal_help" };
    case "advice":
      return { do: "advice_offer" };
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
    case "explain_order":
      return session.lastCnr ? { do: "explain_order", cnr: session.lastCnr } : { do: "no_case_yet" };
    case "repeat":
      return { do: "repeat" };
    case "greet":
      return { do: "greet" };
    case "help":
      return { do: "help" };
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
    }
    if (session.lastCnr) return { do: "follow_up", cnr: session.lastCnr, kind: follow };
    // A follow-up before any case: if it carries names, try to find the case.
    if (carriesDetails(u, text) && (u.slots.petitioner || u.slots.respondent)) return { do: "resolve", query: text };
    return { do: "no_case_yet" };
  }

  return { do: "resolve", query: text };
}
