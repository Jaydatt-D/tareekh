// Linking a browser to a Telegram chat. A linked browser's session points at
// the chat's conversation id (tg-<chat>), so both read and write one chat
// memory and one case file. Link codes are one-time, last 10 minutes, and
// only their SHA-256 hash is stored.

import crypto from "node:crypto";
import { nowIso, store } from "@/platform/db";

const CODE_MS = 10 * 60_000;
const hash = (code: string) => crypto.createHash("sha256").update(`tareekh-link:${code}`).digest("hex");

export const links = {
  /** The conversation this session belongs to: the linked one, or itself. */
  async conversationFor(sessionId: string): Promise<string> {
    const row = await (await store()).get<{ conversation_id: string }>("SELECT conversation_id FROM session_links WHERE session_id = ?", sessionId);
    return row?.conversation_id ?? sessionId;
  },

  /** The conversation id and every session linked to it. */
  /** The sessions pointing at a conversation, with when each was linked. */
  async linkedSince(conversationId: string): Promise<{ sessionId: string; linkedAt: string }[]> {
    const rows = await (await store()).all<{ session_id: string; linked_at: string }>("SELECT session_id, linked_at FROM session_links WHERE conversation_id = ?", conversationId);
    return rows.filter((r) => r.session_id !== conversationId).map((r) => ({ sessionId: r.session_id, linkedAt: r.linked_at }));
  },

  async sessionsOf(conversationId: string): Promise<string[]> {
    const rows = await (await store()).all<{ session_id: string }>("SELECT session_id FROM session_links WHERE conversation_id = ? ORDER BY session_id", conversationId);
    return [conversationId, ...rows.map((r) => r.session_id).filter((id) => id !== conversationId)];
  },
};

/**
 * Accounts and their Telegram chat. An account has one chat; a chat linked
 * from more than one account speaks as the one linked last.
 */
export const telegramLinks = {
  /** The Telegram chat id of this account, if it has one. */
  async chatOf(userId: string): Promise<string | undefined> {
    const row = await (await store()).get<{ chat_id: string }>("SELECT chat_id FROM user_telegram WHERE user_id = ?", userId);
    return row?.chat_id ?? undefined;
  },

  /** Accounts linked to a chat, the latest first. */
  async usersOf(chatId: string): Promise<string[]> {
    const rows = await (await store()).all<{ user_id: string }>("SELECT user_id FROM user_telegram WHERE chat_id = ? ORDER BY linked_at DESC", chatId);
    return rows.map((r) => r.user_id);
  },
};

export type LinkKind = "token" | "digits";
export type LinkOffer = { conversationId: string; name: string; lang?: string; cnr?: string };
const offerHash = (webOwnerId: string) => hash(`offer:${webOwnerId}`);
const toOffer = (row: { owner_id: string; cnr: string | null; label: string | null; lang: string | null }): LinkOffer => ({
  conversationId: row.owner_id,
  name: row.label ?? "",
  ...(row.lang ? { lang: row.lang } : {}),
  ...(row.cnr ? { cnr: row.cnr } : {}),
});

export const linkCodes = {
  async create(kind: LinkKind, ownerId: string, cnr?: string): Promise<{ code: string; expiresAt: string }> {
    const expiresAt = new Date(Date.now() + CODE_MS).toISOString();
    // A code already handed out is never taken over: on a clash, draw again.
    for (let attempt = 0; attempt < 8; attempt++) {
      const code = kind === "token" ? crypto.randomBytes(24).toString("base64url") : String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
      const added = await (await store()).run(
        `INSERT INTO link_codes (code_hash, kind, owner_id, cnr, expires_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(code_hash) DO NOTHING`,
        hash(code),
        kind,
        ownerId,
        cnr ?? null,
        expiresAt,
      );
      if (added) return { code, expiresAt };
    }
    throw new Error("could not make a free link code");
  },

  /** Single use: the code is deleted as it is read. Expired or unknown: null. */
  async consume(code: string, kind: LinkKind): Promise<{ ownerId: string; cnr?: string } | null> {
    const db = await store();
    return db.tx(async (t) => {
      const row = await t.get<{ owner_id: string; cnr: string | null; expires_at: string }>(
        "SELECT owner_id, cnr, expires_at FROM link_codes WHERE code_hash = ? AND kind = ?",
        hash(code.trim()),
        kind,
      );
      if (!row) return null;
      const removed = await t.run("DELETE FROM link_codes WHERE code_hash = ?", hash(code.trim()));
      if (!removed || row.expires_at < nowIso()) return null;
      return { ownerId: row.owner_id, ...(row.cnr ? { cnr: row.cnr } : {}) };
    });
  },

  /**
   * Wrong 6-digit guesses in the last 10 minutes, across every chat and
   * server: kept in the database (as short leases, swept by cleanup), so no
   * server restart or memory limit resets the count.
   */
  async recentDigitFailures(now = new Date()): Promise<number> {
    const row = await (await store()).get<{ n: unknown }>("SELECT COUNT(*) AS n FROM leases WHERE name LIKE 'tg-digit-fail:%' AND expires_at > ?", now.toISOString());
    return Number(row?.n ?? 0);
  },

  /**
   * Counts a guess before it is checked, so guesses arriving together all see
   * each other. Returns the guess's mark, removed again if the code was right.
   */
  async noteDigitGuess(now = new Date()): Promise<string> {
    const name = `tg-digit-fail:${crypto.randomUUID()}`;
    await (await store()).run("INSERT INTO leases (name, holder, expires_at) VALUES (?, 'digits', ?)", name, new Date(now.getTime() + CODE_MS).toISOString());
    return name;
  },

  async forgetDigitGuess(mark: string): Promise<void> {
    await (await store()).run("DELETE FROM leases WHERE name = ?", mark);
  },

  /**
   * A chat said yes to this browser's code: it waits (10 minutes) for the
   * browser's own yes. The first chat to ask holds it; another is refused,
   * so nobody can swap their chat in while the browser is being asked.
   */
  async offer(webOwnerId: string, conversationId: string, name: string, { cnr, lang }: { cnr?: string; lang?: string } = {}): Promise<boolean> {
    const db = await store();
    await db.run("DELETE FROM link_codes WHERE code_hash = ? AND expires_at < ?", offerHash(webOwnerId), nowIso());
    const added = await db.run(
      `INSERT INTO link_codes (code_hash, kind, owner_id, cnr, expires_at, label, lang) VALUES (?, 'offer', ?, ?, ?, ?, ?) ON CONFLICT(code_hash) DO NOTHING`,
      offerHash(webOwnerId),
      conversationId,
      cnr ?? null,
      new Date(Date.now() + CODE_MS).toISOString(),
      name,
      lang ?? null,
    );
    return added > 0;
  },

  async offerFor(webOwnerId: string): Promise<LinkOffer | null> {
    const row = await (await store()).get<{ owner_id: string; cnr: string | null; label: string | null; lang: string | null }>(
      "SELECT owner_id, cnr, label, lang FROM link_codes WHERE code_hash = ? AND kind = 'offer' AND expires_at > ?",
      offerHash(webOwnerId),
      nowIso(),
    );
    return row ? toOffer(row) : null;
  },

  /** The browser answered: the offer is used up either way. */
  async takeOffer(webOwnerId: string): Promise<LinkOffer | null> {
    return (await store()).tx(async (t) => {
      const row = await t.get<{ owner_id: string; cnr: string | null; label: string | null; lang: string | null; expires_at: string }>(
        "SELECT owner_id, cnr, label, lang, expires_at FROM link_codes WHERE code_hash = ? AND kind = 'offer'",
        offerHash(webOwnerId),
      );
      if (!row) return null;
      const removed = await t.run("DELETE FROM link_codes WHERE code_hash = ?", offerHash(webOwnerId));
      if (!removed || row.expires_at < nowIso()) return null;
      return toOffer(row);
    });
  },

  /** Whether any 6-digit code is waiting: only then is a bare "123456" a link code. */
  async digitsLive(): Promise<boolean> {
    return Boolean(await (await store()).get("SELECT 1 AS x FROM link_codes WHERE kind = 'digits' AND expires_at > ? LIMIT 1", nowIso()));
  },
};
