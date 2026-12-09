// How a saved answer is found again: the same key on the server, which saves
// the answers, and in the browser, which uses them when the network is gone.

export type OfflineInput = { text?: string; action?: string; choice?: string };

/** `confirming`: the case the last answer asked "is this your case?" about. */
export function offlineKey(input: OfflineInput, confirming?: string): string | undefined {
  if (input.action === "sample_order") return "sample_order";
  if (input.action === "yes") return confirming ? `yes:${confirming}` : undefined;
  if (input.action) return undefined;
  const text = input.text?.normalize("NFC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
  return text ? `text:${text}` : undefined;
}
