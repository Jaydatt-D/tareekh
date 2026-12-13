// Who someone is comes from their account (the tareekh_user cookie the server
// sets at sign-in), never from an id the browser makes up. What is left here is
// the event that tells every open page the account was linked to Telegram.

/** Fired on window when the account is linked to Telegram or unlinked. */
export const LINK_EVENT = "tareekh:telegram-link";
export type LinkEventDetail = { linked: boolean };

export function announceLink(linked: boolean) {
  window.dispatchEvent(new CustomEvent<LinkEventDetail>(LINK_EVENT, { detail: { linked } }));
}
