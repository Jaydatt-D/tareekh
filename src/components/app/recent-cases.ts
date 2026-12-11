"use client";

// Cases this device has looked up, kept in localStorage so "My cases" works
// without an account.

import type { CaseCard } from "@/services/case-card";
import type { Lang } from "@/core/domain/types";

export type RecentCase = { cnr: string; title: string; court: string; nextDate?: string; lang: Lang; sample: boolean; savedAt: string };

const KEY = "tareekh.cases";

export function recentCases(): RecentCase[] {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? "[]") as RecentCase[];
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
  localStorage.setItem(KEY, JSON.stringify(list));
}

export function forgetCase(cnr: string): void {
  localStorage.setItem(KEY, JSON.stringify(recentCases().filter((c) => c.cnr !== cnr)));
}

/** Every case this device remembers (a new person on a shared phone). */
export function forgetAllCases(): void {
  localStorage.removeItem(KEY);
}

/** The saved hearing date is already over (`today`: YYYY-MM-DD in India): it needs checking again. */
export function datePassed(nextDate: string | undefined, today: string): boolean {
  return Boolean(nextDate && today && nextDate < today);
}
