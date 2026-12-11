// Free models on Cloudflare Workers AI, used when CLOUDFLARE_ACCOUNT_ID and
// CLOUDFLARE_API_TOKEN are set (token permission: Account > Workers AI > Read).
// Every Cloudflare account gets 10,000 free Neurons a day; on the free plan,
// requests fail once they are used up, and the next provider takes over.
// The default model, Gemma 4 26B, reads photos (including handwriting and
// Indian scripts). CLOUDFLARE_AI_USE decides which jobs it gets: photos and
// understanding loose speech by default, not explaining. In testing a free
// model named the wrong side as the one to be paid,
// which the Fact Guard cannot see, so the Order Reader explains what the photo
// says, not the model.

//
// Several accounts (CLOUDFLARE_ACCOUNT_ID_2 / CLOUDFLARE_API_TOKEN_2 …) give
// several free allowances: when one is used up or refused, the same request
// goes straight to the next account (key-ring.ts), and that account is skipped
// until the allowance comes back at 00:00 UTC.

import { config } from "@/platform/config";
import { keyRing } from "@/adapters/key-ring";
import { chatCompletionsLlm } from "./chat-completions";

type Account = { accountId: string; apiToken: string };
const chatUrl = (a: Account | undefined) => `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(a?.accountId ?? "")}/ai/v1/chat/completions`;

/** Until the next 00:00 UTC, when Cloudflare gives the free allowance back. */
const untilMidnightUtc = () => {
  const now = new Date();
  return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1) - now.getTime();
};

export const cloudflareAccounts = keyRing<Account>("cloudflare", () => config.cloudflare.accounts, (a) => `${a.accountId}:${a.apiToken}`, {
  get dailyMs() {
    return untilMidnightUtc();
  },
});

export { jsonIn } from "./chat-completions";

export const cloudflareLlm = chatCompletionsLlm({
  id: "cloudflare",
  name: "Workers AI",
  url: () => chatUrl(config.cloudflare.accounts[0]),
  headers: () => ({ Authorization: `Bearer ${config.cloudflare.apiToken}` }),
  send: (body, signal) =>
    cloudflareAccounts.fetch((a) => ({
      url: chatUrl(a),
      init: { method: "POST", headers: { Authorization: `Bearer ${a.apiToken}`, "Content-Type": "application/json" }, body, signal },
    })),
  models: () => config.cloudflare.models,
  // Gemma 4 thinks first by default: in testing about 7 s and ten times the
  // Neurons for a one-line answer, against 0.6 s without.
  extra: { chat_template_kwargs: { enable_thinking: false } },
});
