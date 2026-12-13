// People's accounts. A person signs in with an ID they pick (unique) and
// their name; there is no password. Everything personal is kept under their
// account's owner id, "u:<id>": cases, updates, chats, reminders and the
// Telegram link. The server reads who someone is from its own session cookie,
// never from an id the browser sends.

import crypto from "node:crypto";
import { cookies } from "next/headers";
import { config } from "@/platform/config";
import { nowIso, store } from "@/platform/db";
import { AppError } from "@/platform/errors";
import { telegramLinks } from "@/platform/repositories/links";
import { ownsContact } from "@/core/session-ids";

export type User = { id: string; name: string };

/** The session token (HttpOnly: pages' scripts never see it). */
export const USER_COOKIE = "tareekh_user";
/** Who is signed in, for showing the name and keeping each person's saved lists apart. Not a credential. */
export const ME_COOKIE = "tareekh_me";

const SESSION_DAYS = 30;
const sha = (v: string) => crypto.createHash("sha256").update(`tareekh-user-session:${v}`).digest("hex");

/** An ID: 3–32 letters, digits, dots, dashes or underscores; capitals don't matter. Null if not one. */
export function normalizeUserId(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const id = raw.trim().toLowerCase();
  return /^[a-z0-9][a-z0-9._-]{2,31}$/.test(id) ? id : null;
}

/** A name in any script: spaces tidied, 1–60 characters. Null if empty or too long. */
export function cleanName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const name = raw.normalize("NFC").replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim();
  return name.length >= 1 && name.length <= 60 ? name : null;
}

const sameName = (a: string, b: string) => a.toLocaleLowerCase("en-IN") === b.toLocaleLowerCase("en-IN");

export const ownerOfUser = (u: Pick<User, "id">) => `u:${u.id}`;
/** The account behind an owner id, if it is one. */
export const userIdOfOwner = (owner: string | undefined) => (owner?.startsWith("u:") ? owner.slice(2) : undefined);

export type SignInResult = { user: User; token: string; created: boolean } | { problem: "bad_id" | "bad_name" | "not_found" | "mismatch" };

export const accounts = {
  async get(id: string): Promise<User | undefined> {
    const row = await (await store()).get<{ id: string; name: string }>("SELECT id, name FROM users WHERE id = ?", id);
    return row ? { id: row.id, name: row.name } : undefined;
  },

  /**
   * Sign in with an ID and a name. An ID that exists needs the same name
   * (capitals and extra spaces don't matter). An ID that doesn't exist is
   * made only when `create` is set, so a mistyped ID never opens an empty account.
   */
  async signIn(rawId: unknown, rawName: unknown, create = false): Promise<SignInResult> {
    const id = normalizeUserId(rawId);
    if (!id) return { problem: "bad_id" };
    const name = cleanName(rawName);
    if (!name) return { problem: "bad_name" };
    const db = await store();
    let user = await this.get(id);
    let created = false;
    if (!user) {
      if (!create) return { problem: "not_found" };
      created = (await db.run("INSERT INTO users (id, name, created_at) VALUES (?, ?, ?) ON CONFLICT(id) DO NOTHING", id, name, nowIso())) > 0;
      user = await this.get(id);
      if (!user) return { problem: "not_found" };
    }
    if (!sameName(user.name, name)) return { problem: "mismatch" };
    const token = crypto.randomBytes(32).toString("base64url");
    await db.run("DELETE FROM user_sessions WHERE expires_at < ?", nowIso());
    await db.run("INSERT INTO user_sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)", sha(token), user.id, new Date(Date.now() + SESSION_DAYS * 86_400_000).toISOString());
    return { user, token, created };
  },

  async fromToken(token: string | null | undefined): Promise<User | null> {
    if (!token || !/^[A-Za-z0-9_-]{20,100}$/.test(token)) return null;
    const db = await store();
    const s = await db.get<{ user_id: string; expires_at: string }>("SELECT user_id, expires_at FROM user_sessions WHERE token_hash = ?", sha(token));
    if (!s || s.expires_at < nowIso()) return null;
    return (await this.get(s.user_id)) ?? null;
  },

  async signOut(token: string | null | undefined): Promise<void> {
    if (token) await (await store()).run("DELETE FROM user_sessions WHERE token_hash = ?", sha(token));
  },
};

export function userToken(cookieHeader: string | null | undefined): string | null {
  return cookieHeader?.match(new RegExp(`(?:^|;\\s*)${USER_COOKIE}=([A-Za-z0-9_-]+)`))?.[1] ?? null;
}

/** The signed-in person on an API request, or null. */
export async function userOf(req: Request): Promise<User | null> {
  return accounts.fromToken(userToken(req.headers.get("cookie")));
}

/** The signed-in person's owner id, or 401: every personal API goes through this. */
export async function requireOwner(req: Request): Promise<string> {
  const user = await userOf(req);
  if (!user) throw new AppError("UNAUTHORIZED", "Please sign in.");
  return ownerOfUser(user);
}

/** For server pages: the signed-in person, or null. */
export async function currentUser(): Promise<User | null> {
  return accounts.fromToken((await cookies()).get(USER_COOKIE)?.value);
}

/** The two cookies for a sign-in (or, with null, a sign-out). */
export function accountCookies(req: Request, signedIn: { token: string; user: User } | null): string[] {
  const https = config.publicBaseUrl.startsWith("https://") || req.headers.get("x-forwarded-proto") === "https" || new URL(req.url).protocol === "https:";
  const secure = https ? "; Secure" : "";
  const age = SESSION_DAYS * 86_400;
  if (!signedIn) return [`${USER_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`, `${ME_COOKIE}=; Path=/; SameSite=Lax; Max-Age=0${secure}`];
  const me = encodeURIComponent(JSON.stringify({ id: signedIn.user.id, name: signedIn.user.name }));
  return [`${USER_COOKIE}=${signedIn.token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${secure}`, `${ME_COOKIE}=${me}; Path=/; SameSite=Lax; Max-Age=${age}${secure}`];
}

/**
 * Whether a contact is provably this owner's: an account's own linked
 * Telegram chat, or the chat or number a conversation itself came from.
 */
export async function ownsContactOf(owner: string | undefined, contact: string | undefined): Promise<boolean> {
  const userId = userIdOfOwner(owner);
  if (!userId) return ownsContact(owner, contact);
  if (!contact?.startsWith("tg:")) return false;
  return (await telegramLinks.chatOf(userId).catch(() => undefined)) === contact.slice(3);
}

/** The account's Telegram as a contact (tg:<chat>), if linked. */
export async function telegramContactOf(owner: string | undefined): Promise<string | undefined> {
  const userId = userIdOfOwner(owner);
  const chat = userId ? await telegramLinks.chatOf(userId).catch(() => undefined) : undefined;
  return chat ? `tg:${chat}` : undefined;
}
