// The conversation so far, for a browser linked to Telegram: both channels'
// turns, oldest first, within the retention window (CONVERSATION_KEEP_HOURS).

import { isWebSessionId } from "@/core/session-ids";
import { route } from "@/platform/http";
import { enforce, LIMITS } from "@/platform/rate-limit";
import { links } from "@/platform/repositories/links";
import { turns } from "@/platform/repositories/turns";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export type HistoryMessage = { at: string; channel: string; who: "you" | "tareekh"; text: string };

export const GET = route("history", async (req) => {
  // A header, never the address: addresses end up in access logs.
  const sessionId = req.headers.get("x-session-id");
  if (!isWebSessionId(sessionId)) return Response.json({ error: "A valid sessionId is needed" }, { status: 400 });
  enforce(`history:${sessionId}`, LIMITS.turnPerSession);
  const conv = await links.conversationFor(sessionId);
  // An unlinked browser keeps its own history on the device.
  if (conv === sessionId) return Response.json({ messages: [] });
  // A browser's questions from before it was linked stay its own: a link
  // from the chat's side may come from someone else.
  const logged = await turns.forConversation(conv, await links.linkedSince(conv), 30);
  const messages: HistoryMessage[] = [];
  for (const t of logged) {
    if (t.transcript && !/^\[.*\]$/.test(t.transcript)) messages.push({ at: t.createdAt, channel: t.channel, who: "you", text: t.transcript });
    messages.push({ at: t.createdAt, channel: t.channel, who: "tareekh", text: t.replyText });
  }
  return Response.json({ messages: messages.slice(-60) });
});
