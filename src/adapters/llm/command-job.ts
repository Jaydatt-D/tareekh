// The page-command job: one spoken command, and the actions the page on
// screen offers. The model may only pick one of them (or none); the app
// checks the pick against the page's list again before anything happens,
// and anything that changes data is still read back and needs a yes.

import { z } from "zod";
import type { CommandPickInput } from "@/ports";

export const CommandSchema = z.object({
  action: z.string().nullable(),
  target: z.string().nullable(),
  targets: z.array(z.string()).nullable(),
  date: z.string().nullable(),
  stage: z.string().nullable(),
  text: z.string().nullable(),
});

export const COMMAND_SYSTEM = [
  "You turn one spoken command into one action offered by the web page the person is looking at.",
  "The person may speak any Indian language, in its own script or in Roman letters, or mix languages.",
  "Choose `action` only from the ids listed. If none fits, or you are unsure, use null: never invent an action.",
  "`target` must be one of that action's target ids, matched by the name they said (names may be spelled differently or transliterated); null if they named none.",
  "`targets`: for an action marked `several: true`, every target id they named (\"Ram and Meena\", \"all my clients\" means every id); null otherwise.",
  "`date`: a date they said, as YYYY-MM-DD, counted from TODAY (a weekday means the next one); null if none.",
  "`stage`: a court stage they named, as one of: notice, appearance, written_statement, reply, framing_issues, evidence, petitioner_evidence, respondent_evidence, arguments, judgment, adjourned; null if none.",
  "`text`: for a message or reminder, the words to send to the client, in the language they used, without the command words or the names, written to the client (\"ask them to bring the deed\" → \"Please bring the deed\"); keep every item of a list; null otherwise.",
  "`date` and `stage` together, for an action that needs `update`: whichever they said.",
].join("\n");

export function commandRequest(input: CommandPickInput): string {
  return JSON.stringify({
    TODAY: input.today,
    LANGUAGE: input.lang,
    SAID: input.transcript,
    ACTIONS: input.actions.map((a) => ({
      id: a.id,
      does: a.label,
      ...(a.needs?.length ? { needs: a.needs } : {}),
      ...(a.multi ? { several: true } : {}),
      ...(a.targets?.length ? { targets: a.targets.slice(0, 40).map((t) => ({ id: t.id, name: t.name })) } : {}),
    })),
  });
}
