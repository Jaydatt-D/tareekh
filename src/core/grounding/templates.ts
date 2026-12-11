// Template composition: every answer Tareekh gives about a case, built only
// from Fact Ledger entries, in the five hand-written languages. This path
// needs no LLM and cannot invent a fact. The LLM path (when a key is set) must
// produce the same shape and pass the Fact Guard, or this path is used.

import { ADVICE } from "@/core/i18n/advice-words";
import { guidanceNote } from "@/core/i18n/guidance-note";
import type { CaseRecord, Lang, StageCode } from "@/core/domain/types";
import { buildLedger, courtName, fact, type Ledger } from "@/core/grounding/ledger";
import { phraseLang } from "@/core/i18n/languages";
import { phrasesFor } from "@/core/i18n/phrases";
import { journeyPosition } from "@/core/lexicon/journeys";
import { stageText } from "@/core/lexicon/stages";
import { shortDate, spokenNextDate } from "@/core/speech/format";
import { readOrderFully } from "@/core/orders/reader";
import { ORDER_PHRASES } from "@/core/orders/phrases";
import { hearingDayPlan } from "@/core/hearing/day";
import { HEARING_DAY } from "@/core/hearing/phrases";
import { span, type Typical } from "@/core/insights/durations";
import { DURATION } from "@/core/insights/phrases";

export type Sentence = { text: string; factIds: string[] };
export type Composed = { text: string; sentences: Sentence[]; ledger: Ledger; by: "template" | "llm" };

function join(sentences: Sentence[]): string {
  return sentences
    .map((s) => s.text.trim())
    .filter(Boolean)
    .join(" ");
}

function ids(ledger: Ledger, ...keys: Parameters<typeof fact>[1][]): string[] {
  return keys.map((k) => fact(ledger, k)?.id).filter((id): id is string => Boolean(id));
}

/** The main answer: next date, what happened last time, what happens next. */
export function composeAnswer(record: CaseRecord, lang: Lang, opts: { outdated?: boolean; now?: Date } = {}): Composed {
  const pl = phraseLang(lang);
  const p = phrasesFor(pl);
  const ledger = buildLedger(record, pl, opts.now);
  const s: Sentence[] = [];
  const court = courtName(record, pl);

  if (record.status.disposed) {
    const dd = fact(ledger, "decision_date");
    s.push({ text: p.disposed(dd ? dd.spoken : ""), factIds: ids(ledger, "disposed", "decision_date") });
  } else {
    const next = fact(ledger, "next_date");
    if (next) s.push({ text: p.next(next.spoken, court), factIds: ids(ledger, "next_date", "court") });
    else s.push({ text: p.noNextDate, factIds: [] });
  }

  const lastDate = fact(ledger, "last_date");
  const lastPurpose = fact(ledger, "last_purpose");
  if (lastDate && lastPurpose) s.push({ text: p.last(lastDate.spoken, lastPurpose.spoken), factIds: [lastDate.id, lastPurpose.id] });

  if (!record.status.disposed) {
    const nextPurpose = fact(ledger, "next_purpose");
    if (nextPurpose) s.push({ text: p.nextWhat(nextPurpose.spoken), factIds: [nextPurpose.id] });
  }
  if (opts.outdated) s.push({ text: p.outdated, factIds: [] });
  return { text: join(s), sentences: s, ledger, by: "template" };
}

export function composeNextDate(record: CaseRecord, lang: Lang, now?: Date): Composed {
  const pl = phraseLang(lang);
  const p = phrasesFor(pl);
  const ledger = buildLedger(record, pl, now);
  const next = fact(ledger, "next_date");
  const s: Sentence[] = record.status.disposed
    ? [{ text: p.disposed(fact(ledger, "decision_date")?.spoken ?? ""), factIds: ids(ledger, "disposed", "decision_date") }]
    : next
      ? [
          { text: p.next(next.spoken, courtName(record, pl)), factIds: ids(ledger, "next_date", "court") },
          ...(fact(ledger, "next_purpose") ? [{ text: p.nextWhat(fact(ledger, "next_purpose")!.spoken), factIds: ids(ledger, "next_purpose") }] : []),
        ]
      : [{ text: p.noNextDate, factIds: [] }];
  return { text: join(s), sentences: s, ledger, by: "template" };
}

export function composeLast(record: CaseRecord, lang: Lang, now?: Date): Composed {
  const pl = phraseLang(lang);
  const p = phrasesFor(pl);
  const ledger = buildLedger(record, pl, now);
  const d = fact(ledger, "last_date");
  const w = fact(ledger, "last_purpose");
  const s: Sentence[] = d && w ? [{ text: p.last(d.spoken, w.spoken), factIds: [d.id, w.id] }] : [{ text: p.noNextDate, factIds: [] }];
  return { text: join(s), sentences: s, ledger, by: "template" };
}

export function composeNextStep(record: CaseRecord, lang: Lang, now?: Date): Composed {
  const pl = phraseLang(lang);
  const p = phrasesFor(pl);
  const ledger = buildLedger(record, pl, now);
  const pos = journeyPosition(record);
  const s: Sentence[] = [];
  const np = fact(ledger, "next_purpose");
  if (np) s.push({ text: p.nextWhat(np.spoken), factIds: [np.id] });
  if (!pos.done && pos.index + 1 < pos.steps.length) {
    const after = pos.steps[pos.index + 1].stage;
    const t = stageText(after, pl);
    s.push({ text: p.meaning(t.name, t.means), factIds: ids(ledger, "journey_step") });
  } else if (pos.done) {
    s.push({ text: p.journeyDone, factIds: ids(ledger, "disposed") });
  }
  return { text: join(s), sentences: s, ledger, by: "template" };
}

/**
 * How long the current step usually takes, or that there is not enough data
 * yet. Always followed by "not a promise for your case".
 */
export function durationSentence(record: CaseRecord, lang: Lang, typical: (Typical & { sample?: boolean }) | null | undefined): string | undefined {
  const pos = journeyPosition(record);
  if (pos.done || typical === undefined) return undefined;
  const d = DURATION[lang];
  if (!typical) return d.notEnough;
  const s = span(typical.days);
  const spanText = s.unit === "weeks" ? d.weeks(s.n) : d.months(s.n);
  const step = stageText(pos.steps[pos.index].stage, lang).name;
  const k = d.cases(typical.cases);
  return `${typical.scope === "court" ? d.court(step, spanText, courtName(record, lang), k) : d.all(step, spanText, k)} ${d.notPromise}`;
}

/** typical: undefined = not asked; null = asked, but too few cases to say. */
export function composeJourney(record: CaseRecord, lang: Lang, now?: Date, typical?: (Typical & { sample?: boolean }) | null): Composed {
  const pl = phraseLang(lang);
  const p = phrasesFor(pl);
  const ledger = buildLedger(record, pl, now);
  const pos = journeyPosition(record);
  const t = stageText(pos.done ? "disposed" : pos.steps[pos.index].stage, pl);
  const s: Sentence[] = pos.done
    ? [{ text: p.journeyDone, factIds: ids(ledger, "disposed") }]
    : [
        { text: p.journey(pos.index + 1, pos.steps.length, t.name), factIds: ids(ledger, "journey_step", "stage") },
        { text: t.means, factIds: ids(ledger, "stage") },
        ...(durationSentence(record, lang, typical) ? [{ text: durationSentence(record, lang, typical)!, factIds: [] }] : []),
      ];
  return { text: join(s), sentences: s, ledger, by: "template" };
}

export function composeMeaning(stage: StageCode, lang: Lang): string {
  const pl = phraseLang(lang);
  const t = stageText(stage, pl);
  return phrasesFor(pl).meaning(t.name, t.means);
}

/**
 * An order's text in plain words, from the Order Reader's recognised points.
 * Used for the order in a case record and for an order photographed by the
 * person. `recognised` is false when no point was found: the reply then says
 * so and points to free legal aid, instead of guessing.
 */
export function composeOrderText(text: string, lang: Lang, dateSpoken?: string, opts: { dateKnown?: boolean } = {}): { text: string; recognised: boolean } {
  const o = ORDER_PHRASES[lang];
  const { points, more } = readOrderFully(text, opts);
  if (!points.length) return { text: o.unclear, recognised: false };
  const lines = points.map((p) =>
    p.kind === "cost" ? o.cost(p.amount!, p.payee) : p.kind === "maintenance" ? o.maintenance(p.amount!) : p.kind === "compensation" ? o.compensation(p.amount!) : p.kind === "decree_money" ? o.decree_money(p.amount!) : p.kind === "interest" ? o.interest(p.percent!) : o[p.kind],
  );
  return { text: [dateSpoken ? o.intro(dateSpoken) : "", ...lines, more ? o.more : o.mainPoints].filter(Boolean).join(" "), recognised: true };
}

/** "What does the order say?" for the latest order on record. */
export function composeOrder(record: CaseRecord, lang: Lang, now?: Date): Composed {
  const ledger = buildLedger(record, lang, now);
  const order = record.orders.at(-1);
  if (!order?.text) {
    const text = ORDER_PHRASES[lang].none;
    return { text, sentences: [{ text, factIds: [] }], ledger, by: "template" };
  }
  const out = composeOrderText(order.text, lang, shortDate(order.date, lang), { dateKnown: true });
  return { text: out.text, sentences: [{ text: out.text, factIds: ids(ledger, "latest_order") }], ledger, by: "template" };
}

/** Hearing-day help as separate lines (the case file shows them as a list). */
export function hearingDayLines(record: CaseRecord, lang: Lang): string[] | undefined {
  const plan = hearingDayPlan(record);
  if (!plan) return undefined;
  const h = HEARING_DAY[lang];
  return [
    plan.room ? h.room(plan.room) : h.noRoom,
    ...(plan.item && plan.slot ? [`${h.item(plan.item)} ${h.slot[plan.slot]}`] : []),
    h.beThere,
    h.bring,
    ...(plan.tip ? [h.tip[plan.tip]] : []),
  ];
}

/**
 * "What should I do?": practical advice from the case's own stage (what comes
 * next and the stage's hearing tip), then what holds for every case, then the
 * note that a free lawyer can check it. Without a case, the general part only.
 */
export function composeAdvice(record: CaseRecord | undefined, lang: Lang, now?: Date): string {
  const a = ADVICE[lang] ?? ADVICE.en;
  const note = guidanceNote(lang);
  if (!record) return [a.noCase, a.tips, note].join(" ");
  const next = composeNextStep(record, lang, now).text;
  const tip = hearingDayPlan(record)?.tip;
  return [a.lead, next, ...(tip ? [HEARING_DAY[lang].tip[tip]] : []), a.tips, note].filter(Boolean).join(" ");
}

/** "What do I bring, which courtroom, what time?" */
export function composeHearingDay(record: CaseRecord, lang: Lang, now?: Date): Composed {
  const ledger = buildLedger(record, lang, now);
  const lines = hearingDayLines(record, lang);
  if (!lines) {
    const p = phrasesFor(lang);
    const text = record.status.disposed ? p.disposed(fact(ledger, "decision_date")?.spoken ?? "") : p.noNextDate;
    return { text, sentences: [{ text, factIds: [] }], ledger, by: "template" };
  }
  const next = fact(ledger, "next_date");
  const first = next ? [{ text: phrasesFor(lang).next(next.spoken, courtName(record, lang)), factIds: ids(ledger, "next_date", "court") }] : [];
  const s: Sentence[] = [...first, ...lines.map((text) => ({ text, factIds: [] }))];
  return { text: join(s), sentences: s, ledger, by: "template" };
}

/** The morning-of message: today's hearing, where, roughly when, what to bring. */
export function composeDayOf(record: CaseRecord, lang: Lang, relation: "self" | "family" = "self"): string | undefined {
  const lines = hearingDayLines(record, lang);
  if (!lines) return undefined;
  const h = HEARING_DAY[lang];
  const first = relation === "family" ? h.todayFamily(caseTitle(record, lang), courtName(record, lang)) : h.today(courtName(record, lang));
  return [first, ...lines].join(" ");
}

function caseTitle(record: CaseRecord, lang: Lang): string {
  const name = (p: CaseRecord["petitioners"][number] | undefined) => (p ? (p.local?.[lang] ?? p.name) : "");
  return [name(record.petitioners[0]), name(record.respondents[0])].filter(Boolean).join(" – ");
}

/** Reminder sent two days before a hearing. A family member's names the case, since it is not theirs. */
export function composeReminder(record: CaseRecord, lang: Lang, relation: "self" | "family" = "self"): string {
  const pl = phraseLang(lang);
  if (!record.nextHearing) return phrasesFor(pl).remindNoDate;
  if (relation === "family") {
    return phrasesFor(pl).familyReminderMsg(caseTitle(record, pl), courtName(record, pl), shortDate(record.nextHearing.date, pl), stageText(record.nextHearing.stage, pl).next);
  }
  return phrasesFor(pl).reminderMsg(
    courtName(record, pl),
    shortDate(record.nextHearing.date, pl),
    stageText(record.nextHearing.stage, pl).next,
  );
}

/** Spoken update when Case Watch notices a change. */
export function composeUpdate(record: CaseRecord, lang: Lang, now?: Date): string {
  const pl = phraseLang(lang);
  const p = phrasesFor(pl);
  const change = record.status.disposed
    ? p.disposed(record.status.decisionDate ? shortDate(record.status.decisionDate, pl) : "")
    : record.nextHearing
      ? p.next(spokenNextDate(record.nextHearing.date, pl, now), courtName(record, pl))
      : p.noNextDate;
  return p.updateMsg(courtName(record, pl), change);
}
