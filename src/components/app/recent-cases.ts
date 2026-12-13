"use client";

// The signed-in person's cases, kept on this phone so "My cases" shows at
// once; the account on the server is the real list and replaces it on load.

import { personalKey } from "@/components/app/me";
import type { CaseCard } from "@/services/case-card";
import type { Lang } from "@/core/domain/types";

export type RecentCase = { cnr: string; title: string; court: string; nextDate?: string; lang: Lang; sample: boolean; savedAt: string };

// Each signed-in person on this phone has their own list.
const key = () => personalKey("tareekh.cases");

export function recentCases(): RecentCase[] {
  try {
    const list = JSON.parse(localStorage.getItem(key()) ?? "[]") as RecentCase[];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function rememberCase(card: CaseCard, lang: Lang): void {
  const entry: RecentCase = {
    cnr: card.cnr,
    title: card.title,
    court: card.court,
    nextDate: card.next?.date,
    lang,
    sample: card.source.kind === "sample",
    savedAt: new Date().toISOString(),
  };
  const list = [entry, ...recentCases().filter((c) => c.cnr !== card.cnr)].slice(0, 20);
  localStorage.setItem(key(), JSON.stringify(list));
}

export function forgetCase(cnr: string): void {
  localStorage.setItem(key(), JSON.stringify(recentCases().filter((c) => c.cnr !== cnr)));
}

/** A case as the account's list on the server (/api/v1/cases/mine) has it. */
export type AccountCase = { cnr: string; title: string; court?: string; nextDate?: string | null; lookedUpAt: string };

/**
 * The account's list replaces this phone's copy (a case added on Telegram or
 * another phone shows here; one removed elsewhere goes). Only the language each
 * case was looked up in comes from this phone.
 */
export function fromAccount(local: RecentCase[], server: AccountCase[]): RecentCase[] {
  const fallback = local[0]?.lang ?? "hi";
  const langOf = new Map(local.map((c) => [c.cnr, c.lang]));
  return server
    .map((s) => ({ cnr: s.cnr, title: s.title, court: s.court ?? "", nextDate: s.nextDate ?? undefined, lang: langOf.get(s.cnr) ?? fallback, sample: false, savedAt: s.lookedUpAt }))
    .sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}

/** Fetch the account's list and keep it on this phone; null when the server can't be reached. */
export async function syncCases(): Promise<RecentCase[] | null> {
  try {
    const res = await fetch("/api/v1/cases/mine");
    if (!res.ok) return null;
    const { cases } = (await res.json()) as { cases: AccountCase[] };
    const list = fromAccount(recentCases(), cases);
    keepCases(list);
    return list;
  } catch {
    return null;
  }
}

/** The account's list as the server has it, kept for the next visit to show at once. */
export function keepCases(list: RecentCase[]): void {
  try {
    localStorage.setItem(key(), JSON.stringify(list.slice(0, 20).map(({ cnr, title, court, nextDate, lang, sample, savedAt }) => ({ cnr, title, court, nextDate, lang, sample, savedAt }))));
  } catch {
    // Storage full or blocked: the list still shows from the server.
  }
}

/** Every case this device remembers (a new person on a shared phone). */
export function forgetAllCases(): void {
  localStorage.removeItem(key());
}

/** The saved hearing date is already over (`today`: YYYY-MM-DD in India): it needs checking again. */
export function datePassed(nextDate: string | undefined, today: string): boolean {
  return Boolean(nextDate && today && nextDate < today);
}
