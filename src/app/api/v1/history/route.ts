// What was said on Telegram by the signed-in account (its linked chat speaks
// as the account), oldest first, within the retention window
// (CONVERSATION_KEEP_HOURS). Shown in the app as the "Telegram" chat.

import { route } from "@/platform/http";
import { enforce, LIMITS } from "@/platform/rate-limit";
import { turns } from "@/platform/repositories/turns";
import { requireOwner } from "@/services/accounts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export type HistoryMessage = { at: string; channel: string; who: "you" | "tareekh"; text: string };

export const GET = route("history", async (req) => {
  const owner = await requireOwner(req);
  enforce(`history:${owner}`, LIMITS.turnPerSession);
  const logged = (await turns.forConversation(owner, [], 120)).filter((t) => t.channel === "telegram");
  const messages: HistoryMessage[] = [];
  for (const t of logged) {
    if (t.transcript && !/^\[.*\]$/.test(t.transcript)) messages.push({ at: t.createdAt, channel: t.channel, who: "you", text: t.transcript });
    messages.push({ at: t.createdAt, channel: t.channel, who: "tareekh", text: t.replyText });
  }
  return Response.json({ messages: messages.slice(-60) });
});
