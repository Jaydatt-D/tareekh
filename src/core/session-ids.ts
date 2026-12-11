// Session ids. A browser makes up its own (8–64 letters, digits, dashes);
// the server's channels use prefixes a browser may never use, or a browser
// could read and write someone's Telegram, WhatsApp or call conversation.

const CONTACT_PREFIX = /^(tg|wa|call)-/i;
const SERVER_PREFIX = /^(tg|wa|call|offline)-/i;
const SHAPE = /^[A-Za-z0-9-]{8,64}$/;

/** A conversation tied to a Telegram chat, WhatsApp number or phone call. */
export function isContactSessionId(id: string): boolean {
  return CONTACT_PREFIX.test(id);
}

/** What a browser may send: its own made-up id, never a server one. */
export function isWebSessionId(id: unknown): id is string {
  return typeof id === "string" && SHAPE.test(id) && !SERVER_PREFIX.test(id);
}

/**
 * Whether a contact provably belongs to a conversation: the Telegram chat,
 * WhatsApp number or phone line the conversation itself came from. A number
 * typed into a browser is never proof.
 */
export function ownsContact(sessionId: string | undefined, contact: string | undefined): boolean {
  if (!sessionId || !contact) return false;
  const m = /^(tg|wa|call)-(\d+)$/i.exec(sessionId);
  if (!m) return false;
  if (m[1].toLowerCase() === "tg") return contact === `tg:${m[2]}`;
  // The whole number, country code included: a foreign number ending in the same ten digits is not it.
  const digits = contact.replace(/\D/g, "");
  return digits.length >= 10 && digits === m[2];
}
