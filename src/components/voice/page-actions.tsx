"use client";

// The page-action registry: every page names what can be done on it by voice
// (usePageActions), and the page mic reads the list. Layouts register the
// commands every page has; a page's own registration comes first and
// replaces a layout one with the same id (the case page's "ask a question"
// opens that case's chat).

import { createContext, useContext, useEffect, useId, useMemo } from "react";
import type { Lang } from "@/core/domain/types";
import type { Chosen, PageAction } from "@/core/voice-commands/types";

/** Takes back a change just made; throws if it can't. */
export type Undo = () => Promise<void>;
/** What an action may hand back: words to say instead of the server's reply, and how to undo it. */
export type RunResult = string | void | { say?: string; undo?: Undo };
/** Runs a chosen action; `lang` is the language the person spoke, for what it says back. */
export type Runner = (chosen: Chosen, lang: Lang) => Promise<RunResult> | RunResult;
export type RunnableAction = PageAction & { run?: Runner };

type Entry = { list: RunnableAction[]; priority: number; at: number };
type Store = { set(key: string, list: RunnableAction[], priority: number): void; remove(key: string): void; all(): RunnableAction[] };

const Ctx = createContext<Store | null>(null);

export function PageActionsProvider({ children }: { children: React.ReactNode }) {
  const store = useMemo<Store>(() => {
    const entries = new Map<string, Entry>();
    let clock = 0;
    return {
      set(key, list, priority) {
        const at = entries.get(key)?.at ?? ++clock;
        entries.set(key, { list, priority, at });
      },
      remove(key) {
        entries.delete(key);
      },
      all() {
        const sorted = [...entries.values()].sort((a, b) => b.priority - a.priority || b.at - a.at);
        const seen = new Set<string>();
        const out: RunnableAction[] = [];
        for (const e of sorted)
          for (const a of e.list) {
            if (seen.has(a.id)) continue;
            seen.add(a.id);
            out.push(a);
          }
        return out;
      },
    };
  }, []);
  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}

/** The page's actions, while it is on screen. Layouts use priority 1, pages 2. */
export function usePageActions(actions: RunnableAction[], priority = 2) {
  const store = useContext(Ctx);
  const key = useId();
  useEffect(() => {
    if (!store) return;
    store.set(key, actions, priority);
  }, [store, key, actions, priority]);
  useEffect(() => {
    if (!store) return;
    return () => store.remove(key);
  }, [store, key]);
}

/** What the mic sees: every registered action, the page's own first. */
export function usePageActionList(): () => RunnableAction[] {
  const store = useContext(Ctx);
  return () => store?.all() ?? [];
}

/** The list as the command route takes it: no functions. */
export function describe(actions: RunnableAction[]): PageAction[] {
  return actions.map((a) => {
    const rest: PageAction & { run?: Runner } = { ...a };
    delete rest.run;
    return rest;
  });
}
