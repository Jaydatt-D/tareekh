// Linking a Telegram chat to an account. The account's Telegram becomes that
// chat (reminders go there), and the chat speaks as the account: what is said
// there is kept in the account, like what is said in the app. A chat's own
// cases from before it was ever linked come along the first time.
// One transaction: half a link never shows.

import { nowIso, store, type Store } from "@/platform/db";
import { telegramLinks } from "@/platform/repositories/links";
import { userIdOfOwner } from "@/services/accounts";
import type { Session } from "@/core/domain/types";

type SessionRow = { state_json: string; updated_at: string };
type Tx = Store;

/** The chat's own cases, notes and reminders move to the account (the newer copy of a case wins). */
async function carry(t: Tx, from: string, to: string, chat: string, now: string): Promise<void> {
  const theirs = await t.all<{ cnr: string; looked_up_at: string }>("SELECT cnr, looked_up_at FROM case_file WHERE owner_id = ?", from);
  for (const row of theirs) {
    const mine = await t.get<{ looked_up_at: string }>("SELECT looked_up_at FROM case_file WHERE owner_id = ? AND cnr = ?", to, row.cnr);
    if (mine && mine.looked_up_at >= row.looked_up_at) await t.run("DELETE FROM case_file WHERE owner_id = ? AND cnr = ?", from, row.cnr);
    else {
      if (mine) await t.run("DELETE FROM case_file WHERE owner_id = ? AND cnr = ?", to, row.cnr);
      await t.run("UPDATE case_file SET owner_id = ? WHERE owner_id = ? AND cnr = ?", to, from, row.cnr);
    }
  }
  await t.run("UPDATE case_diary SET owner_id = ? WHERE owner_id = ?", to, from);
  await t.run("DELETE FROM my_cases WHERE owner_id = ? AND cnr IN (SELECT cnr FROM my_cases WHERE owner_id = ?)", from, to);
  await t.run("UPDATE my_cases SET owner_id = ? WHERE owner_id = ?", to, from);
  await t.run("UPDATE subscriptions SET owner_id = ? WHERE owner_id = ?", to, from);
  // The conversation goes on from where the chat left it, if that is newer.
  const chatSession = await t.get<SessionRow>("SELECT state_json, updated_at FROM sessions WHERE id = ?", from);
  const accountSession = await t.get<SessionRow>("SELECT state_json, updated_at FROM sessions WHERE id = ?", to);
  if (chatSession && (!accountSession || chatSession.updated_at > accountSession.updated_at)) {
    const s = JSON.parse(chatSession.state_json) as Session;
    const kept: Session = { ...s, id: to, phone: `tg:${chat}` };
    await t.run(
      `INSERT INTO sessions (id, channel, state_json, updated_at) VALUES (?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET state_json = excluded.state_json, updated_at = excluded.updated_at`,
      to,
      s.channel,
      JSON.stringify(kept),
      now,
    );
  }
}

export const linkService = {
  /** Link a Telegram conversation (tg-<chat>) to an account (u:<id>). */
  async join(accountOwner: string, telegramConv: string): Promise<void> {
    const userId = userIdOfOwner(accountOwner);
    if (!userId || !/^tg-\d+$/.test(telegramConv)) throw new Error("join: an account and a Telegram conversation are needed");
    const chat = telegramConv.slice(3);
    const now = nowIso();
    await (await store()).tx(async (t) => {
      const before = await t.get<{ conversation_id: string }>("SELECT conversation_id FROM session_links WHERE session_id = ?", telegramConv);
      // 1. This account's Telegram is this chat.
      await t.run(
        `INSERT INTO user_telegram (user_id, chat_id, linked_at) VALUES (?, ?, ?)
         ON CONFLICT(user_id) DO UPDATE SET chat_id = excluded.chat_id, linked_at = excluded.linked_at`,
        userId,
        chat,
        now,
      );
      // 2. The chat speaks as this account from now on.
      await t.run(
        `INSERT INTO session_links (session_id, conversation_id, channel, linked_at) VALUES (?, ?, 'telegram', ?)
         ON CONFLICT(session_id) DO UPDATE SET conversation_id = excluded.conversation_id, linked_at = excluded.linked_at`,
        telegramConv,
        accountOwner,
        now,
      );
      // 3. A chat never linked before brings its own cases. Once linked, what
      //    it says is kept under an account, so nothing is left to carry.
      if (!before) await carry(t, telegramConv, accountOwner, chat, now);
    });
  },

  /** "Disconnect Telegram" in the app: this account no longer has a chat. */
  async unlinkAccount(accountOwner: string): Promise<void> {
    const userId = userIdOfOwner(accountOwner);
    if (!userId) return;
    const chat = await telegramLinks.chatOf(userId);
    const db = await store();
    await db.run("DELETE FROM user_telegram WHERE user_id = ?", userId);
    if (!chat) return;
    // The chat spoke as this account: it now speaks as the next account linked to it, or as itself.
    const conv = `tg-${chat}`;
    const now = await db.get<{ conversation_id: string }>("SELECT conversation_id FROM session_links WHERE session_id = ?", conv);
    if (now?.conversation_id !== accountOwner) return;
    const next = (await telegramLinks.usersOf(chat))[0];
    if (next) await db.run("UPDATE session_links SET conversation_id = ? WHERE session_id = ?", `u:${next}`, conv);
    else await db.run("DELETE FROM session_links WHERE session_id = ?", conv);
  },

  /** /unlink in the bot: the chat is let go by every account. */
  async unlinkTelegram(conversationId: string): Promise<number> {
    const db = await store();
    const chat = conversationId.replace(/^tg-/, "");
    const accountsLet = await db.run("DELETE FROM user_telegram WHERE chat_id = ?", chat);
    const chats = await db.run("DELETE FROM session_links WHERE session_id = ? OR conversation_id = ?", conversationId, conversationId);
    return accountsLet + chats;
  },
};
