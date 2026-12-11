// The last few messages of a conversation, kept in the session so the model
// can follow it ("and the other case?"). Short on purpose: 8 messages of at
// most 300 characters, removed with the conversation itself.

import type { Session } from "@/core/domain/types";

export type Remembered = { who: "person" | "tareekh"; text: string };

const KEEP = 8;
const LONGEST = 300;

export function remember(session: Session, who: Remembered["who"], text: string): void {
  const t = text.trim().slice(0, LONGEST);
  if (!t) return;
  session.history = [...(session.history ?? []), { who, text: t }].slice(-KEEP);
}

export function recent(session: Session): Remembered[] {
  return session.history ?? [];
}
