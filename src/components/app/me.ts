"use client";

// Who is signed in on this browser, for showing their name and keeping each
// person's saved lists apart on a shared phone. The server never trusts this:
// it reads its own session cookie.

export type Me = { id: string; name: string };

const COOKIE = "tareekh_me";

export function me(): Me | null {
  if (typeof document === "undefined") return null;
  const raw = new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`).exec(document.cookie)?.[1];
  if (!raw) return null;
  try {
    const v = JSON.parse(decodeURIComponent(raw)) as Partial<Me>;
    return typeof v.id === "string" && typeof v.name === "string" ? { id: v.id, name: v.name } : null;
  } catch {
    return null;
  }
}

/** A saved list's key for the signed-in person (another person on this phone has their own). */
export function personalKey(base: string): string {
  const who = me();
  return who ? `${base}:${who.id}` : base;
}

/** Sign out, and start this browser afresh. */
export async function signOut(): Promise<void> {
  await fetch("/api/v1/account", { method: "DELETE" }).catch(() => undefined);
  // A whole new page load, not a client navigation: every screen and every
  // cache in memory belonged to the person who just left.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign("/");
}
