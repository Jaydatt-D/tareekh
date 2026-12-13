// Session ids. The app's own are "u:<account id>", from the sign-in cookie;
// the server's channels use prefixes for a Telegram chat, WhatsApp number or
// phone call. A web turn may never run in one of those.

const CONTACT_PREFIX = /^(tg|wa|call)-/i;

/** A conversation tied to a Telegram chat, WhatsApp number or phone call. */
export function isContactSessionId(id: string): boolean {
  return CONTACT_PREFIX.test(id);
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
