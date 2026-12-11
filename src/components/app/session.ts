// This browser's session id: made here, kept on the device, and the same on
// every page (the home conversation, a case page, My cases).

const KEY = "tareekh.session";

export function sessionId(): string {
  let id = localStorage.getItem(KEY);
  if (!id || !/^[A-Za-z0-9-]{8,64}$/.test(id)) {
    id = crypto.randomUUID();
    localStorage.setItem(KEY, id);
  }
  shareWithPages(id);
  return id;
}

/** The same id as a cookie, so a case page opened from here shows this person's own updates. */
function shareWithPages(id: string): void {
  if (document.cookie.includes(`tareekh_sid=${id}`)) return;
  document.cookie = `tareekh_sid=${id}; path=/; max-age=31536000; samesite=lax${location.protocol === "https:" ? "; secure" : ""}`;
}

/**
 * A shared family phone, handed to the next person: a new session id, so the
 * server's case file and any Telegram link stay with the previous one.
 */
export function newSession(): void {
  const id = crypto.randomUUID();
  localStorage.setItem(KEY, id);
  shareWithPages(id);
}

/** Fired on window when this browser is linked to Telegram or unlinked. */
export const LINK_EVENT = "tareekh:telegram-link";
export type LinkEventDetail = { linked: boolean };

export function announceLink(linked: boolean) {
  window.dispatchEvent(new CustomEvent<LinkEventDetail>(LINK_EVENT, { detail: { linked } }));
}
