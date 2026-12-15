// A demo person's account for anyone to try the app with, shown on the sign-in
// screen while SHOW_DEMO_LOGINS=1: an ID and a name (accounts have no
// password), with a few cases already in its case file.

import { sampleCases } from "@/adapters/courts/sample-data";
import { config } from "@/platform/config";
import { nowIso, store } from "@/platform/db";
import { caseFile } from "@/platform/repositories/case-file";
import { ownerOfUser } from "@/services/accounts";

export const DEMO_PERSON = { id: "ram-demo", name: "Ram Prasad" } as const;
const CASES = ["BRPT010012342023", "BRPU020045672022", "UPLK020034562023"];

/** The demo person's sign-in, when the sign-in screen may show it (and the account is ready). */
export async function demoPersonLogin(): Promise<{ id: string; name: string } | undefined> {
  if (!config.showDemoLogins) return undefined;
  await ensureDemoPerson().catch(() => undefined);
  return { ...DEMO_PERSON };
}

/** The account, with its cases, made once. */
export async function ensureDemoPerson(now: Date = new Date()): Promise<void> {
  const db = await store();
  const made = (await db.run("INSERT INTO users (id, name, created_at) VALUES (?, ?, ?) ON CONFLICT(id) DO NOTHING", DEMO_PERSON.id, DEMO_PERSON.name, nowIso())) > 0;
  if (!made) return;
  const owner = ownerOfUser(DEMO_PERSON);
  const records = new Map(sampleCases(now).map((r) => [r.cnr, r]));
  for (const cnr of CASES) {
    const r = records.get(cnr);
    if (!r) continue;
    await caseFile.record(owner, { cnr, title: `${r.petitioners[0]?.name ?? ""} vs ${r.respondents[0]?.name ?? ""}`, court: r.court.local?.en ?? r.court.name, nextDate: r.nextHearing?.date });
  }
}
