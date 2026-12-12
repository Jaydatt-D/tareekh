// Multilingual sentence embeddings on Cloudflare Workers AI (bge-m3), for the
// meaning match (core/nlu/meaning.ts). Same accounts and free allowance as
// the chat models, tried one after another (cloudflare.ts).

import { config } from "@/platform/config";
import { withTimeout } from "@/adapters/abort";
import { cloudflareAccounts } from "./cloudflare";

export const EMBEDDING_MODEL = "@cf/baai/bge-m3";

/** One vector per text, in order. */
export async function embed(texts: string[], ms: number): Promise<number[][]> {
  const signal = withTimeout(ms);
  const res = await cloudflareAccounts.fetch((a) => ({
    url: `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(a.accountId)}/ai/run/${EMBEDDING_MODEL}`,
    init: { method: "POST", headers: { Authorization: `Bearer ${a.apiToken}`, "Content-Type": "application/json" }, body: JSON.stringify({ text: texts }), signal },
  }));
  if (!res.ok) throw new Error(`embeddings ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const body = (await res.json()) as { result?: { data?: number[][] }; data?: number[][] };
  const data = body.result?.data ?? body.data;
  if (!Array.isArray(data) || data.length !== texts.length) throw new Error("embeddings: wrong shape");
  return data;
}

export const embeddingsConfigured = () => config.cloudflare.configured;
