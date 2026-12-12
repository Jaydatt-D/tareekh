// Several Firecrawl keys, used one after another (see key-ring.ts): a key
// that is out of credit (402), refused (401/403) or over its rate limit (429)
// is skipped at once, and the same lookup goes to the next key.

import { config } from "@/platform/config";
import { keyRing } from "@/adapters/key-ring";

const ring = keyRing("firecrawl", () => config.courts.firecrawlApiKeys, (k) => k);

export const firecrawlKeyOrder = (now?: number) => ring.order(now);

/** fetch() with the first working Firecrawl key; `init` builds the request for a key. */
export const firecrawlFetch = (url: string, init: (key: string) => RequestInit) => ring.fetch((key) => ({ url, init: init(key) }));

/** Tests: forget which keys were benched. */
export const resetFirecrawlKeys = () => ring.reset();
