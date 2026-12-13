// A language model behind an OpenAI-style /chat/completions endpoint (free
// models on Cloudflare Workers AI). Free models are shared and
// sometimes busy, slow or sloppy, so several are tried within the job's time
// limit, and an answer counts only if it matches the job's schema.

import { z } from "zod";
import { disagreements } from "@/core/photo/agree";
import { withTimeout } from "@/adapters/abort";
import { log } from "@/platform/logger";
import type { LlmProvider } from "@/ports";
import {
  CONVERSE_SYSTEM,
  ConverseSchema,
  SPEAK_SYSTEM,
  SpeakSchema,
  converseRequest,
  speakRequest,
  toConversed,
  EXPLAIN_SYSTEM,
  ExplainSchema,
  LIMIT_MS,
  limitFor,
  NOTICE_REQUEST,
  NOTICE_SYSTEM,
  NoticeSchema,
  fixNoticeReading,
  UNDERSTAND_SYSTEM,
  UnderstandSchema,
  explainRequest,
  imageType,
  toExplanation,
  toNotice,
  toUnderstanding,
  understandRequest,
} from "./jobs";
import { COMMAND_SYSTEM, CommandSchema, commandRequest } from "./command-job";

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
  /** Options the service understands beyond the standard ones; a function when they depend on the model. */
  extra?: Record<string, unknown> | ((model: string) => Record<string, unknown> | undefined);
  /** Sends the request itself, e.g. trying several accounts in turn; plain fetch to url() otherwise. */
  send?(body: string, signal: AbortSignal): Promise<Response>;
};

/** The JSON object in a reply, which small models may wrap in a code fence or a sentence. */
export function jsonIn(text: string): unknown {
  const from = text.indexOf("{");
  if (from === -1) throw new Error("no JSON in the reply");
  // The first whole object: a model sometimes adds a note, or a second
  // object, after it ("Unexpected non-whitespace character after JSON").
  let depth = 0;
  let quoted = false;
  for (let i = from; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === "\\") i++;
      else if (c === '"') quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === "{") depth++;
    else if (c === "}" && --depth === 0) return JSON.parse(text.slice(from, i + 1));
  }
  throw new Error("no whole JSON object in the reply");
}

/** Talking turns are allowed some variety; reading and extracting are not. */
type Sampling = { temperature: number; maxTokens: number };
const EXACT: Sampling = { temperature: 0, maxTokens: 2000 };
const TALK: Sampling = { temperature: 0.5, maxTokens: 500 };

async function askModel<S extends z.ZodObject>(ep: ChatEndpoint, model: string, schema: S, system: string, content: Content, signal: AbortSignal, sampling: Sampling = EXACT): Promise<z.infer<S>> {
  const payload = JSON.stringify({
    model,
    // Not every free model accepts a schema, so it is in the prompt and checked here.
    messages: [
      { role: "system", content: `${system}\n\nReply with one JSON object only, matching this JSON Schema. Include every key; use null where allowed.\n${JSON.stringify(z.toJSONSchema(schema))}` },
      { role: "user", content },
    ],
    temperature: sampling.temperature,
    max_tokens: sampling.maxTokens,
    ...(typeof ep.extra === "function" ? ep.extra(model) : ep.extra),
  });
  const res = ep.send
    ? await ep.send(payload, signal)
    : await fetch(ep.url(), { method: "POST", headers: { ...ep.headers(), "Content-Type": "application/json" }, body: payload, signal });
  if (!res.ok) throw new Error(`${ep.name} ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const body = (await res.json()) as { choices?: { message?: { content?: string | null } }[]; error?: { message?: string } };
  const text = body.choices?.[0]?.message?.content;
  if (!text) throw new Error(`${ep.name}: ${body.error?.message ?? "empty reply"}`);
  // Small models often leave out a key instead of writing null.
  const empty = Object.fromEntries(Object.keys(schema.shape).map((k) => [k, null]));
  const raw = jsonIn(text);
  // A photo reading comes back in many shapes from small models: fitted, not refused.
  const parsed = schema.safeParse({ ...empty, ...(((schema as z.ZodObject) === NoticeSchema ? fixNoticeReading(raw) : raw) as object) });
  if (!parsed.success) throw new Error(`wrong shape: ${parsed.error.issues.map((i) => i.path.join(".")).join(", ")}`);
  return parsed.data;
}

/**
 * The first usable answer wins. The next model starts when one fails, or is
 * still silent after a third of the time limit; the losers are stopped.
 */
function ask<S extends z.ZodObject>(ep: ChatEndpoint, job: keyof typeof LIMIT_MS, schema: S, system: string, content: Content, sampling: Sampling = EXACT, deadline?: number): Promise<z.infer<S>> {
  const models = ep.models();
  const limit = limitFor(job, deadline);
  const stop = new AbortController();
  const signal = withTimeout(limit, stop.signal);
  return new Promise((resolve, reject) => {
    let next = 0;
    let running = 0;
    let done = false;
    // The last model's error goes with the failure, so the usage page can say
    // why (a 429 "daily free allocation used up" is out of credit, not a bug).
    let lastError = "";
    let timer: ReturnType<typeof setTimeout> | undefined;
    const launch = () => {
      clearTimeout(timer);
      if (done) return;
      const model = signal.aborted ? undefined : models[next++];
      if (!model) {
        if (!running) reject(new Error(`${ep.name}: no usable answer for ${job}${lastError ? ` (${lastError})` : ""}`));
        return;
      }
      running += 1;
      timer = setTimeout(launch, limit / 3);
      const started = Date.now();
      askModel(ep, model, schema, system, content, signal, sampling).then(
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
          lastError = err instanceof Error ? err.message.slice(0, 240) : String(err).slice(0, 240);
          logger.warn(`${job}: model failed`, { provider: ep.id, model, ms: Date.now() - started, err });
          launch();
        },
      );
    };
    launch();
  });
}

/** How long to wait for the second read once the first is in. */
export const SECOND_READ_GRACE_MS = 6_000;

/**
 * Two reads at once, on the first two models, for jobs where a slip matters
 * (a photo of a court paper). Returns the first usable answer, and the second
 * if it comes within the grace period. With one model, it is asked twice.
 */
function askTwice<S extends z.ZodObject>(ep: ChatEndpoint, job: keyof typeof LIMIT_MS, schema: S, system: string, content: Content): Promise<{ first: z.infer<S>; second?: z.infer<S> }> {
  const models = ep.models();
  const pair = [models[0], models[1] ?? models[0]].filter(Boolean);
  const stop = new AbortController();
  const signal = withTimeout(LIMIT_MS[job], stop.signal);
  return new Promise((resolve, reject) => {
    const got: z.infer<S>[] = [];
    let settled = 0;
    let grace: ReturnType<typeof setTimeout> | undefined;
    const finish = () => {
      clearTimeout(grace);
      stop.abort();
      if (got.length) resolve({ first: got[0], second: got[1] });
      else reject(new Error(`${ep.name}: no usable answer for ${job}`));
    };
    for (const model of pair) {
      const started = Date.now();
      askModel(ep, model, schema, system, content, signal).then(
        (out) => {
          got.push(out);
          logger.info(`${job} ok`, { provider: ep.id, model, ms: Date.now() - started, read: got.length });
          if (got.length === 2) finish();
          else if (settled + got.length < pair.length) grace = setTimeout(finish, SECOND_READ_GRACE_MS);
          else finish();
        },
        (err) => {
          settled += 1;
          logger.warn(`${job}: model failed`, { provider: ep.id, model, ms: Date.now() - started, err });
          if (settled + got.length === pair.length) finish();
        },
      );
    }
    if (!pair.length) reject(new Error(`${ep.name}: no models`));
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
      // Read twice and compare: see core/photo/agree.ts.
      const { first, second } = await askTwice(ep, "readNotice", NoticeSchema, NOTICE_SYSTEM, [
        { type: "image_url", image_url: { url } },
        { type: "text", text: NOTICE_REQUEST },
      ]);
      const a = toNotice(first);
      if (!second) return { ...a, check: "single" };
      const b = toNotice(second);
      if (disagreements(a, b).length) return { ...a, check: "disagreed" };
      // A date only one read saw is not kept: it was seen once, not checked.
      return { ...a, check: "agreed", ...(a.nextDate && !b.nextDate ? { nextDate: undefined } : {}) };
    },

    async explain(input) {
      return toExplanation(await ask(ep, "explain", ExplainSchema, EXPLAIN_SYSTEM, explainRequest(input)));
    },

    async converse(input) {
      return toConversed(await ask(ep, "converse", ConverseSchema, CONVERSE_SYSTEM, converseRequest(input), TALK));
    },

    async speak(input) {
      const out = await ask(ep, "speak", SpeakSchema, SPEAK_SYSTEM, speakRequest(input), TALK, input.deadline);
      return out.text.trim() ? { text: out.text.trim() } : null;
    },

    async pickAction(input) {
      return ask(ep, "understand", CommandSchema, COMMAND_SYSTEM, commandRequest(input));
    },
  };
}
