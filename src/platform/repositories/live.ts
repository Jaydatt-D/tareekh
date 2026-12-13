// What changed, as one short string: counts and newest ids or times of the
// tables a page shows. A page asks every few seconds and redraws only when
// the string changes. Nothing about anyone is in it, only how much there is.

import crypto from "node:crypto";
import { store } from "@/platform/db";
import { todayIst } from "@/core/speech/format";

export type LiveScope = "person" | "lawyer" | "console";

const PERSON = [
  "SELECT COUNT(*) AS v FROM case_update_requests",
  "SELECT MAX(id) AS v FROM case_update_requests",
  "SELECT MAX(decided_at) AS v FROM case_update_requests",
  "SELECT COUNT(*) AS v FROM lawyer_messages",
  "SELECT MAX(id) AS v FROM lawyer_messages",
  // A client opening a reminder or note: "Seen" on the lawyer's pages.
  "SELECT MAX(seen_at) AS v FROM lawyer_messages",
  "SELECT COUNT(seen_at) AS v FROM lawyer_messages",
  "SELECT COUNT(*) AS v FROM case_diary",
  "SELECT MAX(id) AS v FROM case_diary",
  "SELECT COUNT(*) AS v FROM lawyer_clients",
  "SELECT MAX(updated_at) AS v FROM lawyer_clients",
  "SELECT COUNT(*) AS v FROM my_cases",
  "SELECT MAX(updated_at) AS v FROM my_cases",
  "SELECT COUNT(*) AS v FROM case_file",
  "SELECT COUNT(*) AS v FROM subscriptions WHERE active = 1",
];
const LAWYER = [...PERSON, "SELECT COUNT(*) AS v FROM assist_requests", "SELECT MAX(updated_at) AS v FROM assist_requests"];
const CONSOLE = [
  ...LAWYER,
  "SELECT COUNT(*) AS v FROM outbox",
  "SELECT MAX(id) AS v FROM outbox",
  "SELECT MAX(sent_at) AS v FROM outbox",
  "SELECT COUNT(*) AS v FROM outbox WHERE status = 'pending'",
  // A reminder sent, failed or tried again moves between Pending and Sent.
  "SELECT COUNT(*) AS v FROM outbox WHERE status IN ('sent', 'simulated')",
  "SELECT COUNT(*) AS v FROM outbox WHERE status = 'failed'",
  "SELECT COUNT(*) AS v FROM outbox WHERE status = 'sending'",
  "SELECT SUM(attempts) AS v FROM outbox",
  "SELECT MAX(id) AS v FROM turns",
];
const QUERIES: Record<LiveScope, string[]> = { person: PERSON, lawyer: LAWYER, console: CONSOLE };

// One answer per scope for a moment: many open pages cost one read.
const recent = new Map<LiveScope, { at: number; v: string }>();
const FRESH_MS = 1500;

export async function liveVersion(scope: LiveScope): Promise<string> {
  const hit = recent.get(scope);
  if (hit && Date.now() - hit.at < FRESH_MS) return hit.v;
  const db = await store();
  const parts = await Promise.all(QUERIES[scope].map((q) => db.get<{ v: unknown }>(q).then((r) => String(r?.v ?? ""), () => "?")));
  // The day too: a reminder set for today goes from "Pending" to "Sent" when
  // the day comes, with nothing written anywhere.
  const v = crypto.createHash("sha1").update([todayIst(), ...parts].join("|")).digest("hex").slice(0, 16);
  recent.set(scope, { at: Date.now(), v });
  return v;
}

/** Tests: forget the last answers. */
export function resetLive(): void {
  recent.clear();
}
