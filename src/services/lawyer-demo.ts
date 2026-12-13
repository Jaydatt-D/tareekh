// The lawyer console's starting data: a lawyer, the clients who chose her,
// her updates (accepted, waiting and declined), her reminders, and requests
// in the volunteer queue. Built on the court cases the app already knows and
// laid down once, the first time the lawyer console or the operator's lawyer
// list is opened. Clients' ids are fixed, so it is never added twice; nothing
// here is ever sent by WhatsApp or Telegram (no phone numbers are stored).

import crypto from "node:crypto";
import type { CaseRecord, Lang, StageCode } from "@/core/domain/types";
import { addDays, todayIst } from "@/core/speech/format";
import { sampleCases } from "@/adapters/courts/sample-data";
import { config } from "@/platform/config";
import { store } from "@/platform/db";
import { checkPassword, hashPassword } from "@/services/lawyer-service";
import { assist } from "@/platform/repositories/assist";
import { caseDiary } from "@/platform/repositories/case-diary";
import { caseFile } from "@/platform/repositories/case-file";

export const DEMO_LAWYER = { name: "Adv. Meera Iyer", enrolment: "D/1842/2011", phone: undefined } as const;
const OTHER_LAWYER = { name: "Adv. Arjun Mehta", enrolment: "D/0977/2015" } as const;

/** A stable id per client, shaped like the app's own conversation ids. */
function ownerFor(cnr: string): string {
  const h = crypto.createHash("sha256").update(`tareekh-client:${cnr}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

/** Who the lawyer acts for in each case, and in which language they talk to the app. */
const CLIENTS: { cnr: string; side: "petitioner" | "respondent"; lang: Lang; since: number }[] = [
  { cnr: "BRPT010012342023", side: "petitioner", lang: "hi", since: 58 },
  { cnr: "DLND010009872019", side: "petitioner", lang: "hi", since: 41 },
  { cnr: "MHPU030078902024", side: "petitioner", lang: "mr", since: 36 },
  { cnr: "UPLK020034562023", side: "petitioner", lang: "hi", since: 30 },
  { cnr: "RJJP040011122024", side: "respondent", lang: "hi", since: 27 },
  { cnr: "GJAH020061232024", side: "petitioner", lang: "gu", since: 21 },
  { cnr: "TNCH010023452021", side: "petitioner", lang: "ta", since: 17 },
  { cnr: "KLER030017452023", side: "petitioner", lang: "ml", since: 12 },
  { cnr: "PBLD010022082024", side: "petitioner", lang: "pa", since: 6 },
];

/** What the lawyer wrote after a hearing, by the stage it was at. */
const NOTES: Partial<Record<StageCode, string>> = {
  written_statement: "Written statement filed; the other side asked for time to reply.",
  issues: "Issues framed by the court; our list of witnesses is due next.",
  plaintiff_evidence: "Our first witness examined; cross-examination continues.",
  defendant_evidence: "Their witness cross-examined; two more to go.",
  evidence: "Evidence recorded; documents marked as exhibits.",
  prosecution_evidence: "Prosecution witness examined; we cross-examine next time.",
  arguments: "Arguments heard in part; the court will hear the rest next date.",
  notice: "Notice served on the other side.",
};

const REMINDERS = [
  "Your hearing is on {date}. Please reach the court by 10:00 and bring your Aadhaar card.",
  "Please bring the original documents (sale deed and receipts) to the hearing on {date}.",
  "No need to come on {date}; I will appear for you. I will call you after the hearing.",
  "The court asked for the medical bills. Please send me copies before {date}.",
];

const at = (base: string, days: number) => addDays(base, days);
/** "Sunday, 13 December", as a lawyer would write it. */
const spoken = (day: string) => new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Kolkata" }).format(new Date(`${day}T12:00:00+05:30`));
const iso = (day: string, hour = 11) => `${day}T${String(hour).padStart(2, "0")}:30:00.000Z`;

/** The last hearing that has already happened, if any. */
function lastHeld(record: CaseRecord, today: string) {
  return [...record.hearings].reverse().find((h) => h.date < today);
}

/** Lays down the starting data once. Returns the lawyer's id. */
/** The demo lawyer's sign-in for judges, when the sign-in page may show it. */
export function demoLawyerLogin(): { enrolment: string; password: string } | undefined {
  const password = config.demoLawyerPassword;
  return config.showJudgeLogins && password ? { enrolment: DEMO_LAWYER.enrolment, password } : undefined;
}

/** DEMO_LAWYER_PASSWORD, when set, is the demo lawyer's password. */
async function setDemoPassword(): Promise<void> {
  const password = config.demoLawyerPassword;
  if (!password) return;
  const db = await store();
  const r = await db.get<{ password_hash: string | null }>("SELECT password_hash FROM lawyers WHERE enrolment = ?", DEMO_LAWYER.enrolment);
  if (r && !checkPassword(password, r.password_hash)) await db.run("UPDATE lawyers SET password_hash = ? WHERE enrolment = ?", hashPassword(password), DEMO_LAWYER.enrolment);
}

export async function ensureLawyerDemo(now: Date = new Date()): Promise<string> {
  const id = await seedLawyerDemo(now);
  await setDemoPassword();
  return id;
}

async function seedLawyerDemo(now: Date): Promise<string> {
  const db = await store();
  const existing = await db.get<{ id: string }>("SELECT id FROM lawyers WHERE enrolment = ?", DEMO_LAWYER.enrolment);
  if (existing) return existing.id;

  const today = todayIst(now);
  const records = new Map(sampleCases(now).map((r) => [r.cnr, r]));
  const lawyerId = crypto.randomUUID();
  const otherId = crypto.randomUUID();
  const created = iso(at(today, -70), 9);

  // The enrolment number is unique: if another request got here first, its
  // insert wins and this one stops.
  try {
    await db.run("INSERT INTO lawyers (id, name, enrolment, phone, password_hash, created_at) VALUES (?, ?, ?, NULL, NULL, ?)", lawyerId, DEMO_LAWYER.name, DEMO_LAWYER.enrolment, created);
  } catch {
    const won = await db.get<{ id: string }>("SELECT id FROM lawyers WHERE enrolment = ?", DEMO_LAWYER.enrolment);
    if (won) return won.id;
    throw new Error("could not set up the lawyer console");
  }
  {
    const t = db;
    if (!(await t.get("SELECT 1 FROM lawyers WHERE enrolment = ?", OTHER_LAWYER.enrolment))) {
      await t.run("INSERT INTO lawyers (id, name, enrolment, phone, password_hash, created_at) VALUES (?, ?, ?, NULL, NULL, ?)", otherId, OTHER_LAWYER.name, OTHER_LAWYER.enrolment, created);
    }

    let i = 0;
    for (const c of CLIENTS) {
      const record = records.get(c.cnr);
      if (!record) continue;
      const owner = ownerFor(c.cnr);
      const party = c.side === "petitioner" ? record.petitioners[0] : record.respondents[0];
      const name = party?.name ?? "Client";
      const since = at(today, -c.since);
      const link = await t.get<{ id: number | string }>(
        "INSERT INTO lawyer_clients (lawyer_id, owner_id, cnr, client_name, lang, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 'active', ?, ?) RETURNING id",
        lawyerId,
        owner,
        c.cnr,
        name,
        c.lang,
        iso(since, 6),
        iso(since, 6),
      );
      const linkId = Number(link!.id);
      const held = lastHeld(record, today);
      const next = record.nextHearing?.date;

      // An accepted update after the last hearing: it is in the client's diary.
      if (held && next && next > held.date) {
        const note = NOTES[held.stage] ?? "Matter called; next date given by the court.";
        const decided = iso(at(held.date, 1), 8);
        await t.run(
          `INSERT INTO case_update_requests (link_id, lawyer_id, owner_id, cnr, happened_on, stage, next_date, next_stage, note, status, created_at, decided_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'accepted', ?, ?)`,
          linkId,
          lawyerId,
          owner,
          c.cnr,
          held.date,
          held.stage,
          next,
          record.nextHearing?.stage ?? null,
          note,
          iso(held.date, 12),
          decided,
        );
        await caseDiary.add(owner, c.cnr, { happenedOn: held.date, stage: held.stage, nextDate: next, nextStage: record.nextHearing?.stage, note }, "lawyer", decided);
      }

      // Some updates still wait for the client, and one was declined.
      if (i % 3 === 1 && held) {
        await t.run(
          `INSERT INTO case_update_requests (link_id, lawyer_id, owner_id, cnr, happened_on, stage, next_date, next_stage, note, status, created_at)
           VALUES (?, ?, ?, ?, ?, NULL, NULL, NULL, ?, 'pending', ?)`,
          linkId,
          lawyerId,
          owner,
          c.cnr,
          held.date,
          "Certified copy of the order applied for; it should be ready in a week.",
          iso(at(today, -1 - (i % 2)), 10),
        );
      }
      if (i === 4 && held) {
        await t.run(
          `INSERT INTO case_update_requests (link_id, lawyer_id, owner_id, cnr, happened_on, stage, next_date, next_stage, note, status, created_at, decided_at)
           VALUES (?, ?, ?, ?, ?, NULL, NULL, NULL, ?, 'declined', ?, ?)`,
          linkId,
          lawyerId,
          owner,
          c.cnr,
          held.date,
          "Settlement talks started with the other side.",
          iso(at(today, -5), 10),
          iso(at(today, -4), 15),
        );
      }

      // Reminders: before the next hearing, some already seen.
      if (next) {
        for (let k = 0; k < 1 + (i % 2); k++) {
          const sendOn = at(today, -k * 3 - (i % 3));
          const text = REMINDERS[(i + k) % REMINDERS.length].replace("{date}", spoken(next));
          await t.run(
            "INSERT INTO lawyer_messages (link_id, lawyer_id, owner_id, cnr, kind, text, send_on, seen_at, created_at) VALUES (?, ?, ?, ?, 'reminder', ?, ?, ?, ?)",
            linkId,
            lawyerId,
            owner,
            c.cnr,
            text,
            sendOn,
            k > 0 || i % 2 === 0 ? iso(sendOn, 14) : null,
            iso(sendOn, 4),
          );
        }
      }

      // The client's own case file has the case, as if they had looked it up.
      await caseFile.record(owner, { cnr: c.cnr, title: `${record.petitioners[0]?.name ?? ""} vs ${record.respondents[0]?.name ?? ""}`, court: record.court.local?.en ?? record.court.name, nextDate: next }, iso(since, 6));
      i++;
    }

    // The volunteer queue: one waiting, one taken by this lawyer, one taken
    // by a colleague, one done.
    const queue: { kind: "find_case" | "legal_aid"; lang: Lang; said: string; hoursAgo: number; claim?: string; resolved?: string }[] = [
      { kind: "find_case", lang: "hi", said: "मेरे पिताजी का ज़मीन वाला केस गया कोर्ट में चल रहा है, नंबर नहीं पता", hoursAgo: 5 },
      { kind: "legal_aid", lang: "hi", said: "पति ने घर से निकाल दिया है, मुझे मुफ़्त वकील चाहिए", hoursAgo: 20, claim: lawyerId },
      { kind: "find_case", lang: "bn", said: "আমার ভাইয়ের মামলা হাওড়া কোর্টে, তারিখ জানতে চাই", hoursAgo: 30, claim: otherId },
      { kind: "find_case", lang: "mr", said: "पुणे कोर्टात माझ्या घराचा दावा आहे, केस नंबर हरवला", hoursAgo: 52, resolved: "MHPU030078902024" },
    ];
    for (const q of queue) {
      const a = await assist.create({ kind: q.kind, lang: q.lang, details: { said: q.said } });
      const when = new Date(now.getTime() - q.hoursAgo * 3600_000).toISOString();
      await t.run(
        "UPDATE assist_requests SET created_at = ?, updated_at = ?, claimed_by = ?, status = ?, resolved_cnr = ? WHERE id = ?",
        when,
        when,
        q.claim ?? (q.resolved ? lawyerId : null),
        q.resolved ? "resolved" : "open",
        q.resolved ?? null,
        a.id,
      );
    }
  }
  return lawyerId;
}
