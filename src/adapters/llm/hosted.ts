// More free model rungs behind Cloudflare: Groq, Google Gemini and OpenRouter's
// free models. Each speaks the OpenAI-style /chat/completions, so each is the
// same adapter (chat-completions.ts) with its own address, models and keys.
//
// Several keys per service (GROQ_API_KEY_2 … _20): a refused key (401, 402,
// 403, 429) is benched and the same request goes straight to the next key
// (key-ring.ts). A busy or used-up service fails over to the next rung in the
// provider ladder (adapters/index.ts), so a visitor never drops to the rules
// floor just because one free allowance ran out.

import { config } from "@/platform/config";
import { keyRing, type KeyRing } from "@/adapters/key-ring";
import type { LlmProvider } from "@/ports";
import { chatCompletionsLlm } from "./chat-completions";

type Hosted = { apiKeys: string[]; models: string[] };

function hostedLlm(opts: { id: string; name: string; url: string; settings: () => Hosted; extra?: (model: string) => Record<string, unknown> | undefined; headers?: Record<string, string> }): { llm: LlmProvider; keys: KeyRing<string> } {
  const keys = keyRing(opts.id, () => opts.settings().apiKeys, (k) => k);
  const llm = chatCompletionsLlm({
    id: opts.id,
    name: opts.name,
    url: () => opts.url,
    headers: () => ({ Authorization: `Bearer ${opts.settings().apiKeys[0] ?? ""}`, ...opts.headers }),
    send: (body, signal) =>
      keys.fetch((key) => ({
        url: opts.url,
        init: { method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", ...opts.headers }, body, signal },
      })),
    models: () => opts.settings().models,
    extra: opts.extra,
  });
  return { llm, keys };
}

/** Groq: gpt-oss thinks first; "low" keeps a one-line answer under a second. */
export const groq = hostedLlm({
  id: "groq",
  name: "Groq",
  url: "https://api.groq.com/openai/v1/chat/completions",
  settings: () => config.groq,
  // Only gpt-oss takes reasoning_effort "low"; other Groq models refuse it.
  extra: (model) => (model.startsWith("openai/gpt-oss") ? { reasoning_effort: "low" } : undefined),
});

/** Gemini's OpenAI-compatible endpoint. Thinking can't be turned off on every Flash model, so it is kept "low". */
export const gemini = hostedLlm({
  id: "gemini",
  name: "Gemini",
  url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
  settings: () => config.gemini,
  // Thinking models (2.5 and later, and the -latest aliases); older Flash models don't think.
  extra: (model) => (/latest|gemini-(2\.5|[3-9])/.test(model) ? { reasoning_effort: "low" } : undefined),
});

/** OpenRouter: free models only (openrouter/free, or ids ending in :free), so nothing is ever billed. */
export const openrouter = hostedLlm({
  id: "openrouter",
  name: "OpenRouter",
  url: "https://openrouter.ai/api/v1/chat/completions",
  settings: () => ({ apiKeys: config.openrouter.apiKeys, models: config.openrouter.models.filter((m) => m === "openrouter/free" || m.endsWith(":free")) }),
  headers: { "X-Title": "Tareekh" },
});

/** In ladder order, after Cloudflare. */
export const HOSTED_LLMS = [
  { provider: groq.llm, settings: () => config.groq, label: "Groq (fast open models)", keys: "GROQ_API_KEY", docs: "https://console.groq.com/docs" },
  { provider: gemini.llm, settings: () => config.gemini, label: "Gemini (Google AI Studio)", keys: "GEMINI_API_KEY", docs: "https://ai.google.dev/gemini-api/docs/openai" },
  { provider: openrouter.llm, settings: () => config.openrouter, label: "Free models (OpenRouter)", keys: "OPENROUTER_API_KEY", docs: "https://openrouter.ai/docs" },
] as const;

/** Tests: forget which keys were benched. */
export function resetHostedKeys(): void {
  for (const h of [groq, gemini, openrouter]) h.keys.reset();
}
