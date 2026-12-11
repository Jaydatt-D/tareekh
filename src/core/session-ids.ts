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
