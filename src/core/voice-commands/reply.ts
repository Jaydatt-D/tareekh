// What Tareekh says back for a page command, in the person's language.

import type { Lang } from "@/core/domain/types";
import { chipFor, readBack, whatCanISay, type Decision } from "./match";
import type { CommandReply, PageAction } from "./types";
import { chipPhrase, COMMAND_WORDS } from "./words";

export function replyFor(d: Decision, ctx: { heard: string; lang: Lang; actions: PageAction[]; via: CommandReply["via"] }): CommandReply {
  const w = COMMAND_WORDS[ctx.lang];
  const base = { heard: ctx.heard, lang: ctx.lang, via: ctx.via };
  switch (d.type) {
    case "none": {
      const help = whatCanISay(ctx.actions, ctx.lang);
      const chips = help.chips.slice(0, 4);
      return { ...base, via: "none", say: `${w.notUnderstood} ${w.youCanSay} ${chips.map((c) => c.label).join(", ")}.`, chips };
    }
    case "cancel":
      return { ...base, say: w.cancelled };
    case "language":
      return { ...base, lang: d.lang, say: COMMAND_WORDS[d.lang].okay, do: { id: "set_lang", text: d.lang } };
    case "ask": {
      // What was gathered so far goes back with the next thing said.
      const asking = d.chosen ? { asking: d.chosen } : {};
      if (d.missing === "target") {
        const options = d.options ?? [];
        // Several can be named: a name alone finishes the command waiting. One: the command and the name.
        const verb = d.action.say ?? chipPhrase(d.action.id, ctx.lang) ?? d.action.label;
        return {
          ...base,
          ...asking,
          say: `${d.action.multi ? w.whichClients : w.whichOne} ${options.map((o) => o.name).join(", ")}`.trim(),
          chips: options.map((o) => ({ label: o.name, say: d.action.multi ? o.name : `${verb} ${o.name}` })),
        };
      }
      const say =
        d.missing === "date" ? w.needDate : d.missing === "stage" ? w.needStage : d.missing === "update" ? w.needUpdate : d.action.id === "write_story" ? w.needStory : w.needText;
      return { ...base, ...asking, say };
    }
    case "confirm":
      return { ...base, say: `${readBack(d.action, d.chosen, ctx.lang)} ${w.confirm}`, do: d.chosen, confirm: true, chips: [{ label: w.yes, say: w.yes }, { label: w.no, say: w.no }] };
    case "do": {
      if (d.action.id === "what_can_i_say") {
        const help = whatCanISay(ctx.actions, ctx.lang);
        return { ...base, say: help.say, chips: help.chips, do: d.chosen };
      }
      const say = d.action.answer ?? (d.confirmed ? w.done : d.action.id === "read_page" || d.action.id === "stop" ? "" : w.okay);
      return { ...base, say, do: d.chosen, ...(d.confirmed ? { confirmed: true } : {}) };
    }
  }
}

export { chipFor };
