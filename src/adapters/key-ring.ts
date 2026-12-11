// Several keys (or account + token pairs) for one service, used one after
// another. A key that is refused (out of credit 402, invalid 401/403, over its
// limit or free allowance 429) is benched, and the same request goes straight
// to the next key within the same call, so the person never notices. A
// benched key is skipped by later requests until its bench time is over, so
// they go to a working key first, with no extra wait. Network errors, timeouts
// and server errors are not the key's fault: they are not retried here (the
// provider ladder handles them).

import { log } from "@/platform/logger";

/** How long a refused key is skipped. Out of credit lasts until someone tops up. */
const BENCH_MS: Record<number, number> = { 401: 6 * 3600_000, 402: 6 * 3600_000, 403: 6 * 3600_000, 429: 60_000 };

export type KeyRing<K> = {
  /** Keys to try now: the ones not benched first, then the benched ones (soonest back first) as a last resort. */
  order(now?: number): K[];
  /**
   * fetch() with the first working key. `request` gives the URL and request
   * for a key (a fresh body each time). Returns the first response that is
   * not a key refusal, or the last refusal when every key was refused.
   */
  fetch(request: (key: K) => { url: string; init: RequestInit }): Promise<Response>;
  /** Tests: forget which keys were benched. */
  reset(): void;
};

/**
 * `id` names a key uniquely (it is never logged: logs say "key 2 of 3").
 * A refusal that also means "allowance used up for the day" (Cloudflare's
 * 429 code 4006) is benched for `dailyMs` when given.
 */
export function keyRing<K>(name: string, keys: () => K[], id: (k: K) => string, opts: { dailyMs?: number } = {}): KeyRing<K> {
  const benchedUntil = new Map<string, number>();
  const until = (k: K) => benchedUntil.get(id(k)) ?? 0;
  const label = (all: K[], k: K) => `key ${all.findIndex((x) => id(x) === id(k)) + 1} of ${all.length}`;
  const order = (now = Date.now()) => {
    const all = keys();
    return [...all.filter((k) => until(k) <= now), ...all.filter((k) => until(k) > now).sort((a, b) => until(a) - until(b))];
  };
  return {
    order,
    async fetch(request) {
      const all = keys();
      let last: Response | undefined;
      for (const key of order()) {
        const { url, init } = request(key);
        const res = await fetch(url, init);
        let bench = BENCH_MS[res.status];
        if (!bench) {
          if (benchedUntil.delete(id(key))) log.info(`${name} key works again`, { component: name, key: label(all, key) });
          return res;
        }
        const why = await res.clone().text().catch(() => "");
        if (opts.dailyMs && /daily free allocation|\b4006\b/i.test(why)) bench = opts.dailyMs;
        benchedUntil.set(id(key), Date.now() + bench);
        log.warn(`${name} key refused, trying the next one`, { component: name, key: label(all, key), status: res.status, why: why.slice(0, 160) });
        last = res;
      }
      if (!last) throw new Error(`${name}: no key set`);
      return last;
    },
    reset: () => benchedUntil.clear(),
  };
}
