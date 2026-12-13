"use client";

// What people with a case can say, page by page. The layout registers the
// commands every page has; the case page and My cases add their own.

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { Lang } from "@/core/domain/types";
import type { ActionTarget } from "@/core/voice-commands/types";
import { chipPhrase, COMMAND_WORDS } from "@/core/voice-commands/words";
import { useAppLang } from "@/components/app/app-nav";
import { OPEN_FILE_EVENT } from "@/components/app/case-top-actions";
import { usePageActions, type RunnableAction } from "@/components/voice/page-actions";
import { useLawyerView } from "@/components/app/lawyer-panel";
import { LIVE_EVENT } from "@/components/live-refresh";
import { WHY_WORDS } from "@/core/i18n/why-words";
import { phraseLang } from "@/core/i18n/languages";
import { stageText } from "@/core/lexicon/stages";
import { shortDate } from "@/core/speech/format";

/** Fired when "In your words" is saved by voice, so the page shows the new words. */
export const STORY_EVENT = "tareekh:story";

/** The chip's words, with a capital where the script has one. */
export function labelFor(id: string, lang: Lang): string {
  const p = chipPhrase(id, lang) ?? id;
  return p.charAt(0).toUpperCase() + p.slice(1);
}

const helpPath = (lang: Lang) => (lang === "en" ? "/help" : `/help/${lang}`);

/** The commands on every page of the app (the chat has its own mic). */
export function AppVoiceActions() {
  const lang = useAppLang();
  const router = useRouter();
  const actions = useMemo<RunnableAction[]>(() => {
    const go = (id: string, href: string): RunnableAction => ({ id, kind: "go", changes: false, label: labelFor(id, lang), run: () => router.push(href) });
    return [
      go("my_cases", `/cases?lang=${lang}`),
      go("add_case", `/cases/add?lang=${lang}`),
      go("go_home", `/?lang=${lang}`),
      { ...go("find_volunteer", helpPath(lang)), answer: COMMAND_WORDS[lang].volunteer },
      go("open_help", helpPath(lang)),
      go("how_it_works", `/how-it-works?lang=${lang}`),
      { id: "read_page", kind: "read", changes: false, label: labelFor("read_page", lang) },
      { id: "go_back", kind: "go", changes: false, label: labelFor("go_back", lang) },
      { id: "what_can_i_say", kind: "read", changes: false, label: labelFor("what_can_i_say", lang) },
      { id: "set_lang", kind: "set", changes: false, label: "Language" },
      { id: "stop", kind: "go", changes: false, label: labelFor("stop", lang), short: true },
    ];
  }, [lang, router]);
  usePageActions(actions, 1);
  return null;
}

/** Bring a case-page tab into view, as a tap on it would. */
function openTab(value: string) {
  const tab = document.querySelector<HTMLElement>(`[role="tab"][id$="-trigger-${value}"]`);
  if (!tab) return;
  // Radix tabs switch on mouse-down or focus, not on a synthetic click.
  tab.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0 }));
  tab.focus();
  requestAnimationFrame(() => document.getElementById("case-tabs")?.scrollIntoView({ behavior: "smooth", block: "start" }));
}

/**
 * A person's case page: its dates and order read aloud, every tab, its
 * reminder, what the case is about and why, the lawyer's updates (accepted or
 * declined after a read-back and a yes), and their own words (dictated, read
 * back, saved after a yes).
 */
export function CaseVoiceActions({
  lang,
  cnr,
  next,
  last,
  order,
  canRemind,
  about,
  story,
  own,
}: {
  lang: Lang;
  cnr: string;
  next?: string;
  last?: string;
  order?: string;
  canRemind: boolean;
  /** What this case is about, as the page says it. */
  about?: string;
  /** Their own words about the case, if written. */
  story?: string;
  /** Their own case page (not the console's read-only view): updates and their words can change. */
  own: boolean;
}) {
  const router = useRouter();
  const lawyer = useLawyerView(cnr, lang, own);
  const pending = useMemo(() => lawyer.view?.pending ?? [], [lawyer.view]);
  // The words as saved now (a voice save changes them without a reload).
  const [savedByVoice, setSavedByVoice] = useState<string | null>(null);
  const storyNow = savedByVoice ?? story ?? "";
  const actions = useMemo<RunnableAction[]>(() => {
    const w = COMMAND_WORDS[lang];
    const read = (id: string, answer?: string): RunnableAction => ({ id, kind: "read", changes: false, label: labelFor(id, lang), answer: answer ?? w.notOnRecord });
    const tab = (id: string, value: string): RunnableAction => ({ id, kind: "open", changes: false, label: labelFor(id, lang), run: () => openTab(value) });
    return [
      read("read_next", next),
      read("read_last", last),
      read("explain_order", order),
      ...(canRemind
        ? [{ id: "remind", kind: "set", changes: false, label: labelFor("remind", lang), answer: w.remindHere, run: () => void window.dispatchEvent(new CustomEvent(OPEN_FILE_EVENT, { detail: "remind" })) } satisfies RunnableAction]
        : []),
      tab("open_update", "update"),
      tab("open_lawyer", "lawyer"),
      tab("open_timeline", "hearings"),
      tab("open_file", "file"),
      tab("open_rules", "rules"),
      tab("open_sources", "sources"),
      read("read_about", about?.slice(0, 780)),
      read("read_why", (storyNow.trim() ? WHY_WORDS[lang].yourWords(storyNow.trim()) : WHY_WORDS[lang].notInRecord).slice(0, 780)),
      ...(own ? answerActions() : []),
      ...(own ? [writeStory()] : []),
      // "Ask a question" here opens this case's own chat.
      { id: "go_home", kind: "go", changes: false, label: labelFor("go_home", lang), run: () => router.push(`/?case=${cnr}&lang=${lang}`) },
    ];

    /** Accept or decline a lawyer's update: read back, then done after a yes. */
    function answerActions(): RunnableAction[] {
      const pl = phraseLang(lang);
      const targets = pending.map((r) => ({
        id: String(r.id),
        name: [r.lawyer, shortDate(r.draft.happenedOn, lang), r.draft.stage ? stageText(r.draft.stage, pl).name : undefined, r.draft.nextDate ? `${shortDate(r.draft.nextDate, lang)}` : undefined].filter(Boolean).join(", "),
        aliases: r.lawyer ? [r.lawyer] : undefined,
      }));
      const answer = (id: "accept_update" | "decline_update", action: "accept" | "decline"): RunnableAction =>
        targets.length
          ? {
              id,
              kind: "set",
              changes: true,
              label: labelFor(id, lang),
              targets,
              defaultTarget: targets[0].id,
              run: async (chosen) => {
                const b = (await lawyer.post({ action, id: Number(chosen.target ?? targets[0].id) })) as { lawyers?: unknown } | null;
                if (!b) throw new Error(w.notUnderstood);
                // The lawyer tab and the case show it at once.
                window.dispatchEvent(new Event(LIVE_EVENT));
                if (action === "accept") router.refresh();
              },
            }
          : { id, kind: "read", changes: false, label: labelFor(id, lang), answer: w.noUpdateWaiting };
      return [answer("accept_update", "accept"), answer("decline_update", "decline")];
    }

    /** "In my words, ...": added to what they wrote before, after a read-back and a yes. */
    function writeStory(): RunnableAction {
      return {
        id: "write_story",
        kind: "add",
        changes: true,
        label: labelFor("write_story", lang),
        needs: ["text"],
        run: async (chosen) => {
          const said = chosen.text?.trim();
          if (!said) return w.needStory;
          const before = storyNow;
          const save = async (text: string) => {
            const res = await fetch(`/api/v1/cases/${encodeURIComponent(cnr)}/story`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }) }).catch(() => null);
            if (!res?.ok) throw new Error(w.notUnderstood);
            const out = (await res.json()) as { text: string };
            setSavedByVoice(out.text);
            window.dispatchEvent(new CustomEvent(STORY_EVENT, { detail: out.text }));
          };
          await save([before.trim(), said].filter(Boolean).join("\n").slice(0, 2000));
          // Undo: what they had written before.
          return { undo: () => save(before) };
        },
      };
    }
  }, [about, canRemind, cnr, lang, last, lawyer, next, order, own, pending, router, storyNow]);
  usePageActions(actions);
  return null;
}

/** The parties of a title: "Ram Prasad vs Shyam Lal" → both names. */
export function partiesOf(title: string): string[] {
  return title
    .split(/\s+(?:vs\.?|v\/s|v\.|versus|बनाम|विरुद्ध)\s+/i)
    .map((p) => p.trim())
    .filter((p) => p && p !== title);
}

/** My cases: open one by name. */
export function MyCasesVoiceActions({ lang, cases }: { lang: Lang; cases: { cnr: string; title: string; href: string }[] }) {
  const router = useRouter();
  const actions = useMemo<RunnableAction[]>(() => {
    const targets: ActionTarget[] = cases.map((c) => ({ id: c.cnr, name: c.title, aliases: partiesOf(c.title).slice(0, 4) }));
    if (!targets.length) return [];
    return [
      {
        id: "open_case",
        kind: "open",
        changes: false,
        label: labelFor("open_case", lang),
        needs: ["target"],
        targets,
        run: (chosen) => {
          const c = cases.find((x) => x.cnr === chosen.target);
          if (c) router.push(c.href);
        },
      },
    ];
  }, [cases, lang, router]);
  usePageActions(actions);
  return null;
}
