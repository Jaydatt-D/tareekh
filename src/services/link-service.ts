// Joining a browser (web person W) to a Telegram chat (person T): W's case
// file moves to T, every browser of W points at T, and the conversation
// continues from whichever side was used last, keeping the chat as the
// contact so reminders reach it. One transaction: half a join never shows.

import { nowIso, store } from "@/platform/db";
import { links } from "@/platform/repositories/links";
import type { Session } from "@/core/domain/types";

type SessionRow = { state_json: string; updated_at: string };

export const linkService = {
  /** carry: false points the browser at the chat but leaves its own data where it is. */
  async join(webOwnerId: string, telegramConv: string, { carry = true }: { carry?: boolean } = {}): Promise<void> {
    if (webOwnerId === telegramConv) return;
    // Only a browser joins a chat; two chats are never merged.
    if (!webOwnerId || /^(tg|wa|call)-/.test(webOwnerId) || !telegramConv.startsWith("tg-")) throw new Error("join: a browser session and a Telegram conversation are needed");
    const webSessions = await links.sessionsOf(webOwnerId);
    const chat = telegramConv.replace(/^tg-/, "");
    const now = nowIso();
    await (await store()).tx(async (t) => {
      // 1. The case file: W's rows move to T, the newer of any duplicate kept.
      const mine = !carry ? [] : await t.all<{ cnr: string; looked_up_at: string }>("SELECT cnr, looked_up_at FROM case_file WHERE owner_id = ?", webOwnerId);
      for (const row of mine) {
        const theirs = await t.get<{ looked_up_at: string }>("SELECT looked_up_at FROM case_file WHERE owner_id = ? AND cnr = ?", telegramConv, row.cnr);
        if (theirs && theirs.looked_up_at >= row.looked_up_at) await t.run("DELETE FROM case_file WHERE owner_id = ? AND cnr = ?", webOwnerId, row.cnr);
        else {
          if (theirs) await t.run("DELETE FROM case_file WHERE owner_id = ? AND cnr = ?", telegramConv, row.cnr);
          await t.run("UPDATE case_file SET owner_id = ? WHERE owner_id = ? AND cnr = ?", telegramConv, webOwnerId, row.cnr);
        }
      }

      // The person's own case notes go with them (both sets are kept).
      if (carry) await t.run("UPDATE case_diary SET owner_id = ? WHERE owner_id = ?", telegramConv, webOwnerId);
      // Their own cases too (a case both already have stays as the chat's), and whose reminders they are.
      if (carry) {
        await t.run("DELETE FROM my_cases WHERE owner_id = ? AND cnr IN (SELECT cnr FROM my_cases WHERE owner_id = ?)", webOwnerId, telegramConv);
        await t.run("UPDATE my_cases SET owner_id = ? WHERE owner_id = ?", telegramConv, webOwnerId);
        await t.run("UPDATE subscriptions SET owner_id = ? WHERE owner_id = ?", telegramConv, webOwnerId);
      }

      // 2. Every browser of W points at T.
      for (const id of webSessions) {
        if (id === telegramConv) continue;
        await t.run(
          `INSERT INTO session_links (session_id, conversation_id, channel, linked_at) VALUES (?, ?, 'web', ?)
           ON CONFLICT(session_id) DO UPDATE SET conversation_id = excluded.conversation_id, linked_at = excluded.linked_at`,
          id,
          telegramConv,
          now,
        );
      }

      if (!carry) return;
      // 3. The conversation continues from the side used last.
      const w = await t.get<SessionRow>("SELECT state_json, updated_at FROM sessions WHERE id = ?", webOwnerId);
      const tg = await t.get<SessionRow>("SELECT state_json, updated_at FROM sessions WHERE id = ?", telegramConv);
      if (w && (!tg || w.updated_at > tg.updated_at)) {
        const s = JSON.parse(w.state_json) as Session;
        const kept: Session = { ...s, id: telegramConv, channel: "telegram", phone: `tg:${chat}` };
        await t.run(
          `INSERT INTO sessions (id, channel, state_json, updated_at) VALUES (?, 'telegram', ?, ?)
           ON CONFLICT(id) DO UPDATE SET state_json = excluded.state_json, updated_at = excluded.updated_at`,
          telegramConv,
          JSON.stringify(kept),
          now,
        );
      }
      if (w) await t.run("DELETE FROM sessions WHERE id = ?", webOwnerId);

      // 4. A voice preference on either side wins.
      const voice = await t.get<{ n: unknown }>("SELECT MAX(prefers_voice) AS n FROM people WHERE id IN (?, ?)", webOwnerId, telegramConv);
      if (Number(voice?.n ?? 0) === 1) {
        await t.run(
          `INSERT INTO people (id, prefers_voice, updated_at) VALUES (?, 1, ?)
           ON CONFLICT(id) DO UPDATE SET prefers_voice = 1, updated_at = excluded.updated_at`,
          telegramConv,
          now,
        );
      }
    });
  },

  /** "Disconnect Telegram" in the app: this browser starts afresh. */
  async unlinkWeb(sessionId: string): Promise<void> {
    await (await store()).run("DELETE FROM session_links WHERE session_id = ?", sessionId);
  },

  /** /unlink in the bot: every browser linked to this chat is let go. */
  async unlinkTelegram(conversationId: string): Promise<number> {
    return (await store()).run("DELETE FROM session_links WHERE conversation_id = ?", conversationId);
  },
};
