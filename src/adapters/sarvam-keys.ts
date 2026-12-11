// Several Sarvam keys, used one after another (see key-ring.ts): a refused
// key is skipped at once and the same request goes to the next one.

import { config } from "@/platform/config";
import { keyRing } from "@/adapters/key-ring";

const ring = keyRing("sarvam", () => config.sarvam.apiKeys, (k) => k);

export const sarvamKeyOrder = (now?: number) => ring.order(now);

/** fetch() with the first working Sarvam key; `init` builds the request for a key. */
export const sarvamFetch = (url: string, init: (key: string) => RequestInit) => ring.fetch((key) => ({ url, init: init(key) }));

/** Tests: forget which keys were benched. */
export const resetSarvamKeys = () => ring.reset();
