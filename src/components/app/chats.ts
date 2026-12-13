// Chats kept on this device, like the cases in My cases: nothing leaves the
// phone. Each chat remembers the case it is about, so going back to it keeps
// asking about that case. Newest first; the oldest go once there are 20.

import { personalKey } from "@/components/app/me";
import type { Msg } from "@/components/app/chat/message";
import type { Lang } from "@/core/domain/types";

export type SavedChat = {
  id: string;
  title: string;
  /** The case this chat is about, once it has one. */
  cnr?: string;
  lang: Lang;
  updatedAt: string;
  messages: Msg[];
};

// Each signed-in person on this phone has their own list.
const key = () => personalKey("tareekh.chats");
/** Fired on this page when the list changes, so the sidebar's list keeps up. */
export const CHATS_CHANGED = "tareekh:chats";
/** Asks the conversation on the home screen to open a chat (detail: its id) or, with no id, start a new one. */
export const OPEN_CHAT = "tareekh:open-chat";

function changed() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(CHATS_CHANGED));
}

/** The kept list, unparsed: a stable value for useSyncExternalStore. */
export function chatsSnapshot(): string {
  try {
    return localStorage.getItem(key()) ?? "[]";
  } catch {
    return "[]";
  }
}

export function subscribeChats(on: () => void): () => void {
  const storage = (e: StorageEvent) => e.key === key() && on();
  window.addEventListener(CHATS_CHANGED, on);
  window.addEventListener("storage", storage);
  return () => {
    window.removeEventListener(CHATS_CHANGED, on);
    window.removeEventListener("storage", storage);
  };
}
const KEEP_CHATS = 20;
const KEEP_MESSAGES = 40;
const LONGEST_TITLE = 60;

export function listChats(): SavedChat[] {
  try {
    const all = JSON.parse(localStorage.getItem(key()) ?? "[]") as SavedChat[];
    return Array.isArray(all) ? all.filter((c) => c && typeof c.id === "string" && Array.isArray(c.messages)) : [];
  } catch {
    return [];
  }
}

export function chatForCase(cnr: string): SavedChat | undefined {
  return listChats().find((c) => c.cnr === cnr);
}

/**
 * What can be kept: voice clip links expire and one-off flags (take focus,
 * a failed request) mean nothing later. A reply is spoken again on request.
 */
function keepable(m: Msg, keepCard: boolean): Msg {
  const { id, who, text, lang, speech } = m;
  // The browser's own voice needs no link: the greeting can still be heard.
  const kept: Msg = { id, who, text, lang, ...(m.turn ? { turn: m.turn } : {}), ...(speech && !speech.url ? { speech } : {}) };
  if (!kept.turn) return kept;
  const { card, ...turn } = kept.turn;
  // Only the newest case card is shown again (the case file beside the chat); older ones only take room.
  return { ...kept, turn: { ...turn, ...(keepCard && card ? { card } : {}), speech: { engine: "on_request" } } };
}

export function saveChat(chat: SavedChat): void {
  const recent = chat.messages.slice(-KEEP_MESSAGES);
  // A plain loop, not findLastIndex: Safari before 15.4 and older in-app browsers lack it.
  let lastCard = -1;
  for (let i = recent.length - 1; i >= 0; i--) {
    if (recent[i].turn?.card) {
      lastCard = i;
      break;
    }
  }
  const kept: SavedChat = { ...chat, title: chat.title.slice(0, LONGEST_TITLE), messages: recent.map((m, i) => keepable(m, i === lastCard)) };
  let all = [kept, ...listChats().filter((c) => c.id !== chat.id)].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, KEEP_CHATS);
  // A full phone: drop the oldest chats until it fits.
  while (all.length) {
    try {
      localStorage.setItem(key(), JSON.stringify(all));
      break;
    } catch {
      all = all.slice(0, -1);
    }
  }
  changed();
}

export function removeChat(id: string): void {
  try {
    localStorage.setItem(key(), JSON.stringify(listChats().filter((c) => c.id !== id)));
  } catch {
    // Nothing to do: the list stays as it was.
  }
  changed();
}

/** A chat is named after its case, else after the first thing asked. */
export function titleFor(messages: Pick<Msg, "who" | "text" | "turn">[]): string {
  const card = [...messages].reverse().find((m) => m.turn?.card)?.turn?.card;
  if (card?.title) return card.title;
  const first = messages.find((m) => m.who === "you")?.text.trim() ?? "";
  return first.length > LONGEST_TITLE ? `${first.slice(0, LONGEST_TITLE - 1)}…` : first;
}
