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

import { config } from "@/platform/config";
import { chatCompletionsLlm } from "./chat-completions";

export { jsonIn } from "./chat-completions";

export const cloudflareLlm = chatCompletionsLlm({
  id: "cloudflare",
  name: "Workers AI",
  url: () => `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(config.cloudflare.accountId ?? "")}/ai/v1/chat/completions`,
  headers: () => ({ Authorization: `Bearer ${config.cloudflare.apiToken}` }),
  models: () => config.cloudflare.models,
  // Gemma 4 thinks first by default: in testing about 7 s and ten times the
  // Neurons for a one-line answer, against 0.6 s without.
  extra: { chat_template_kwargs: { enable_thinking: false } },
});
