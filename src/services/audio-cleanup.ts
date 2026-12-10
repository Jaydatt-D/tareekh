// Deletes voice clips nobody can use any more: one-off replies a day after
// they were made. Fixed phrases were stored without an expiry and stay.
// Runs at start-up and hourly (instrumentation-node).

import { log } from "@/platform/logger";
import { audioStore } from "@/platform/repositories/audio";

export async function purgeAudio(now = new Date()): Promise<number> {
  const removed = await audioStore.purge(now);
  if (removed) log.info("voice clips deleted", { component: "audio", removed });
  return removed;
}
