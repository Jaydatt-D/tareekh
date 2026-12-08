// Free models through OpenRouter (https://openrouter.ai), used when
// OPENROUTER_API_KEY is set. Free models are shared and sometimes busy, slow or
// sloppy, so several are tried within the job's time limit, and an answer counts
// only if it matches the job's schema. OPENROUTER_USE decides which jobs they get.
// The default is reading photos only: free accounts get few requests a day, and
// in testing a free model named the wrong side as the one to be paid, which the
// Fact Guard cannot see. The Order Reader explains what the photo says.

import { z } from "zod";
import { withTimeout } from "@/adapters/abort";
import { config } from "@/platform/config";
import { log } from "@/platform/logger";
import type { LlmProvider } from "@/ports";
import {
  EXPLAIN_SYSTEM,
  ExplainSchema,
  LIMIT_MS,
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
} from "./jobs";

const logger = log.child("llm");
const URL = "https://openrouter.ai/api/v1/chat/completions";

type Content = string | ({ type: "text"; text: string } | { type: "image_url"; image_url: { url: string } })[];

/** The JSON object in a reply, which small models may wrap in a code fence or a sentence. */
export function jsonIn(text: string): unknown {
  const from = text.indexOf("{");
  const to = text.lastIndexOf("}");
  if (from === -1 || to <= from) throw new Error("no JSON in the reply");
  return JSON.parse(text.slice(from, to + 1));
}

async function askModel<S extends z.ZodObject>(model: string, schema: S, system: string, content: Content, signal: AbortSignal): Promise<z.infer<S>> {
  const res = await fetch(URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${config.openrouter.apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      // Not every free model accepts a schema, so it is in the prompt and checked here.
      messages: [
        { role: "system", content: `${system}\n\nReply with one JSON object only, matching this JSON Schema. Include every key; use null where allowed.\n${JSON.stringify(z.toJSONSchema(schema))}` },
        { role: "user", content },
      ],
      response_format: { type: "json_object" },
      reasoning: { enabled: false },
      temperature: 0,
      max_tokens: 2000,
    }),
    signal,
  });
  if (!res.ok) throw new Error(`OpenRouter ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const body = (await res.json()) as { choices?: { message?: { content?: string | null } }[]; error?: { message?: string } };
  const text = body.choices?.[0]?.message?.content;
  if (!text) throw new Error(`OpenRouter: ${body.error?.message ?? "empty reply"}`);
  // Small models often leave out a key instead of writing null.
  const empty = Object.fromEntries(Object.keys(schema.shape).map((k) => [k, null]));
  const parsed = schema.safeParse({ ...empty, ...(jsonIn(text) as object) });
  if (!parsed.success) throw new Error(`wrong shape: ${parsed.error.issues.map((i) => i.path.join(".")).join(", ")}`);
  return parsed.data;
}

/**
 * The first usable answer wins. The next model starts when one fails, or is
 * still silent after a third of the time limit; the losers are stopped.
 */
function ask<S extends z.ZodObject>(job: keyof typeof LIMIT_MS, schema: S, system: string, content: Content): Promise<z.infer<S>> {
  const models = config.openrouter.models;
  const limit = LIMIT_MS[job];
  const stop = new AbortController();
  const signal = withTimeout(limit, stop.signal);
  return new Promise((resolve, reject) => {
    let next = 0;
    let running = 0;
    let done = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const launch = () => {
      clearTimeout(timer);
      if (done) return;
      const model = signal.aborted ? undefined : models[next++];
      if (!model) {
        if (!running) reject(new Error(`OpenRouter: no usable answer for ${job}`));
        return;
      }
      running += 1;
      timer = setTimeout(launch, limit / 3);
      const started = Date.now();
      askModel(model, schema, system, content, signal).then(
        (out) => {
          if (done) return;
          done = true;
          clearTimeout(timer);
          stop.abort();
          logger.info(`${job} ok`, { model, ms: Date.now() - started });
          resolve(out);
        },
        (err) => {
          if (done) return;
          running -= 1;
          logger.warn(`${job}: model failed`, { model, ms: Date.now() - started, err });
          launch();
        },
      );
    };
    launch();
  });
}

export const openrouterLlm: LlmProvider = {
  id: "openrouter",

  async understand(transcript, ctx) {
    return toUnderstanding(await ask("understand", UnderstandSchema, UNDERSTAND_SYSTEM, understandRequest(transcript, ctx)));
  },

  async readNotice(image) {
    const url = `data:${imageType(image.mediaType)};base64,${image.data.toString("base64")}`;
    return toNotice(
      await ask("readNotice", NoticeSchema, NOTICE_SYSTEM, [
        { type: "text", text: NOTICE_REQUEST },
        { type: "image_url", image_url: { url } },
      ]),
    );
  },

  async explain(input) {
    return toExplanation(await ask("explain", ExplainSchema, EXPLAIN_SYSTEM, explainRequest(input)));
  },
};
