"use client";

// The language the person chose for the whole app, kept in this browser
// ("tareekh.lang"; none means Automatic: follow whatever they speak). Any
// switch (the sidebar, the header, the Ask screen) sets it here, and every
// screen that shows words listens, so they all change together.

import { useSyncExternalStore } from "react";
import type { Lang } from "@/core/domain/types";
import { isLang } from "@/core/i18n/languages";

export const LANG_KEY = "tareekh.lang";
/** Fired on window with the new choice (a language code, or null for Automatic). */
export const LANG_CHANGED = "tareekh:lang";

export function chosenLang(): Lang | null {
  try {
    const v = localStorage.getItem(LANG_KEY);
    return isLang(v) ? v : null;
  } catch {
    return null;
  }
}

/** Save the choice, set the page's language, and tell every screen. */
export function setChosenLang(next: Lang | null): void {
  try {
    if (next) localStorage.setItem(LANG_KEY, next);
    else localStorage.removeItem(LANG_KEY);
  } catch {
    // Private mode: the choice lasts for this page only.
  }
  if (next) setPageLang(next);
  window.dispatchEvent(new CustomEvent<Lang | null>(LANG_CHANGED, { detail: next }));
}

/** Run `on` whenever the choice changes here or in another tab. */
export function onLangChange(on: (next: Lang | null) => void): () => void {
  const here = (e: Event) => on((e as CustomEvent<Lang | null>).detail ?? null);
  const other = (e: StorageEvent) => {
    if (e.key === LANG_KEY) on(isLang(e.newValue) ? e.newValue : null);
  };
  window.addEventListener(LANG_CHANGED, here);
  window.addEventListener("storage", other);
  return () => {
    window.removeEventListener(LANG_CHANGED, here);
    window.removeEventListener("storage", other);
  };
}

const subscribe = (cb: () => void) => onLangChange(() => cb());

/** The saved choice, live. Null on the server and for Automatic. */
export function useChosenLang(): Lang | null {
  return useSyncExternalStore(subscribe, chosenLang, () => null);
}

/**
 * Sets <html lang> for the page and marks it as set. The root layout sends
 * lang="hi" as a placeholder; until a page has set its own, readers (the
 * sidebar, the header) should not take that placeholder as the language.
 */
export function setPageLang(lang: string) {
  document.documentElement.dataset.langSet = "true";
  document.documentElement.lang = lang;
}

/** The page's language once a page has set it; otherwise null. */
export function pageLang(): string | null {
  return document.documentElement.dataset.langSet ? document.documentElement.lang : null;
}
