// What a page can do by voice. Each page names its actions, the things on
// screen they apply to, and whether an action changes data. The command
// route can only ever choose one of these.

import type { Lang, StageCode } from "@/core/domain/types";

export type ActionKind = "go" | "open" | "read" | "set" | "add" | "send";

/** Something on screen an action applies to: a case, a client, a request. */
export type ActionTarget = {
  id: string;
  name: string;
  aliases?: string[];
  /** Groups it is in, so "tomorrow's cases" or "this week's hearings" names them all: "tomorrow", "week". */
  tags?: string[];
};

/** "update": a next date or a stage, at least one (the lawyer's "update them"). */
export type ActionNeed = "target" | "date" | "stage" | "text" | "update";

export type PageAction = {
  /** A known id (see PHRASES) or a page's own. */
  id: string;
  kind: ActionKind;
  /** Saves, changes a case or messages someone: read back first, then a yes. */
  changes: boolean;
  /** Shown on its chip and read back, in the page's language. */
  label: string;
  /** What to say for it (a chip sends this); the label when not set. */
  say?: string;
  /** Extra ways to say it, besides the shared phrase table. */
  phrases?: string[];
  targets?: ActionTarget[];
  /** The target when none is named (the client whose page is open). */
  defaultTarget?: string;
  /** Several targets at once: "Ram Prasad and Meena", "all my clients", "tomorrow's cases". */
  multi?: boolean;
  /** The date when none is said ("send them another reminder" goes today). */
  dateDefault?: "today";
  needs?: ActionNeed[];
  /** For a read action: what to say, already in the page's language. */
  answer?: string;
  /** Only when that is nearly all they said ("stop", "bas"). */
  short?: boolean;
};

/** One action, as chosen, with what it applies to. */
export type Chosen = {
  id: string;
  /** The first (or only) target. */
  target?: string;
  /** Every target, when several were named (the first is `target`). */
  targets?: string[];
  date?: string;
  stage?: StageCode;
  text?: string;
};

export type CommandChip = { label: string; say: string };

export type CommandReply = {
  /** What was heard. */
  heard: string;
  lang: Lang;
  /** What to say now. */
  say: string;
  /** A clip of `say`, when the server can speak. */
  url?: string | null;
  /** The action to run now, or (with confirm) the one waiting for a yes. */
  do?: Chosen;
  confirm?: boolean;
  /** The yes they gave was for the action that was waiting. */
  confirmed?: boolean;
  chips?: CommandChip[];
  /** A command still missing something (which clients, the date, the words): what was gathered so far, sent back with the next thing said. */
  asking?: Chosen;
  via: "rules" | "model" | "none";
};

/** The built-in commands every page has. */
export const COMMON_ACTIONS = ["go_back", "read_page", "what_can_i_say", "stop"] as const;
