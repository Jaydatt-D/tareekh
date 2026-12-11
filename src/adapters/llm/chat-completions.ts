// A language model behind an OpenAI-style /chat/completions endpoint (free
// models on Cloudflare Workers AI). Free models are shared and
// sometimes busy, slow or sloppy, so several are tried within the job's time
// limit, and an answer counts only if it matches the job's schema.

import { z } from "zod";
import { withTimeout } from "@/adapters/abort";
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

type Content = string | ({ type: "text"; text: string } | { type: "image_url"; image_url: { url: string } })[];

export type ChatEndpoint = {
  id: string;
  /** Shown in logs and errors. */
  name: string;
  url(): string;
  headers(): Record<string, string>;
  /** Tried in order. */
  models(): string[];
  /** Options the service understands beyond the standard ones. */
  extra?: Record<string, unknown>;
};

/** The JSON object in a reply, which small models may wrap in a code fence or a sentence. */
export function jsonIn(text: string): unknown {
  const from = text.indexOf("{");
  const to = text.lastIndexOf("}");
  if (from === -1 || to <= from) throw new Error("no JSON in the reply");
  return JSON.parse(text.slice(from, to + 1));
}

async function askModel<S extends z.ZodObject>(ep: ChatEndpoint, model: string, schema: S, system: string, content: Content, signal: AbortSignal): Promise<z.infer<S>> {
  const res = await fetch(ep.url(), {
    method: "POST",
    headers: { ...ep.headers(), "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      // Not every free model accepts a schema, so it is in the prompt and checked here.
      messages: [
        { role: "system", content: `${system}\n\nReply with one JSON object only, matching this JSON Schema. Include every key; use null where allowed.\n${JSON.stringify(z.toJSONSchema(schema))}` },
        { role: "user", content },
      ],
      temperature: 0,
      max_tokens: 2000,
      ...ep.extra,
    }),
    signal,
  });
  if (!res.ok) throw new Error(`${ep.name} ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const body = (await res.json()) as { choices?: { message?: { content?: string | null } }[]; error?: { message?: string } };
  const text = body.choices?.[0]?.message?.content;
  if (!text) throw new Error(`${ep.name}: ${body.error?.message ?? "empty reply"}`);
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
function ask<S extends z.ZodObject>(ep: ChatEndpoint, job: keyof typeof LIMIT_MS, schema: S, system: string, content: Content): Promise<z.infer<S>> {
  const models = ep.models();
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
        if (!running) reject(new Error(`${ep.name}: no usable answer for ${job}`));
        return;
      }
      running += 1;
      timer = setTimeout(launch, limit / 3);
      const started = Date.now();
      askModel(ep, model, schema, system, content, signal).then(
        (out) => {
          if (done) return;
          done = true;
          clearTimeout(timer);
          stop.abort();
          logger.info(`${job} ok`, { provider: ep.id, model, ms: Date.now() - started });
          resolve(out);
        },
        (err) => {
          if (done) return;
          running -= 1;
          logger.warn(`${job}: model failed`, { provider: ep.id, model, ms: Date.now() - started, err });
          launch();
        },
      );
    };
    launch();
  });
}

export function chatCompletionsLlm(ep: ChatEndpoint): LlmProvider {
  return {
    id: ep.id,

    async understand(transcript, ctx) {
      return toUnderstanding(await ask(ep, "understand", UnderstandSchema, UNDERSTAND_SYSTEM, understandRequest(transcript, ctx)));
    },

    async readNotice(image) {
      const url = `data:${imageType(image.mediaType)};base64,${image.data.toString("base64")}`;
      // The photo comes first: with the instruction first, Gemma 4 dropped a
      // word from the order every time ("maintain quo" for "status quo").
      return toNotice(
        await ask(ep, "readNotice", NoticeSchema, NOTICE_SYSTEM, [
          { type: "image_url", image_url: { url } },
          { type: "text", text: NOTICE_REQUEST },
        ]),
      );
    },

    async explain(input) {
      return toExplanation(await ask(ep, "explain", ExplainSchema, EXPLAIN_SYSTEM, explainRequest(input)));
    },
  };
}
