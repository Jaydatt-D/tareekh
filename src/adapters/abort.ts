/** An adapter's own time limit, combined with the ladder's signal when it has one. */
export function withTimeout(ms: number, signal?: AbortSignal): AbortSignal {
  const limit = AbortSignal.timeout(ms);
  return signal ? AbortSignal.any([limit, signal]) : limit;
}
