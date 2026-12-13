// Lawyers: their own sign-in, the clients who chose them, and updates the
// client must accept.
//
// - A lawyer sees a case only after its owner gives them a short code from the
//   case page: the code is the client's consent, and the client can remove the
//   lawyer at any time.
// - A lawyer's update (a hearing, the next date, a note) waits until the client
//   accepts it. Only then is it written to the client's case diary, marked
//   "from your lawyer"; the court record stays the source of truth.
// - A lawyer's reminders and notes stay in the app (the client's case page):
//   the same court case can be in many people's case files, so they are never
//   sent by WhatsApp or Telegram from here.

import crypto from "node:crypto";
import type { CaseRecord, Lang, StageCode } from "@/core/domain/types";
import { draftProblem, type DiaryDraft } from "@/core/diary/overlay";
import { addDays, todayIst } from "@/core/speech/format";
import { AppError } from "@/platform/errors";
import { nowIso, num, store, type Store } from "@/platform/db";
import { assist } from "@/platform/repositories/assist";
import { caseDiary, isStageCode } from "@/platform/repositories/case-diary";
import { caseService } from "@/services/case-service";
import { myCases } from "@/platform/repositories/my-cases";
import { afterChange } from "@/services/case-updates";

export type Lawyer = { id: string; name: string; enrolment: string; phone?: string; hasPassword: boolean; createdAt: string };
export type LinkStatus = "active" | "removed";
export type ClientLink = { id: number; lawyerId: string; ownerId: string; cnr: string; clientName: string; lang: Lang; status: LinkStatus; createdAt: string; updatedAt: string };
export type RequestStatus = "pending" | "accepted" | "declined" | "expired";
export type UpdateRequest = {
  id: number;
  linkId: number;
  lawyerId: string;
  lawyerName?: string;
  ownerId: string;
  cnr: string;
  draft: DiaryDraft;
  status: RequestStatus;
  createdAt: string;
  decidedAt?: string;
};
export type MessageKind = "reminder" | "note";
export type LawyerMessage = { id: number; linkId: number; lawyerId: string; lawyerName?: string; cnr: string; kind: MessageKind; text: string; sendOn: string; seenAt?: string; createdAt: string };

/** An update the client has not answered in this long expires. */
export const REQUEST_DAYS = 7;
const SESSION_HOURS = 12;
const INVITE_HOURS = 48;
/** 32 letters and digits, none that look alike; 256 % 32 = 0, so each is equally likely. */
const CODE_LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const SHARE_MINUTES = 30;
/** Reminders and notes a lawyer may send in a day, across all clients. */
export const MESSAGES_PER_DAY = 200;
/** A note or reminder to a client: long enough for a list of documents to bring. */
export const MESSAGE_MAX = 1000;

const sha = (kind: string, v: string) => crypto.createHash("sha256").update(`tareekh-lawyer-${kind}:${v}`).digest("hex");
const hoursFromNow = (h: number) => new Date(Date.now() + h * 3600_000).toISOString();

// ---------------------------------------------------------------------------
// Passwords: scrypt, with a per-password salt.

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16);
  const key = crypto.scryptSync(password, salt, 32);
  return `scrypt$${salt.toString("hex")}$${key.toString("hex")}`;
}

export function checkPassword(password: string, stored: string | null | undefined): boolean {
  const [scheme, saltHex, keyHex] = (stored ?? "").split("$");
  if (scheme !== "scrypt" || !saltHex || !keyHex) return false;
  const want = Buffer.from(keyHex, "hex");
  const got = crypto.scryptSync(password, Buffer.from(saltHex, "hex"), want.length);
  return crypto.timingSafeEqual(want, got);
}

// ---------------------------------------------------------------------------
// Rows

type LawyerRow = { id: string; name: string; enrolment: string; phone: string | null; password_hash: string | null; created_at: string };
const toLawyer = (r: LawyerRow): Lawyer => ({ id: r.id, name: r.name, enrolment: r.enrolment, ...(r.phone ? { phone: r.phone } : {}), hasPassword: Boolean(r.password_hash), createdAt: r.created_at });

type LinkRow = { id: number | string; lawyer_id: string; owner_id: string; cnr: string; client_name: string; lang: string; status: string; created_at: string; updated_at: string };
const toLink = (r: LinkRow): ClientLink => ({
  id: num(r.id),
  lawyerId: r.lawyer_id,
  ownerId: r.owner_id,
  cnr: r.cnr,
  clientName: r.client_name,
  lang: r.lang as Lang,
  status: r.status as LinkStatus,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

type RequestRow = {
  id: number | string;
  link_id: number | string;
  lawyer_id: string;
  lawyer_name?: string | null;
  owner_id: string;
  cnr: string;
  happened_on: string;
  stage: string | null;
  next_date: string | null;
  next_stage: string | null;
  note: string | null;
  status: string;
  created_at: string;
  decided_at: string | null;
};
function toRequest(r: RequestRow, now = Date.now()): UpdateRequest {
  const old = now - Date.parse(r.created_at) > REQUEST_DAYS * 86_400_000;
  const status = r.status === "pending" && old ? "expired" : (r.status as RequestStatus);
  const draft: DiaryDraft = { happenedOn: r.happened_on };
  if (isStageCode(r.stage)) draft.stage = r.stage;
  if (r.next_date) draft.nextDate = r.next_date;
  if (isStageCode(r.next_stage)) draft.nextStage = r.next_stage;
  if (r.note) draft.note = r.note;
  return {
    id: num(r.id),
    linkId: num(r.link_id),
    lawyerId: r.lawyer_id,
    ...(r.lawyer_name ? { lawyerName: r.lawyer_name } : {}),
    ownerId: r.owner_id,
    cnr: r.cnr,
    draft,
    status,
    createdAt: r.created_at,
    ...(r.decided_at ? { decidedAt: r.decided_at } : {}),
  };
}

type MessageRow = { id: number | string; link_id: number | string; lawyer_id: string; lawyer_name?: string | null; cnr: string; kind: string; text: string; send_on: string; seen_at: string | null; created_at: string };
const toMessage = (r: MessageRow): LawyerMessage => ({
  id: num(r.id),
  linkId: num(r.link_id),
  lawyerId: r.lawyer_id,
  ...(r.lawyer_name ? { lawyerName: r.lawyer_name } : {}),
  cnr: r.cnr,
  kind: r.kind === "note" ? "note" : "reminder",
  text: r.text,
  sendOn: r.send_on,
  ...(r.seen_at ? { seenAt: r.seen_at } : {}),
  createdAt: r.created_at,
});

// ---------------------------------------------------------------------------
// Accounts and sign-in

async function lawyerById(db: Store, id: string): Promise<Lawyer | undefined> {
  const r = await db.get<LawyerRow>("SELECT * FROM lawyers WHERE id = ?", id);
  return r ? toLawyer(r) : undefined;
}

export const lawyerAccounts = {
  async list(): Promise<Lawyer[]> {
    return (await (await store()).all<LawyerRow>("SELECT * FROM lawyers ORDER BY created_at")).map(toLawyer);
  },

  async get(id: string): Promise<Lawyer | undefined> {
    return lawyerById(await store(), id);
  },

  /** A new lawyer, with no password yet: they set one with an invite code. */
  async create(input: { name: string; enrolment: string; phone?: string }, now = nowIso()): Promise<Lawyer> {
    const name = input.name.trim().slice(0, 80);
    const enrolment = input.enrolment.trim().toUpperCase().slice(0, 40);
    if (!name || !enrolment) throw new AppError("INVALID_INPUT", "A name and an enrolment number are needed.");
    const db = await store();
    if (await db.get("SELECT 1 FROM lawyers WHERE enrolment = ?", enrolment)) throw new AppError("INVALID_INPUT", "A lawyer with this enrolment number already exists.");
    const id = crypto.randomUUID();
    await db.run("INSERT INTO lawyers (id, name, enrolment, phone, password_hash, created_at) VALUES (?, ?, ?, ?, NULL, ?)", id, name, enrolment, input.phone?.trim() || null, now);
    return (await lawyerById(db, id))!;
  },

  /** A one-time code (48 h) the lawyer uses to set their password. Shown once. */
  async invite(lawyerId: string): Promise<{ code: string; expiresAt: string }> {
    const db = await store();
    if (!(await lawyerById(db, lawyerId))) throw new AppError("NOT_FOUND");
    // No 0/O or 1/I: a code read out over the phone or copied by hand can't be misread.
    const code = Array.from(crypto.randomBytes(8), (b) => CODE_LETTERS[b % CODE_LETTERS.length]).join("");
    const expiresAt = hoursFromNow(INVITE_HOURS);
    await db.run("DELETE FROM lawyer_invites WHERE lawyer_id = ?", lawyerId);
    await db.run("INSERT INTO lawyer_invites (code_hash, lawyer_id, expires_at) VALUES (?, ?, ?)", sha("invite", code), lawyerId, expiresAt);
    return { code, expiresAt };
  },

  /** Sets the password from an invite code; the code works once. */
  async join(code: string, password: string): Promise<Lawyer> {
    if (password.length < 10) throw new AppError("INVALID_INPUT", "Use at least 10 characters.");
    const db = await store();
    return db.tx(async (t) => {
      const row = await t.get<{ lawyer_id: string; expires_at: string }>("SELECT lawyer_id, expires_at FROM lawyer_invites WHERE code_hash = ?", sha("invite", code.replace(/[^A-Za-z0-9]/g, "").toUpperCase()));
      if (!row || row.expires_at < nowIso()) throw new AppError("UNAUTHORIZED", "That code is wrong or has expired. Ask for a new one.");
      await t.run("DELETE FROM lawyer_invites WHERE code_hash = ?", sha("invite", code.replace(/[^A-Za-z0-9]/g, "").toUpperCase()));
      await t.run("UPDATE lawyers SET password_hash = ? WHERE id = ?", hashPassword(password), row.lawyer_id);
      return (await lawyerById(t, row.lawyer_id))!;
    });
  },

  /** A session token for the cookie, or null for a wrong enrolment number or password. */
  async signIn(enrolment: string, password: string): Promise<string | null> {
    const db = await store();
    const r = await db.get<LawyerRow>("SELECT * FROM lawyers WHERE enrolment = ?", enrolment.trim().toUpperCase());
    // The same work for a missing account, so timing does not tell which numbers exist.
    const ok = checkPassword(password, r?.password_hash ?? "scrypt$00$00");
    if (!r || !ok) return null;
    const token = crypto.randomBytes(32).toString("base64url");
    await db.run("DELETE FROM lawyer_sessions WHERE expires_at < ?", nowIso());
    await db.run("INSERT INTO lawyer_sessions (token_hash, lawyer_id, expires_at) VALUES (?, ?, ?)", sha("session", token), r.id, hoursFromNow(SESSION_HOURS));
    return token;
  },

  async fromToken(token: string | undefined | null): Promise<Lawyer | null> {
    if (!token || !/^[A-Za-z0-9_-]{20,100}$/.test(token)) return null;
    const db = await store();
    const s = await db.get<{ lawyer_id: string; expires_at: string }>("SELECT lawyer_id, expires_at FROM lawyer_sessions WHERE token_hash = ?", sha("session", token));
    if (!s || s.expires_at < nowIso()) return null;
    return (await lawyerById(db, s.lawyer_id)) ?? null;
  },

  async signOut(token: string): Promise<void> {
    await (await store()).run("DELETE FROM lawyer_sessions WHERE token_hash = ?", sha("session", token));
  },
};

export const LAWYER_COOKIE = "tareekh_lawyer";

export function lawyerToken(cookieHeader: string | null): string | null {
  return cookieHeader?.match(new RegExp(`(?:^|;\\s*)${LAWYER_COOKIE}=([A-Za-z0-9_-]+)`))?.[1] ?? null;
}

// ---------------------------------------------------------------------------
// The client's side: consent, updates to accept, messages

export const clientSide = {
  /** A 6-digit code the client gives their lawyer (30 minutes). Giving it is the consent. */
  async shareCode(ownerId: string, cnr: string, lang: Lang, clientName?: string): Promise<{ code: string; expiresAt: string }> {
    const db = await store();
    const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
    const expiresAt = new Date(Date.now() + SHARE_MINUTES * 60_000).toISOString();
    await db.run("DELETE FROM lawyer_share_codes WHERE owner_id = ? AND cnr = ?", ownerId, cnr);
    await db.run(
      "INSERT INTO lawyer_share_codes (code_hash, owner_id, cnr, client_name, lang, expires_at) VALUES (?, ?, ?, ?, ?, ?)",
      sha("share", code),
      ownerId,
      cnr,
      clientName?.trim().slice(0, 80) || null,
      lang,
      expiresAt,
    );
    return { code, expiresAt };
  },

  /** The lawyers following this case. A link belongs to the case, not to whoever shared the code. */
  async lawyers(cnr: string): Promise<(ClientLink & { lawyerName: string; enrolment: string })[]> {
    const rows = await (await store()).all<LinkRow & { name: string; enrolment: string }>(
      "SELECT c.*, l.name, l.enrolment FROM lawyer_clients c JOIN lawyers l ON l.id = c.lawyer_id WHERE c.cnr = ? AND c.status = 'active' ORDER BY c.id",
      cnr,
    );
    return rows.map((r) => ({ ...toLink(r), lawyerName: r.name, enrolment: r.enrolment }));
  },

  async remove(cnr: string, linkId: number): Promise<boolean> {
    const db = await store();
    const n = await db.run("UPDATE lawyer_clients SET status = 'removed', updated_at = ? WHERE id = ? AND cnr = ? AND status = 'active'", nowIso(), linkId, cnr);
    // Their unanswered updates go with them.
    if (n) await db.run("UPDATE case_update_requests SET status = 'declined', decided_at = ? WHERE link_id = ? AND status = 'pending'", nowIso(), linkId);
    return n > 0;
  },

  /** Updates on this case waiting for a yes, newest first. */
  async pending(cnr: string): Promise<UpdateRequest[]> {
    const rows = await (await store()).all<RequestRow>(
      `SELECT r.*, l.name AS lawyer_name FROM case_update_requests r JOIN lawyers l ON l.id = r.lawyer_id
       JOIN lawyer_clients c ON c.id = r.link_id AND c.status = 'active'
       WHERE r.cnr = ? AND r.status = 'pending' ORDER BY r.id DESC`,
      cnr,
    );
    return rows.map((r) => toRequest(r)).filter((r) => r.status === "pending");
  },

  /** The updates answered in the last 30 days, newest first: what happened to each. */
  async answered(cnr: string): Promise<UpdateRequest[]> {
    const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
    const rows = await (await store()).all<RequestRow>(
      `SELECT r.*, l.name AS lawyer_name FROM case_update_requests r JOIN lawyers l ON l.id = r.lawyer_id
       WHERE r.cnr = ? AND r.status IN ('accepted', 'declined') AND r.decided_at >= ? ORDER BY r.decided_at DESC, r.id DESC LIMIT 5`,
      cnr,
      since,
    );
    return rows.map((r) => toRequest(r));
  },

  /**
   * Anyone with the case can answer. Accepting writes the update to the case
   * diary (marked "from your lawyer"), which everyone with the case sees.
   */
  async decide(ownerId: string, cnr: string, requestId: number, accept: boolean, now = nowIso()): Promise<UpdateRequest> {
    const db = await store();
    const r = await db.get<RequestRow>("SELECT * FROM case_update_requests WHERE id = ? AND cnr = ?", requestId, cnr);
    if (!r) throw new AppError("NOT_FOUND");
    const req = toRequest(r);
    if (req.status !== "pending") throw new AppError("INVALID_INPUT", "This update was already answered or has expired.");
    const link = await db.get<LinkRow>("SELECT * FROM lawyer_clients WHERE id = ? AND status = 'active'", req.linkId);
    if (!link) throw new AppError("INVALID_INPUT", "This lawyer no longer follows your case.");
    if (accept) {
      await caseDiary.add(ownerId, req.cnr, req.draft, "lawyer", now);
      // As for their own update: reminders follow the new date, My cases shows it.
      await afterChange(ownerId, req.cnr).catch(() => undefined);
    }
    await db.run("UPDATE case_update_requests SET status = ?, decided_at = ? WHERE id = ?", accept ? "accepted" : "declined", now, requestId);
    return { ...req, status: accept ? "accepted" : "declined", decidedAt: now };
  },

  /**
   * "Has my lawyer sent anything?" across all their cases (the ones in their
   * case file, and any they gave a lawyer a code for): whether any has a
   * lawyer, updates waiting for a yes, and the last two weeks' reminders and
   * notes. A lawyer follows the case, so this is by case. Only read: nothing
   * is marked seen.
   */
  async news(ownerId: string): Promise<{ hasLawyer: boolean; pending: UpdateRequest[]; messages: LawyerMessage[] }> {
    const db = await store();
    const today = todayIst();
    const since = new Date(Date.now() - 14 * 86_400_000).toISOString().slice(0, 10);
    const theirs = "(c.owner_id = ? OR c.cnr IN (SELECT cnr FROM case_file WHERE owner_id = ?))";
    const linked = await db.get<{ n: number | string }>(`SELECT COUNT(*) AS n FROM lawyer_clients c WHERE ${theirs} AND c.status = 'active'`, ownerId, ownerId);
    const requests = await db.all<RequestRow>(
      `SELECT r.*, l.name AS lawyer_name FROM case_update_requests r JOIN lawyers l ON l.id = r.lawyer_id
       JOIN lawyer_clients c ON c.id = r.link_id AND c.status = 'active'
       WHERE ${theirs} AND r.status = 'pending' ORDER BY r.id DESC LIMIT 10`,
      ownerId,
      ownerId,
    );
    const rows = await db.all<MessageRow>(
      `SELECT m.*, l.name AS lawyer_name FROM lawyer_messages m JOIN lawyers l ON l.id = m.lawyer_id
       JOIN lawyer_clients c ON c.id = m.link_id AND c.status = 'active'
       WHERE ${theirs} AND m.send_on <= ? AND m.send_on >= ? ORDER BY m.send_on DESC, m.id DESC LIMIT 5`,
      ownerId,
      ownerId,
      today,
      since,
    );
    return { hasLawyer: num(linked?.n) > 0, pending: requests.map((r) => toRequest(r)).filter((r) => r.status === "pending"), messages: rows.map(toMessage) };
  },

  /** Reminders and notes from the case's lawyers that are due, newest first; marks them seen. */
  async messages(cnr: string): Promise<LawyerMessage[]> {
    const db = await store();
    const today = todayIst();
    const rows = await db.all<MessageRow>(
      `SELECT m.*, l.name AS lawyer_name FROM lawyer_messages m JOIN lawyers l ON l.id = m.lawyer_id
       JOIN lawyer_clients c ON c.id = m.link_id AND c.status = 'active'
       WHERE m.cnr = ? AND m.send_on <= ? ORDER BY m.send_on DESC, m.id DESC LIMIT 10`,
      cnr,
      today,
    );
    await db.run("UPDATE lawyer_messages SET seen_at = ? WHERE cnr = ? AND send_on <= ? AND seen_at IS NULL", nowIso(), cnr, today);
    return rows.map(toMessage);
  },
};

// ---------------------------------------------------------------------------
// The lawyer's side

export type ClientCase = ClientLink & {
  title: string;
  court: string;
  nextDate?: string;
  stage?: StageCode;
  disposed: boolean;
  pending: number;
  record?: CaseRecord;
};

async function ownLink(lawyerId: string, linkId: number): Promise<ClientLink> {
  const r = await (await store()).get<LinkRow>("SELECT * FROM lawyer_clients WHERE id = ? AND lawyer_id = ? AND status = 'active'", linkId, lawyerId);
  if (!r) throw new AppError("NOT_FOUND", "This client is not linked to you.");
  return toLink(r);
}

function caseSummary(record: CaseRecord | null) {
  if (!record) return { title: "", court: "", disposed: false };
  const p = record.petitioners[0]?.name ?? "";
  const r = record.respondents[0]?.name ?? "";
  return {
    title: `${p} vs ${r}`,
    court: record.court.local?.en ?? record.court.name,
    ...(record.nextHearing?.date ? { nextDate: record.nextHearing.date } : {}),
    ...(record.nextHearing?.stage ? { stage: record.nextHearing.stage } : {}),
    disposed: record.status.disposed,
    record,
  };
}

/**
 * The case a lawyer follows: the court's record, or for a case the person
 * added themselves (a PAPER- id, or one the records don't have) their copy.
 */
async function recordFor(ownerId: string, cnr: string): Promise<CaseRecord | null> {
  const court = await caseService.peek(cnr).catch(() => null);
  if (court) return court;
  return (await myCases.get(ownerId, cnr).catch(() => undefined))?.record ?? null;
}

export const lawyerSide = {
  /** Links a client from the code they gave (their consent). */
  async addClient(lawyerId: string, code: string, now = nowIso()): Promise<ClientLink> {
    const db = await store();
    const hash = sha("share", code.replace(/\D/g, ""));
    const row = await db.get<{ owner_id: string; cnr: string; client_name: string | null; lang: string; expires_at: string }>("SELECT * FROM lawyer_share_codes WHERE code_hash = ?", hash);
    // Deleting it claims it: a code works once, even if two lawyers try at the same moment.
    if (!row || row.expires_at < now || !(await db.run("DELETE FROM lawyer_share_codes WHERE code_hash = ?", hash))) {
      throw new AppError("INVALID_INPUT", "That code is wrong or has expired. Ask your client for a new one.");
    }
    // One link per lawyer per case, whoever gave the code.
    const existing = await db.get<LinkRow>("SELECT * FROM lawyer_clients WHERE lawyer_id = ? AND cnr = ? AND status = 'active'", lawyerId, row.cnr);
    if (existing) return toLink(existing);
    const record = await recordFor(row.owner_id, row.cnr);
    const name = row.client_name || record?.petitioners[0]?.name || "Client";
    const inserted = await db.get<{ id: number | string }>(
      "INSERT INTO lawyer_clients (lawyer_id, owner_id, cnr, client_name, lang, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 'active', ?, ?) RETURNING id",
      lawyerId,
      row.owner_id,
      row.cnr,
      name,
      row.lang,
      now,
      now,
    );
    return toLink((await db.get<LinkRow>("SELECT * FROM lawyer_clients WHERE id = ?", num(inserted!.id)))!);
  },

  /** Every active client case, soonest hearing first. */
  async cases(lawyerId: string): Promise<ClientCase[]> {
    const db = await store();
    const links = (await db.all<LinkRow>("SELECT * FROM lawyer_clients WHERE lawyer_id = ? AND status = 'active' ORDER BY id", lawyerId)).map(toLink);
    const pending = await db.all<{ link_id: number | string; n: number | string; created_at: string }>(
      "SELECT link_id, COUNT(*) AS n, MIN(created_at) AS created_at FROM case_update_requests WHERE lawyer_id = ? AND status = 'pending' GROUP BY link_id",
      lawyerId,
    );
    const cutoff = new Date(Date.now() - REQUEST_DAYS * 86_400_000).toISOString();
    const byLink = new Map(pending.filter((p) => p.created_at >= cutoff).map((p) => [num(p.link_id), num(p.n)]));
    const out = await Promise.all(
      links.map(async (l) => {
        const record = await recordFor(l.ownerId, l.cnr);
        return { ...l, ...caseSummary(record), pending: byLink.get(l.id) ?? 0 } as ClientCase;
      }),
    );
    return out.sort((a, b) => (a.disposed === b.disposed ? (a.nextDate ?? "9999").localeCompare(b.nextDate ?? "9999") : a.disposed ? 1 : -1));
  },

  async client(lawyerId: string, linkId: number): Promise<{ link: ClientCase; requests: UpdateRequest[]; messages: LawyerMessage[] }> {
    const link = await ownLink(lawyerId, linkId);
    const db = await store();
    const record = await recordFor(link.ownerId, link.cnr);
    const requests = (await db.all<RequestRow>("SELECT * FROM case_update_requests WHERE link_id = ? ORDER BY id DESC", linkId)).map((r) => toRequest(r));
    const messages = (await db.all<MessageRow>("SELECT * FROM lawyer_messages WHERE link_id = ? ORDER BY send_on DESC, id DESC LIMIT 30", linkId)).map(toMessage);
    return { link: { ...link, ...caseSummary(record), pending: requests.filter((r) => r.status === "pending").length }, requests, messages };
  },

  /** The case's accepted diary: what the lawyer may see on the timeline. */
  async diary(lawyerId: string, linkId: number) {
    const link = await ownLink(lawyerId, linkId);
    return caseDiary.list(link.ownerId, link.cnr);
  },

  /** An update for the client to accept. Nothing changes until they do. */
  async propose(lawyerId: string, linkId: number, draft: DiaryDraft, now = nowIso()): Promise<UpdateRequest> {
    const link = await ownLink(lawyerId, linkId);
    const problem = draftProblem(draft);
    if (problem) throw new AppError("INVALID_INPUT", PROBLEMS[problem]);
    const db = await store();
    const open = await db.get<{ n: number | string }>("SELECT COUNT(*) AS n FROM case_update_requests WHERE link_id = ? AND status = 'pending'", linkId);
    if (num(open?.n) >= 5) throw new AppError("INVALID_INPUT", "Five updates are already waiting for this client. Wait for them to answer.");
    const row = await db.get<{ id: number | string }>(
      `INSERT INTO case_update_requests (link_id, lawyer_id, owner_id, cnr, happened_on, stage, next_date, next_stage, note, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?) RETURNING id`,
      linkId,
      lawyerId,
      link.ownerId,
      link.cnr,
      draft.happenedOn,
      draft.stage ?? null,
      draft.nextDate ?? null,
      draft.nextStage ?? null,
      draft.note?.trim().slice(0, 200) || null,
      now,
    );
    return toRequest((await db.get<RequestRow>("SELECT * FROM case_update_requests WHERE id = ?", num(row!.id)))!);
  },

  /** Takes back an update the client has not answered yet (the toast's Undo). */
  async withdraw(lawyerId: string, linkId: number, requestId: number): Promise<void> {
    await ownLink(lawyerId, linkId);
    const n = await (await store()).run("DELETE FROM case_update_requests WHERE id = ? AND link_id = ? AND lawyer_id = ? AND status = 'pending'", requestId, linkId, lawyerId);
    if (!n) throw new AppError("INVALID_INPUT", "Your client has already answered this update, or it has expired.");
  },

  /** Take back a reminder or note the client hasn't seen yet (an undo, just after sending). */
  async unsend(lawyerId: string, linkId: number, messageId: number): Promise<void> {
    await ownLink(lawyerId, linkId);
    const n = await (await store()).run("DELETE FROM lawyer_messages WHERE id = ? AND link_id = ? AND lawyer_id = ? AND seen_at IS NULL", messageId, linkId, lawyerId);
    if (!n) throw new AppError("INVALID_INPUT", "Your client has already seen this message.");
  },

  /** A reminder or note for the client's case page, today or on a later day. */
  async message(lawyerId: string, linkId: number, input: { kind: MessageKind; text: string; sendOn?: string }, now = nowIso()): Promise<LawyerMessage> {
    const link = await ownLink(lawyerId, linkId);
    const text = input.text.trim().slice(0, MESSAGE_MAX);
    if (!text) throw new AppError("INVALID_INPUT", "Write the message first.");
    const today = todayIst();
    const sendOn = input.sendOn && /^\d{4}-\d{2}-\d{2}$/.test(input.sendOn) && input.sendOn >= today ? input.sendOn : today;
    const db = await store();
    const sent = await db.get<{ n: number | string }>("SELECT COUNT(*) AS n FROM lawyer_messages WHERE lawyer_id = ? AND created_at >= ?", lawyerId, new Date(Date.now() - 86_400_000).toISOString());
    if (num(sent?.n) >= MESSAGES_PER_DAY) throw new AppError("RATE_LIMITED", `At most ${MESSAGES_PER_DAY} messages a day.`);
    const row = await db.get<{ id: number | string }>(
      "INSERT INTO lawyer_messages (link_id, lawyer_id, owner_id, cnr, kind, text, send_on, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING id",
      linkId,
      lawyerId,
      link.ownerId,
      link.cnr,
      input.kind,
      text,
      sendOn,
      now,
    );
    return toMessage((await db.get<MessageRow>("SELECT * FROM lawyer_messages WHERE id = ?", num(row!.id)))!);
  },

  async requests(lawyerId: string): Promise<(UpdateRequest & { clientName: string })[]> {
    const rows = await (await store()).all<RequestRow & { client_name: string }>(
      "SELECT r.*, c.client_name FROM case_update_requests r JOIN lawyer_clients c ON c.id = r.link_id WHERE r.lawyer_id = ? ORDER BY r.id DESC LIMIT 100",
      lawyerId,
    );
    return rows.map((r) => ({ ...toRequest(r), clientName: r.client_name }));
  },

  async messages(lawyerId: string): Promise<(LawyerMessage & { clientName: string })[]> {
    const rows = await (await store()).all<MessageRow & { client_name: string }>(
      "SELECT m.*, c.client_name FROM lawyer_messages m JOIN lawyer_clients c ON c.id = m.link_id WHERE m.lawyer_id = ? ORDER BY m.send_on DESC, m.id DESC LIMIT 100",
      lawyerId,
    );
    return rows.map((r) => ({ ...toMessage(r), clientName: r.client_name }));
  },
};

const PROBLEMS: Record<NonNullable<ReturnType<typeof draftProblem>>, string> = {
  empty: "Add a stage, a next date or a note.",
  bad_date: "Use real dates.",
  future_day: "The hearing day can't be in the future.",
  past_next: "The next date must come after the hearing day.",
};

// ---------------------------------------------------------------------------
// The volunteer queue, for lawyers

export const lawyerQueue = {
  async list(): Promise<(Awaited<ReturnType<typeof assist.list>>[number] & { claimedBy?: string; claimedByName?: string })[]> {
    const db = await store();
    const all = await assist.list();
    const claims = await db.all<{ id: number | string; claimed_by: string | null; name: string | null }>(
      "SELECT a.id, a.claimed_by, l.name FROM assist_requests a LEFT JOIN lawyers l ON l.id = a.claimed_by WHERE a.claimed_by IS NOT NULL",
    );
    const by = new Map(claims.map((c) => [num(c.id), c]));
    return all.map((a) => {
      const c = by.get(a.id);
      return c?.claimed_by ? { ...a, claimedBy: c.claimed_by, ...(c.name ? { claimedByName: c.name } : {}) } : a;
    });
  },

  /** Takes an open request (or gives it back). Another lawyer's claim stands. */
  async claim(lawyerId: string, id: number, take: boolean): Promise<void> {
    const db = await store();
    const n = take
      ? await db.run("UPDATE assist_requests SET claimed_by = ?, updated_at = ? WHERE id = ? AND status = 'open' AND (claimed_by IS NULL OR claimed_by = ?)", lawyerId, nowIso(), id, lawyerId)
      : await db.run("UPDATE assist_requests SET claimed_by = NULL, updated_at = ? WHERE id = ? AND claimed_by = ?", nowIso(), id, lawyerId);
    if (!n) throw new AppError("INVALID_INPUT", take ? "Someone else has taken this request, or it is closed." : "This request is not yours.");
  },
};

// ---------------------------------------------------------------------------
// The overview's numbers

export type LawyerOverview = {
  clients: number;
  /** Hearings in the next 7 days, one entry per day (today first). */
  week: { day: string; count: number }[];
  byStage: { stage: string; count: number }[];
  pending: number;
  accepted30: number;
  declined30: number;
  messages7: number;
  messagesSeen7: number;
  queueOpen: number;
  queueOldestHours?: number;
  queueMine: number;
  disposed: number;
};

export async function lawyerOverview(lawyerId: string): Promise<LawyerOverview> {
  const db = await store();
  const cases = await lawyerSide.cases(lawyerId);
  const today = todayIst();
  const week = Array.from({ length: 7 }, (_, i) => {
    const day = addDays(today, i);
    return { day, count: cases.filter((c) => !c.disposed && c.nextDate === day).length };
  });
  const stages = new Map<string, number>();
  for (const c of cases) if (!c.disposed) stages.set(c.stage ?? "misc", (stages.get(c.stage ?? "misc") ?? 0) + 1);
  const since30 = new Date(Date.now() - 30 * 86_400_000).toISOString();
  const since7 = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const requests = await lawyerSide.requests(lawyerId);
  const msgs = await db.get<{ n: number | string; seen: number | string }>(
    "SELECT COUNT(*) AS n, SUM(CASE WHEN seen_at IS NOT NULL THEN 1 ELSE 0 END) AS seen FROM lawyer_messages WHERE lawyer_id = ? AND created_at >= ?",
    lawyerId,
    since7,
  );
  const queue = (await lawyerQueue.list()).filter((a) => a.status === "open");
  const oldest = queue.reduce<string | undefined>((m, a) => (!m || a.createdAt < m ? a.createdAt : m), undefined);
  return {
    clients: cases.length,
    week,
    byStage: [...stages.entries()].map(([stage, count]) => ({ stage, count })).sort((a, b) => b.count - a.count),
    pending: requests.filter((r) => r.status === "pending").length,
    accepted30: requests.filter((r) => r.status === "accepted" && (r.decidedAt ?? "") >= since30).length,
    declined30: requests.filter((r) => r.status === "declined" && (r.decidedAt ?? "") >= since30).length,
    messages7: num(msgs?.n),
    messagesSeen7: num(msgs?.seen),
    queueOpen: queue.length,
    ...(oldest ? { queueOldestHours: Math.round((Date.now() - Date.parse(oldest)) / 3600_000) } : {}),
    queueMine: queue.filter((a) => a.claimedBy === lawyerId).length,
    disposed: cases.filter((c) => c.disposed).length,
  };
}

/** Two pilot-wide counts for the sign-in page: clients sharing a case, updates waiting for a client. */
export async function lawyerTotals(): Promise<{ clients: number; waiting: number }> {
  const db = await store();
  const c = await db.get<{ n: number | string }>("SELECT COUNT(*) AS n FROM lawyer_clients WHERE status = 'active'");
  const w = await db.get<{ n: number | string }>("SELECT COUNT(*) AS n FROM case_update_requests WHERE status = 'pending' AND created_at >= ?", new Date(Date.now() - REQUEST_DAYS * 86_400_000).toISOString());
  return { clients: num(c?.n), waiting: num(w?.n) };
}
