// Claude does three jobs when ANTHROPIC_API_KEY is set:
//   1. understand: turn a messy, mixed-language transcript into case fields
//      and an intent (case question, yes, no, advice, reminder).
//   2. readNotice: read the same fields off a photo of a court notice.
//   3. explain: turn the English case record into 3-4 plain sentences in the
//      user's language, explaining only and never advising.
// Every function returns null on any failure so the caller can fall back to
// the rule-based path.

import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { config } from "@/lib/config";
import { LANGS, formatDate, type Lang } from "@/lib/i18n/languages";
import type { CaseRecord } from "@/server/data/sample-cases";

let client: Anthropic | null = null;

function getClient(): Anthropic | null {
  if (!config.anthropic.apiKey) return null;
  if (!client) client = new Anthropic({ apiKey: config.anthropic.apiKey, timeout: 25_000, maxRetries: 1 });
  return client;
}

export function llmAvailable(): boolean {
  return Boolean(config.anthropic.apiKey);
}

const LANG_CODES = Object.keys(LANGS) as [Lang, ...Lang[]];

const Understanding = z.object({
  intent: z.enum(["case_query", "yes", "no", "advice", "remind", "phone_number", "other"]),
  language: z.enum(LANG_CODES),
  cnr: z.string().nullable(),
  petitioner: z.string().nullable(),
  respondent: z.string().nullable(),
  court: z.string().nullable(),
  district: z.string().nullable(),
  case_type: z.string().nullable(),
  phone: z.string().nullable(),
  legible: z.boolean(),
});
export type Understanding = z.infer<typeof Understanding>;

const UNDERSTAND_SYSTEM = `You are the listening step of Tareekh, a voice assistant that helps Indian litigants learn the status of their district court case.

You receive a speech transcript (from Wispr Flow or another speech-to-text engine) or a photo of a court notice. Speakers are often farmers and daily-wage workers. Speech can be Hindi, Hinglish, Bhojpuri-flavoured Hindi, Marathi, Bengali, Tamil, Telugu or other Indian languages, mixed with English words like "case", "date", "court". Expect fillers ("umm", "matlab", "woh") and self-corrections ("Patna... nahi nahi, Purnia"): always keep only the last, corrected version.

Return:
- intent: case_query (they describe or name a case), yes / no (they confirm or reject what was read back), advice (they ask what they should do, whether they will win, which lawyer, or anything that needs legal advice), remind (they ask to be reminded), phone_number (they are saying a mobile number), other.
- language: the language the person mainly spoke (Hinglish counts as "hi").
- cnr: a 16-character eCourts CNR (4 letters then 12 digits) if one was said or printed. Convert spoken digits and letters ("ek", "do", "B for Bombay") into it. Null if absent or incomplete.
- petitioner, respondent: party names written in Latin script (transliterate if needed). For "X versus Y", X is petitioner and Y respondent.
- court, district: in Latin script, e.g. "civil court", "Patna".
- case_type: short English label if mentioned (land, maintenance, cheque bounce, criminal...).
- phone: a 10-digit Indian mobile number if said, else null.
- legible: false only if a photo is too blurry or dark to read, or the transcript is noise; otherwise true.
Never invent details that were not said or printed: use null.`;

export async function understand(transcript: string, stage: string): Promise<Understanding | null> {
  const c = getClient();
  if (!c) return null;
  try {
    const res = await c.messages.parse({
      model: config.anthropic.model,
      max_tokens: 4000,
      output_config: { effort: "low", format: zodOutputFormat(Understanding) },
      system: UNDERSTAND_SYSTEM,
      messages: [
        {
          role: "user",
          content: `Conversation stage: ${stage}.\nTranscript: """${transcript}"""`,
        },
      ],
    });
    if (res.stop_reason === "refusal") return null;
    return res.parsed_output ?? null;
  } catch (err) {
    console.warn("[llm] understand failed:", (err as Error).message);
    return null;
  }
}

export async function readNotice(imageBase64: string, mediaType: string): Promise<Understanding | null> {
  const c = getClient();
  if (!c) return null;
  const allowed = ["image/jpeg", "image/png", "image/gif", "image/webp"] as const;
  const mt = (allowed as readonly string[]).includes(mediaType) ? (mediaType as (typeof allowed)[number]) : "image/jpeg";
  try {
    const res = await c.messages.parse({
      model: config.anthropic.model,
      max_tokens: 4000,
      output_config: { effort: "low", format: zodOutputFormat(Understanding) },
      system: UNDERSTAND_SYSTEM,
      messages: [
        {
          role: "user",
          content: [
            { type: "image", source: { type: "base64", media_type: mt, data: imageBase64 } },
            {
              type: "text",
              text: "This is a photo of an Indian court notice, summons or cause list. Read the case details off it. Use intent case_query.",
            },
          ],
        },
      ],
    });
    if (res.stop_reason === "refusal") return null;
    return res.parsed_output ?? null;
  } catch (err) {
    console.warn("[llm] readNotice failed:", (err as Error).message);
    return null;
  }
}

const EXPLAIN_SYSTEM = `You are Tareekh. You explain an Indian court case's status to the litigant in their own language, so a person with a 5th-grade education understands it when it is read aloud.

Rules:
- 3 to 4 short sentences. Plain spoken words, no legal jargon, no lists, no markdown.
- Write in the requested language and its native script (Hindi in Devanagari, Tamil in Tamil script, and so on). Common English words like "case", "court", "date" are fine.
- Say the next hearing date first (day and month name), then what happened last time, then what happens next time.
- Explain only what has already happened and what is scheduled. Never advise, never predict who will win, never tell the person what to do beyond attending on the date.
- Do not invent facts that are not in the record.`;

export async function explain(record: CaseRecord, lang: Lang, outdated: boolean): Promise<string | null> {
  const c = getClient();
  if (!c) return null;
  const payload = {
    case_type: record.caseType,
    court: record.court,
    parties: `${record.petitioner} vs ${record.respondent}`,
    status: record.status,
    next_hearing: record.nextHearing
      ? { date: record.nextHearing.date, spoken_date: formatDate(record.nextHearing.date, lang), purpose: record.nextHearing.purpose }
      : null,
    recent_hearings: record.hearings.slice(-3),
    latest_order: record.latestOrder ?? null,
    data_may_be_outdated: outdated,
  };
  try {
    const res = await c.messages.create({
      model: config.anthropic.model,
      max_tokens: 4000,
      output_config: { effort: "low" },
      system: EXPLAIN_SYSTEM,
      messages: [
        {
          role: "user",
          content: `Language: ${LANGS[lang].english} (${lang}).\nCase record (from eCourts):\n${JSON.stringify(payload, null, 2)}`,
        },
      ],
    });
    if (res.stop_reason === "refusal") return null;
    const text = res.content
      .filter((b): b is Anthropic.TextBlock => b.type === "text")
      .map((b) => b.text)
      .join(" ")
      .trim();
    return text || null;
  } catch (err) {
    console.warn("[llm] explain failed:", (err as Error).message);
    return null;
  }
}
