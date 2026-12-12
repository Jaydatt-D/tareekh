// Claude, used for three jobs when ANTHROPIC_API_KEY is set:
//   understand   – messy, code-mixed speech → intent + case slots
//   readNotice   – photo of a court notice → CNR, parties, court
//   explain      – Fact Ledger → 2–4 plain spoken sentences that cite fact ids
//
// Structured outputs (zod) make every answer machine-checkable. A refusal, a
// timeout or an unparseable answer returns null, and the turn service drops
// to the rule-based / template floor; explanations also pass the Fact Guard.

import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { z } from "zod";
import { config } from "@/platform/config";
import { log } from "@/platform/logger";
import type { LlmProvider } from "@/ports";
import { COMMAND_SYSTEM, CommandSchema, commandRequest } from "./command-job";
import {
  EXPLAIN_SYSTEM,
  ExplainSchema,
  LIMIT_MS,
  limitFor,
  NOTICE_REQUEST,
  NOTICE_SYSTEM,
  NoticeSchema,
  UNDERSTAND_SYSTEM,
  UnderstandSchema,
  explainRequest,
  imageType,
  toExplanation,
  toNotice,
  toUnderstanding,
  understandRequest,
  CONVERSE_SYSTEM,
  ConverseSchema,
  SPEAK_SYSTEM,
  SpeakSchema,
  converseRequest,
  speakRequest,
  toConversed,
} from "./jobs";

const logger = log.child("llm");
let client: Anthropic | null = null;

function getClient(): Anthropic | null {
  const key = config.anthropic.apiKey;
  if (!key) return null;
  if (!client) client = new Anthropic({ apiKey: key, maxRetries: 0 });
  return client;
}

async function parse<T>(
  label: string,
  timeout: number,
  params: Omit<Anthropic.MessageCreateParamsNonStreaming, "model" | "max_tokens"> & { format: ReturnType<typeof zodOutputFormat> },
): Promise<T | null> {
  const c = getClient();
  if (!c) return null;
  const started = Date.now();
  const { format, ...rest } = params;
  const res = await c.messages.parse({
    model: config.anthropic.model,
    max_tokens: 4000,
    output_config: { effort: "low", format },
    ...rest,
  }, { timeout });
  const ms = Date.now() - started;
  if (res.stop_reason === "refusal") {
    logger.warn(`${label}: model declined`, { ms });
    return null;
  }
  logger.debug(`${label} ok`, { ms, inputTokens: res.usage.input_tokens, outputTokens: res.usage.output_tokens });
  return (res.parsed_output as T | null) ?? null;
}

export const anthropicLlm: LlmProvider = {
  id: "anthropic",

  async understand(transcript, ctx) {
    const out = await parse<z.infer<typeof UnderstandSchema>>("understand", LIMIT_MS.understand, {
      format: zodOutputFormat(UnderstandSchema),
      system: UNDERSTAND_SYSTEM,
      messages: [{ role: "user", content: understandRequest(transcript, ctx) }],
    });
    return out && toUnderstanding(out);
  },

  async readNotice(image) {
    const out = await parse<z.infer<typeof NoticeSchema>>("readNotice", LIMIT_MS.readNotice, {
      format: zodOutputFormat(NoticeSchema),
      system: NOTICE_SYSTEM,
      messages: [
        {
          role: "user",
          content: [
            { type: "image", source: { type: "base64", media_type: imageType(image.mediaType), data: image.data.toString("base64") } },
            { type: "text", text: NOTICE_REQUEST },
          ],
        },
      ],
    });
    return out && toNotice(out);
  },

  async explain(input) {
    const out = await parse<z.infer<typeof ExplainSchema>>("explain", LIMIT_MS.explain, {
      format: zodOutputFormat(ExplainSchema),
      system: EXPLAIN_SYSTEM,
      messages: [{ role: "user", content: explainRequest(input) }],
    });
    return out && toExplanation(out);
  },

  async converse(input) {
    const out = await parse<z.infer<typeof ConverseSchema>>("converse", LIMIT_MS.converse, {
      format: zodOutputFormat(ConverseSchema),
      system: CONVERSE_SYSTEM,
      messages: [{ role: "user", content: converseRequest(input) }],
    });
    return out && toConversed(out);
  },

  async speak(input) {
    const out = await parse<z.infer<typeof SpeakSchema>>("speak", limitFor("speak", input.deadline), {
      format: zodOutputFormat(SpeakSchema),
      system: SPEAK_SYSTEM,
      messages: [{ role: "user", content: speakRequest(input) }],
    });
    return out?.text.trim() ? { text: out.text.trim() } : null;
  },

  async pickAction(input) {
    return parse<z.infer<typeof CommandSchema>>("command", LIMIT_MS.understand, {
      format: zodOutputFormat(CommandSchema),
      system: COMMAND_SYSTEM,
      messages: [{ role: "user", content: commandRequest(input) }],
    });
  },
};
